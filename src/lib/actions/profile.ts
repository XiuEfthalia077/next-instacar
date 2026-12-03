"use server";

/**
 * Profile server actions — the port of
 *   car-rental/pages/shared/handlers/profile_actions.php
 *
 * Password handling note
 * ----------------------
 * The legacy app verified the current password with `password_verify()` and
 * stored a new `password_hash()` value. GoTrue owns verification in the new
 * app, so the current password is checked with a real sign-in and the new
 * password is written through `auth.updateUser()`. The database trigger then
 * mirrors the new bcrypt hash into `public.users.password`, keeping the legacy
 * column canonical.
 */

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";

import { getSupabase, requireRole, requireSession } from "@/lib/auth";
import { flashRedirect } from "@/lib/flash";
import { adminInbox } from "@/lib/mailer";
import { queueEmail, resolveAppUrl } from "@/lib/queue";
import { BUCKETS, buildFileName, uploadFile } from "@/lib/storage";
import { getAdminClient } from "@/lib/supabase-admin";

const PROFILE_PATH = "/shared/profile";

const DOC_COLUMN_MAP: Record<
  string,
  { col: "primary_id_url" | "secondary_id_url" | "proof_of_billing_url"; docType: "primary_id" | "secondary_id" | "proof_of_billing" }
> = {
  primary_id: { col: "primary_id_url", docType: "primary_id" },
  primary: { col: "primary_id_url", docType: "primary_id" },
  secondary_id: { col: "secondary_id_url", docType: "secondary_id" },
  secondary: { col: "secondary_id_url", docType: "secondary_id" },
  proof_of_billing: { col: "proof_of_billing_url", docType: "proof_of_billing" },
  billing: { col: "proof_of_billing_url", docType: "proof_of_billing" },
};

function withTab(path: string, tab: "personal" | "documents" | "security"): string {
  const base = path.split("?")[0] || path;
  return `${base}?tab=${tab}`;
}

function hashOtp(otp: string): string {
  return crypto.createHash("sha256").update(otp.trim()).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b) || a.length !== b.length) {
    return false;
  }
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parsePendingEmailToken(
  raw: string | null | undefined,
): { pendingEmail: string; attempts: number; hash: string } | null {
  if (!raw || !raw.startsWith("email_change:")) return null;
  const parts = raw.split(":");
  if (parts.length !== 4) return null;
  const [, pendingEmail, attemptsStr, hash] = parts;
  const attempts = Number.parseInt(attemptsStr, 10);
  if (!pendingEmail || !Number.isFinite(attempts) || !/^[a-f0-9]{64}$/i.test(hash)) {
    return null;
  }
  return { pendingEmail, attempts, hash };
}

function str(form: FormData, key: string, fallback = ""): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : fallback;
}

function file(form: FormData, key: string): File | null {
  const value = form.get(key);
  if (!(value instanceof File) || !value.size) return null;
  return value;
}

/* ------------------------------------------------------------------ */
/* Personal info                                                       */
/* ------------------------------------------------------------------ */

export async function updateProfileInfoAction(formData: FormData) {
  const session = await requireSession();

  const name = str(formData, "name");
  const email = str(formData, "email").toLowerCase();
  const phone = str(formData, "phone") || str(formData, "phone_number");
  const returnTo = str(formData, "return_to") || PROFILE_PATH;
  const personalReturnTo = withTab(returnTo, "personal");

  if (!name || !email) {
    flashRedirect(personalReturnTo, "error", "Name and e-mail are required.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    flashRedirect(personalReturnTo, "error", "Please enter a valid email address.");
  }

  const supabase = await getSupabase();
  const currentEmail = session.email.trim().toLowerCase();
  const emailChanged = email !== currentEmail;

  const updates: Record<string, unknown> = { name };
  if (phone !== undefined) {
    updates.phone = phone;
  }

  if (emailChanged) {
    const db = getAdminClient() ?? supabase;
    const { data: conflict } = await db
      .from("users")
      .select("id")
      .ilike("email", email)
      .neq("id", session.userId)
      .maybeSingle();

    if (conflict) {
      flashRedirect(
        personalReturnTo,
        "error",
        "That email address is already registered to another account.",
      );
    }

    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    updates.verification_token = `email_change:${email}:0:${hashOtp(rawOtp)}`;
    updates.token_expiry = expiresAt;

    const { error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", session.userId);

    if (error) {
      flashRedirect(personalReturnTo, "error", "Failed to update profile.");
    }

    try {
      await queueEmail({
        type: "email_verification",
        email,
        data: {
          name,
          otp: rawOtp,
          expiresInMinutes: 15,
          isEmailChange: true,
        },
      });
    } catch (mailErr) {
      console.error("[updateProfileInfoAction] Email change OTP failed:", mailErr);
    }

    revalidatePath(returnTo);
    revalidatePath("/user/profile");
    revalidatePath("/shared/profile");
    flashRedirect(
      personalReturnTo,
      "warning",
      `Profile saved! A 6-digit verification code was sent to ${email}. Enter the code below to verify and activate your new email address.`,
    );
  }

  const { error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", session.userId);

  if (error) {
    flashRedirect(personalReturnTo, "error", "Failed to update profile.");
  }

  revalidatePath(returnTo);
  revalidatePath("/admin/dashboard");
  revalidatePath("/staff/dashboard");
  revalidatePath("/operator/dashboard");
  revalidatePath("/user/dashboard");
  flashRedirect(personalReturnTo, "success", "Profile information updated successfully!");
}

export async function verifyEmailChangeOtpAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = str(formData, "return_to") || PROFILE_PATH;
  const personalReturnTo = withTab(returnTo, "personal");
  const otp = str(formData, "otp");

  if (!/^\d{6}$/.test(otp)) {
    flashRedirect(personalReturnTo, "error", "Please enter a valid 6-digit verification code.");
  }

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const { data: userRow } = await db
    .from("users")
    .select("id, auth_id, verification_token, token_expiry")
    .eq("id", session.userId)
    .maybeSingle();

  const parsed = parsePendingEmailToken(
    (userRow as { verification_token?: string | null } | null)?.verification_token,
  );
  const expiry = (userRow as { token_expiry?: string | null } | null)?.token_expiry;

  if (!parsed || !expiry || new Date() > new Date(expiry)) {
    await db
      .from("users")
      .update({ verification_token: null, token_expiry: null })
      .eq("id", session.userId);
    flashRedirect(
      personalReturnTo,
      "error",
      "Email verification code has expired. Please submit your new email again.",
    );
  }

  if (parsed.attempts >= 5) {
    await db
      .from("users")
      .update({ verification_token: null, token_expiry: null })
      .eq("id", session.userId);
    flashRedirect(
      personalReturnTo,
      "error",
      "Too many invalid attempts. Please request a new email change.",
    );
  }

  if (!safeEqualHex(hashOtp(otp), parsed.hash)) {
    const nextAttempts = parsed.attempts + 1;
    await db
      .from("users")
      .update({
        verification_token:
          nextAttempts >= 5
            ? null
            : `email_change:${parsed.pendingEmail}:${nextAttempts}:${parsed.hash}`,
        ...(nextAttempts >= 5 ? { token_expiry: null } : {}),
      })
      .eq("id", session.userId);

    flashRedirect(
      personalReturnTo,
      "error",
      nextAttempts >= 5
        ? "Too many invalid attempts. Please request a new email change."
        : "Invalid verification code. Please check your inbox and try again.",
    );
  }

  // Check uniqueness once more before applying
  const { data: conflict } = await db
    .from("users")
    .select("id")
    .ilike("email", parsed.pendingEmail)
    .neq("id", session.userId)
    .maybeSingle();

  if (conflict) {
    flashRedirect(
      personalReturnTo,
      "error",
      "That email address is already registered to another account.",
    );
  }

  const admin = getAdminClient();
  if (admin && session.authUserId) {
    const { error: authErr } = await admin.auth.admin.updateUserById(session.authUserId, {
      email: parsed.pendingEmail,
      email_confirm: true,
    });
    if (authErr) {
      flashRedirect(personalReturnTo, "error", `Failed to update email: ${authErr.message}`);
    }
  } else {
    const { error: userUpdateErr } = await supabase.auth.updateUser({
      email: parsed.pendingEmail,
    });
    if (userUpdateErr) {
      flashRedirect(personalReturnTo, "error", `Failed to update email: ${userUpdateErr.message}`);
    }
  }

  const { error: saveErr } = await db
    .from("users")
    .update({
      email: parsed.pendingEmail,
      is_verified: true,
      verification_token: null,
      token_expiry: null,
    })
    .eq("id", session.userId);

  if (saveErr) {
    flashRedirect(personalReturnTo, "error", `Failed to finalize email update: ${saveErr.message}`);
  }

  revalidatePath(returnTo);
  revalidatePath("/user/profile");
  revalidatePath("/shared/profile");
  revalidatePath("/user/dashboard");
  flashRedirect(
    personalReturnTo,
    "success",
    `Email address verified and updated to ${parsed.pendingEmail}!`,
  );
}

export async function resendEmailChangeOtpAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = str(formData, "return_to") || PROFILE_PATH;
  const personalReturnTo = withTab(returnTo, "personal");

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const { data: userRow } = await db
    .from("users")
    .select("name, verification_token")
    .eq("id", session.userId)
    .maybeSingle();

  const parsed = parsePendingEmailToken(
    (userRow as { verification_token?: string | null } | null)?.verification_token,
  );
  if (!parsed) {
    flashRedirect(personalReturnTo, "error", "No pending email change found.");
  }

  const rawOtp = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  await db
    .from("users")
    .update({
      verification_token: `email_change:${parsed.pendingEmail}:0:${hashOtp(rawOtp)}`,
      token_expiry: expiresAt,
    })
    .eq("id", session.userId);

  try {
    await queueEmail({
      type: "email_verification",
      email: parsed.pendingEmail,
      data: {
        name: (userRow as { name?: string } | null)?.name || session.name,
        otp: rawOtp,
        expiresInMinutes: 15,
        isEmailChange: true,
      },
    });
  } catch (mailErr) {
    console.error("[resendEmailChangeOtpAction] failed:", mailErr);
  }

  revalidatePath(returnTo);
  flashRedirect(
    personalReturnTo,
    "success",
    `A new 6-digit verification code was sent to ${parsed.pendingEmail}.`,
  );
}

export async function cancelEmailChangeAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = str(formData, "return_to") || PROFILE_PATH;
  const personalReturnTo = withTab(returnTo, "personal");

  const supabase = await getSupabase();
  await supabase
    .from("users")
    .update({ verification_token: null, token_expiry: null })
    .eq("id", session.userId);

  revalidatePath(returnTo);
  flashRedirect(personalReturnTo, "success", "Pending email change cancelled.");
}

/* ------------------------------------------------------------------ */
/* Password                                                            */
/* ------------------------------------------------------------------ */

export async function updatePasswordAction(formData: FormData) {
  const session = await requireSession();

  const returnTo = str(formData, "return_to") || PROFILE_PATH;
  const current = str(formData, "current_password");
  const next = str(formData, "new_password");
  const confirm = str(formData, "confirm_password");

  if (next !== confirm) {
    flashRedirect(returnTo, "error", "New passwords do not match.");
  }

  if (next.length < 6) {
    flashRedirect(returnTo, "error", "Password must be at least 6 characters.");
  }

  const supabase = await getSupabase();

  // Verify the current password exactly like `password_verify()` did.
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: session.email,
    password: current,
  });

  if (verifyError) {
    flashRedirect(returnTo, "error", "Current password is incorrect.");
  }

  const { error } = await supabase.auth.updateUser({ password: next });

  if (error) {
    flashRedirect(returnTo, "error", error.message);
  }

  revalidatePath(returnTo);
  flashRedirect(returnTo, "success", "Password updated successfully!");
}

/* ------------------------------------------------------------------ */
/* Payment QR code                                                     */
/* ------------------------------------------------------------------ */

export async function uploadQrCodeAction(formData: FormData) {
  await requireRole("admin", "operator");

  const upload = file(formData, "qr_code_image");

  if (!upload) {
    flashRedirect(PROFILE_PATH, "error", "File upload failed. Please try again.");
  }

  if (!["image/jpeg", "image/png", "image/webp"].includes(upload.type)) {
    flashRedirect(
      PROFILE_PATH,
      "error",
      "Invalid image type! Please upload a PNG, JPG, or WEBP image.",
    );
  }

  const supabase = await getSupabase();

  // The legacy handler always wrote `public/assets/images/qr_code_payment.png`.
  const result = await uploadFile(supabase, {
    bucket: BUCKETS.siteAssets,
    fileName: "qr_code_payment.png",
    file: upload,
  });

  if (!result.ok) {
    flashRedirect(PROFILE_PATH, "error", "Failed to save QR code image file to server.");
  }

  revalidatePath(PROFILE_PATH);
  revalidatePath("/");
  flashRedirect(
    PROFILE_PATH,
    "success",
    "Payment QR code updated successfully!",
  );
}

/* ------------------------------------------------------------------ */
/* Rental agreement (site content)                                     */
/* ------------------------------------------------------------------ */

import { sanitizeRichText } from "@/lib/security";

export async function saveRentalAgreementAction(formData: FormData) {
  const session = await requireRole("admin", "operator");

  const html = sanitizeRichText(str(formData, "rental_agreement_html"));
  const supabase = await getSupabase();

  const { data: existing } = await supabase
    .from("site_content")
    .select("id")
    .eq("content_key", "rental_agreement_html")
    .maybeSingle();

  const row = existing as { id: number } | null;

  const { error } = row
    ? await supabase
        .from("site_content")
        .update({
          content_value: html,
          updated_by: session.userId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
    : await supabase.from("site_content").insert({
        content_key: "rental_agreement_html",
        content_value: html,
        updated_by: session.userId,
      });

  if (error) {
    flashRedirect(
      PROFILE_PATH,
      "error",
      "Failed to save rental agreement. Please try again.",
    );
  }

  revalidatePath(PROFILE_PATH);
  revalidatePath("/");
  flashRedirect(PROFILE_PATH, "success", "Rental agreement updated successfully!");
}

/* ------------------------------------------------------------------ */
/* User Documents (Hassle-Free Verification)                          */
/* ------------------------------------------------------------------ */

const DOC_LABELS: Record<"primary_id" | "secondary_id" | "proof_of_billing", string> = {
  primary_id: "Valid ID 1 (Primary ID)",
  secondary_id: "Valid ID 2 (Secondary ID)",
  proof_of_billing: "Proof of Billing",
};

async function recordDocumentRevisionAndNotify(options: {
  supabase: Awaited<ReturnType<typeof getSupabase>>;
  userId: number;
  userName: string;
  userEmail: string;
  docType: "primary_id" | "secondary_id" | "proof_of_billing";
  filePath: string;
  originalFileName: string;
}) {
  const { supabase, userId, userName, userEmail, docType, filePath, originalFileName } = options;

  const { data: existingRevs } = await supabase
    .from("user_document_revisions")
    .select("id, version")
    .eq("user_id", userId)
    .eq("doc_type", docType)
    .order("version", { ascending: false })
    .limit(1);

  const nextVersion =
    existingRevs && existingRevs.length > 0
      ? Number((existingRevs[0] as { version: number }).version) + 1
      : 1;

  await supabase
    .from("user_document_revisions")
    .update({ is_current: false })
    .eq("user_id", userId)
    .eq("doc_type", docType)
    .eq("is_current", true);

  const { error: revError } = await supabase
    .from("user_document_revisions")
    .insert({
      user_id: userId,
      doc_type: docType,
      version: nextVersion,
      file_path: filePath,
      file_name: originalFileName,
      status: "PENDING_REVIEW",
      admin_remarks: null,
      is_current: true,
    });

  if (revError) {
    console.warn("[recordDocumentRevision] revision insert warning:", revError.message);
  }

  const documentLabel = DOC_LABELS[docType];
  const appUrl = resolveAppUrl();

  try {
    await queueEmail({
      type: "document_reuploaded_customer",
      email: userEmail,
      data: {
        name: userName,
        documentLabel,
        version: nextVersion,
        documentsUrl: `${appUrl}/user/profile?tab=documents`,
      },
    });
    const inbox = adminInbox();
    if (inbox) {
      await queueEmail({
        type: "document_reuploaded_admin",
        email: inbox,
        data: {
          customerName: userName,
          customerEmail: userEmail,
          userId,
          documentLabel,
          version: nextVersion,
          adminUrl: `${appUrl}/admin/users?role=user`,
        },
      });
    }
  } catch (mailErr) {
    console.error("[recordDocumentRevision] notification email failed:", mailErr);
  }
}

export async function updateUserDocumentsAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = withTab(str(formData, "return_to") || "/user/profile", "documents");

  const entries: Array<{
    docType: "primary_id" | "secondary_id" | "proof_of_billing";
    col: "primary_id_url" | "secondary_id_url" | "proof_of_billing_url";
    label: string;
    fileObj: File | null;
  }> = [
    { docType: "primary_id", col: "primary_id_url", label: "Primary ID", fileObj: file(formData, "primary_id") },
    { docType: "secondary_id", col: "secondary_id_url", label: "Secondary ID", fileObj: file(formData, "secondary_id") },
    { docType: "proof_of_billing", col: "proof_of_billing_url", label: "Proof of Billing", fileObj: file(formData, "proof_of_billing") },
  ];

  const selected = entries.filter((e): e is typeof e & { fileObj: File } => Boolean(e.fileObj));
  if (selected.length === 0) {
    flashRedirect(returnTo, "error", "Please select a document to upload.");
  }

  const supabase = await getSupabase();
  const folder = `user_${session.userId}`;
  const updates: Record<string, unknown> = {
    account_status: "PENDING_VERIFICATION",
    id_verified: false,
    account_verification_remarks: null,
  };
  const uploadedItems: Array<{
    docType: "primary_id" | "secondary_id" | "proof_of_billing";
    filePath: string;
    originalFileName: string;
  }> = [];

  for (const item of selected) {
    const fileName = buildFileName(item.docType, item.fileObj);
    const res = await uploadFile(supabase, {
      bucket: BUCKETS.userDocuments,
      folder,
      fileName,
      file: item.fileObj,
    });
    if (!res.ok) {
      flashRedirect(returnTo, "error", `${item.label} upload failed: ${res.error}`);
    }
    const filePath = `${folder}/${fileName}`;
    updates[item.col] = filePath;
    uploadedItems.push({
      docType: item.docType,
      filePath,
      originalFileName: item.fileObj.name || fileName,
    });
  }

  const { error } = await supabase
    .from("users")
    .update(updates)
    .eq("id", session.userId);

  if (error) {
    flashRedirect(returnTo, "error", `Failed to save documents: ${error.message}`);
  }

  for (const item of uploadedItems) {
    await recordDocumentRevisionAndNotify({
      supabase,
      userId: session.userId,
      userName: session.name,
      userEmail: session.email,
      docType: item.docType,
      filePath: item.filePath,
      originalFileName: item.originalFileName,
    });
  }

  revalidatePath(returnTo);
  revalidatePath("/user/profile");
  revalidatePath("/user/dashboard");
  revalidatePath("/admin/users");
  revalidatePath("/staff/customers");
  flashRedirect(
    returnTo,
    "success",
    "Documents uploaded and submitted for review. Status is now PENDING REVIEW.",
  );
}

export async function deleteUserDocumentAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = withTab(str(formData, "return_to") || "/user/profile", "documents");
  const rawDocType = str(formData, "doc_type");

  const mapped = DOC_COLUMN_MAP[rawDocType];
  if (!mapped) {
    flashRedirect(returnTo, "error", "Invalid document type.");
  }

  const supabase = await getSupabase();

  // Protect APPROVED documents from deletion; allow deleting PENDING_REVIEW or REJECTED submissions
  const [{ data: currentRev }, { data: currentUser }] = await Promise.all([
    supabase
      .from("user_document_revisions")
      .select("id, status")
      .eq("user_id", session.userId)
      .eq("doc_type", mapped.docType)
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("users")
      .select("account_status, id_verified")
      .eq("id", session.userId)
      .maybeSingle(),
  ]);

  const revStatus = (currentRev as { status?: string } | null)?.status;
  const userStatus = (currentUser as { account_status?: string | null; id_verified?: boolean } | null);
  const isApprovedDoc =
    revStatus === "APPROVED" ||
    (!currentRev && (userStatus?.account_status === "APPROVED" || Boolean(userStatus?.id_verified)));

  if (isApprovedDoc) {
    flashRedirect(
      returnTo,
      "error",
      "Approved documents cannot be deleted. Use Replace / Re-upload if you need to submit an updated copy.",
    );
  }

  // Keep prior files & revision history intact for Admin audit; simply unmark is_current
  await supabase
    .from("user_document_revisions")
    .update({ is_current: false })
    .eq("user_id", session.userId)
    .eq("doc_type", mapped.docType)
    .eq("is_current", true);

  const { error } = await supabase
    .from("users")
    .update({
      [mapped.col]: null,
      account_status: "PENDING_VERIFICATION",
      id_verified: false,
    })
    .eq("id", session.userId);

  if (error) {
    flashRedirect(returnTo, "error", `Failed to remove document: ${error.message}`);
  }

  revalidatePath(returnTo);
  revalidatePath("/user/profile");
  revalidatePath("/user/dashboard");
  revalidatePath("/admin/users");
  revalidatePath("/staff/customers");
  flashRedirect(
    returnTo,
    "success",
    "Document removed from active submission. Please upload the correct file for verification.",
  );
}

/**
 * Revision-safe document upload / re-upload (Task 3).
 * Preserves all prior rejected files in storage & `user_document_revisions`
 * for Admin auditing, resets the new version status to `PENDING_REVIEW`, and
 * syncs the active URL column on `public.users`.
 */
export async function reuploadUserDocumentAction(formData: FormData) {
  const session = await requireSession();
  const returnTo = str(formData, "return_to") || "/user/profile";
  const docType = str(formData, "doc_type");
  const uploadedFile = file(formData, "document_file");

  const columnMap: Record<string, string> = {
    primary_id: "primary_id_url",
    secondary_id: "secondary_id_url",
    proof_of_billing: "proof_of_billing_url",
  };

  const userCol = columnMap[docType];
  if (!userCol) {
    flashRedirect(returnTo, "error", "Invalid document type.");
  }

  if (!uploadedFile) {
    flashRedirect(returnTo, "error", "Please select a valid JPG, PNG, WEBP, or PDF file.");
  }

  const supabase = await getSupabase();
  const folder = `user_${session.userId}`;
  const fileName = buildFileName(docType, uploadedFile);

  const uploadRes = await uploadFile(supabase, {
    bucket: BUCKETS.userDocuments,
    folder,
    fileName,
    file: uploadedFile,
  });

  if (!uploadRes.ok) {
    flashRedirect(returnTo, "error", `Upload failed: ${uploadRes.error}`);
  }

  const filePath = `${folder}/${fileName}`;

  const userUpdates: Record<string, unknown> = {
    [userCol]: filePath,
    account_status: "PENDING_VERIFICATION",
    id_verified: false,
    account_verification_remarks: null,
  };

  const { error: userErr } = await supabase
    .from("users")
    .update(userUpdates)
    .eq("id", session.userId);

  if (userErr) {
    flashRedirect(returnTo, "error", `Failed to save document: ${userErr.message}`);
  }

  await recordDocumentRevisionAndNotify({
    supabase,
    userId: session.userId,
    userName: session.name,
    userEmail: session.email,
    docType: docType as "primary_id" | "secondary_id" | "proof_of_billing",
    filePath,
    originalFileName: uploadedFile.name || fileName,
  });

  revalidatePath(returnTo);
  revalidatePath("/user/profile");
  revalidatePath("/user/dashboard");
  revalidatePath("/admin/users");
  revalidatePath("/staff/customers");
  flashRedirect(
    withTab(returnTo, "documents"),
    "success",
    "Document uploaded and submitted for review. Status is now PENDING REVIEW.",
  );
}
