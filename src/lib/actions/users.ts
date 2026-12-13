"use server";

/**
 * User and branch server actions — the port of
 *   car-rental/pages/admin/process/user_actions.php
 *   car-rental/pages/admin/process/branch_actions.php
 *
 * Rules kept from the PHP app:
 *   - admin only
 *   - roles are whitelisted (`user`, `staff`, `operator`, `admin`)
 *   - an admin account never belongs to a branch (`branch_id = NULL`)
 *   - admin-created accounts are auto-verified
 *   - a new password is optional on update (blank keeps the current one)
 *   - an admin cannot delete their own account
 */

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { getSupabase, requireRole } from "@/lib/auth";
import { flashRedirect } from "@/lib/flash";
import { queueEmail, resolveAppUrl } from "@/lib/queue";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AccountVerificationStatus, UserRole } from "@/lib/types";

const ROLES: UserRole[] = ["user", "staff", "operator", "admin"];

function str(form: FormData, key: string, fallback = ""): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : fallback;
}

function int(form: FormData, key: string, fallback = 0): number {
  const parsed = Number.parseInt(str(form, key), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function roleValue(form: FormData): UserRole {
  const raw = str(form, "role");
  return ROLES.includes(raw as UserRole) ? (raw as UserRole) : "user";
}

function branchValue(form: FormData, role: UserRole): number | null {
  if (role === "admin") return null;

  const raw = str(form, "branch_id");
  if (raw === "" || raw === "0") return null;

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function usersHome(role: UserRole) {
  return `/admin/users?role=${encodeURIComponent(role)}`;
}

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

export async function saveUserAction(formData: FormData) {
  await requireRole("admin");

  const userId = int(formData, "id");
  const name = str(formData, "name");
  const email = str(formData, "email").toLowerCase();
  const phone = str(formData, "phone");
  const password = str(formData, "password");
  const role = roleValue(formData);
  const branchId = branchValue(formData, role);

  if (!name || !email) {
    flashRedirect(usersHome(role), "error", "Name and e-mail are required.");
  }

  const supabase = await getSupabase();

  /* -------------------- create -------------------- */
  if (!userId) {
    if (!password) {
      flashRedirect(usersHome(role), "error", "Password is required.");
    }

    const admin = getAdminClient();

    if (!admin) {
      flashRedirect(
        usersHome(role),
        "error",
        "Account creation is not configured (missing service role key).",
      );
    }

    const { data: created, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, phone, role },
    });

    if (authError || !created.user) {
      flashRedirect(
        usersHome(role),
        "error",
        `Failed to create account: ${authError?.message ?? "unknown error"}`,
      );
    }

    // The Postgres trigger `trg_auth_users_provision_legacy` on `auth.users`
    // often immediately inserts a matching row into `public.users`.
    // Check if a row already exists for this auth_id or email, and update it
    // with the target role and branch; otherwise insert a new row.
    const { data: existingRow } = await supabase
      .from("users")
      .select("id")
      .or(`auth_id.eq.${created.user.id},email.eq.${email}`)
      .maybeSingle();

    let userSyncError = null;

    const nowIso = new Date().toISOString();

    if (existingRow) {
      const { error: updateErr } = await supabase
        .from("users")
        .update({
          auth_id: created.user.id,
          name,
          email,
          phone: phone || null,
          role,
          branch_id: branchId,
          is_verified: 1,
          terms_accepted_at: nowIso,
          terms_version: "v1.0",
        })
        .eq("id", (existingRow as { id: number }).id);
      userSyncError = updateErr;
    } else {
      const { error: insertErr } = await supabase.from("users").insert({
        auth_id: created.user.id,
        name,
        email,
        phone: phone || null,
        role,
        branch_id: branchId,
        is_verified: 1,
        terms_accepted_at: nowIso,
        terms_version: "v1.0",
      });
      userSyncError = insertErr;
    }

    if (userSyncError) {
      // Roll the Supabase account back so a failed insert leaves no orphan.
      await admin.auth.admin.deleteUser(created.user.id);

      flashRedirect(usersHome(role), "error", `Failed to create account: ${userSyncError.message}`);
    }

    revalidatePath("/admin/users");
    revalidatePath("/admin/staff");
    revalidatePath("/admin/branches");
    revalidatePath("/admin/dashboard");
    flashRedirect(usersHome(role), "success", "Account created successfully.");
  }

  /* -------------------- update -------------------- */
  const { data: existingData } = await supabase
    .from("users")
    .select("id, auth_id, role")
    .eq("id", userId)
    .maybeSingle();

  const existing = existingData as {
    id: number;
    auth_id: string | null;
    role: UserRole;
  } | null;

  if (!existing) {
    flashRedirect(usersHome(role), "error", "Account not found.");
  }

  const { error } = await supabase
    .from("users")
    .update({
      name,
      email,
      phone: phone || null,
      role,
      branch_id: branchId,
    })
    .eq("id", userId);

  if (error) {
    flashRedirect(usersHome(role), "error", `Update failed: ${error.message}`);
  }

  if (password) {
    const admin = getAdminClient();

    if (!admin || !existing.auth_id) {
      flashRedirect(
        usersHome(role),
        "warning",
        "Account updated, but the password could not be changed.",
      );
    }

    const { error: passwordError } = await admin.auth.admin.updateUserById(
      existing.auth_id,
      { password },
    );

    if (passwordError) {
      flashRedirect(
        usersHome(role),
        "error",
        `Account updated, but the password change failed: ${passwordError.message}`,
      );
    }
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/staff");
  revalidatePath("/admin/branches");
  revalidatePath("/admin/dashboard");
  flashRedirect(usersHome(role), "success", "Account updated successfully.");
}

export async function deleteUserAction(formData: FormData) {
  const session = await requireRole("admin");

  const userId = int(formData, "id") || int(formData, "delete");
  const role = roleValue(formData);

  if (!userId) {
    flashRedirect(usersHome(role), "error", "Invalid account.");
  }

  if (userId === session.userId) {
    flashRedirect(
      usersHome(role),
      "error",
      "You cannot delete your own account while logged in!",
    );
  }

  const supabase = await getSupabase();

  const [{ data: existingData }] = await Promise.all([
    supabase
      .from("users")
      .select("id, auth_id")
      .eq("id", userId)
      .maybeSingle(),
    // Cleanly unassign any fleet vehicles so they safely revert to company ownership
    supabase.from("cars").update({ user_id: null }).eq("user_id", userId),
  ]);

  const existing = existingData as { id: number; auth_id: string | null } | null;

  const { error } = await supabase.from("users").delete().eq("id", userId);

  if (error) {
    flashRedirect(usersHome(role), "error", `Delete failed: ${error.message}`);
  }

  if (existing?.auth_id) {
    const admin = getAdminClient();
    if (admin) {
      await admin.auth.admin.deleteUser(existing.auth_id);
    }
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/staff");
  revalidatePath("/admin/branches");
  revalidatePath("/admin/dashboard");
  flashRedirect(usersHome(role), "success", "User deleted successfully.");
}

/* ------------------------------------------------------------------ */
/* Branches                                                            */
/* ------------------------------------------------------------------ */

export async function saveBranchAction(formData: FormData) {
  await requireRole("admin");

  const mode = str(formData, "action", "add");
  const branchId = int(formData, "id");
  const name = str(formData, "name");
  const address = str(formData, "address");
  const phone = str(formData, "phone");

  if (!name) {
    flashRedirect(
      "/admin/branches",
      "error",
      mode === "edit" ? "Invalid branch data." : "Branch name is required.",
    );
  }

  const supabase = await getSupabase();

  if (mode === "edit") {
    if (!branchId) {
      flashRedirect("/admin/branches", "error", "Invalid branch data.");
    }

    const { error } = await supabase
      .from("branches")
      .update({ name, address: address || null, phone: phone || null })
      .eq("id", branchId);

    if (error) {
      flashRedirect("/admin/branches", "error", `Failed to update branch: ${error.message}`);
    }

    revalidatePath("/admin/branches");
    flashRedirect("/admin/branches", "success", "Branch updated successfully.");
  }

  const { error } = await supabase.from("branches").insert({
    name,
    address: address || null,
    phone: phone || null,
    is_active: true,
  });

  if (error) {
    flashRedirect("/admin/branches", "error", `Failed to create branch: ${error.message}`);
  }

  revalidatePath("/admin/branches");
  flashRedirect("/admin/branches", "success", `Branch '${name}' created successfully.`);
}

export async function toggleBranchAction(formData: FormData) {
  await requireRole("admin");

  const branchId = int(formData, "id") || int(formData, "toggle");

  if (!branchId) {
    flashRedirect("/admin/branches", "error", "Invalid branch.");
  }

  const supabase = await getSupabase();

  const { data } = await supabase
    .from("branches")
    .select("id, is_active")
    .eq("id", branchId)
    .maybeSingle();

  const branch = data as { id: number; is_active: boolean } | null;

  if (!branch) {
    flashRedirect("/admin/branches", "error", "Branch not found.");
  }

  const { error } = await supabase
    .from("branches")
    .update({ is_active: !branch.is_active })
    .eq("id", branchId);

  if (error) {
    flashRedirect("/admin/branches", "error", `Update failed: ${error.message}`);
  }

  revalidatePath("/admin/branches");
  flashRedirect("/admin/branches", "success", "Branch status updated.");
}

/* ------------------------------------------------------------------ */
/* Customer ID Verification (Admin & Staff)                           */
/* ------------------------------------------------------------------ */

type VerificationResult =
  | { ok: true; accountStatus: AccountVerificationStatus; message: string }
  | { ok: false; error: string };

async function applyCustomerVerification(options: {
  actorUserId: number;
  userId: number;
  verified: boolean;
  remarks: string | null;
  requireApprovedRevisions: boolean;
}): Promise<VerificationResult> {
  const { actorUserId, userId, verified, remarks, requireApprovedRevisions } = options;

  if (!userId) {
    return { ok: false, error: "User ID is required." };
  }

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const [{ data: targetUser }, { data: currentRevs }] = await Promise.all([
    db
      .from("users")
      .select("name, email, primary_id_url, secondary_id_url, proof_of_billing_url")
      .eq("id", userId)
      .maybeSingle(),
    db
      .from("user_document_revisions")
      .select("doc_type, status")
      .eq("user_id", userId)
      .eq("is_current", true),
  ]);

  const typedTarget = targetUser as {
    name?: string | null;
    email?: string | null;
    primary_id_url?: string | null;
    secondary_id_url?: string | null;
    proof_of_billing_url?: string | null;
  } | null;

  if (!typedTarget) {
    return { ok: false, error: "Customer account not found." };
  }

  // Enforce PDF requirement: all 3 required documents must be uploaded before approving the account
  if (verified) {
    const missingDocs: string[] = [];
    if (!typedTarget.primary_id_url) missingDocs.push("Valid ID 1");
    if (!typedTarget.secondary_id_url) missingDocs.push("Valid ID 2");
    if (!typedTarget.proof_of_billing_url) missingDocs.push("Proof of Billing");

    if (missingDocs.length > 0) {
      return {
        ok: false,
        error: `Cannot approve account yet. Missing required document(s): ${missingDocs.join(", ")}.`,
      };
    }

    if (requireApprovedRevisions) {
      const revList = (currentRevs ?? []) as Array<{ doc_type: string; status: string }>;
      const requiredDocTypes = ["primary_id", "secondary_id", "proof_of_billing"] as const;
      const revByType = new Map(revList.map((r) => [r.doc_type, r.status]));
      const unapproved = requiredDocTypes.filter((dt) => revByType.get(dt) !== "APPROVED");

      if (revList.length > 0 && unapproved.length > 0) {
        return {
          ok: false,
          error:
            "All 3 required documents (Valid ID 1, Valid ID 2, Proof of Billing) must be individually marked APPROVED before approving this account.",
        };
      }
    }
  }

  const nowIso = new Date().toISOString();
  const nextStatus: AccountVerificationStatus = verified ? "APPROVED" : "REJECTED";

  const { error } = await db
    .from("users")
    .update({
      id_verified: verified,
      account_status: nextStatus,
      account_verification_remarks: verified ? null : remarks,
      verified_at: verified ? nowIso : null,
      verified_by: actorUserId,
    })
    .eq("id", userId);

  if (error) {
    return { ok: false, error: `Failed to update verification: ${error.message}` };
  }

  // Sync current document revisions when approving account (handles legacy & one-click approvals)
  if (verified) {
    await db
      .from("user_document_revisions")
      .update({
        status: "APPROVED",
        admin_remarks: null,
        reviewed_by: actorUserId,
        reviewed_at: nowIso,
      })
      .eq("user_id", userId)
      .eq("is_current", true);
  }

  // Non-blocking secondary updates & automated email dispatch
  const appUrl = resolveAppUrl();
  after(async () => {
    try {
      await db
        .from("notifications")
        .update({ is_read: true, read_at: nowIso })
        .eq("user_id", userId)
        .eq("type", "account_verification");
    } catch {
      /* notifications table optional */
    }

    if (typedTarget.email) {
      try {
        await queueEmail({
          type: verified ? "account_approved" : "account_rejected",
          email: typedTarget.email,
          data: {
            name: typedTarget.name || "Customer",
            remarks,
            loginUrl: `${appUrl}/login`,
            documentsUrl: `${appUrl}/user/profile?tab=documents`,
          },
        });
      } catch (mailErr) {
        console.error("[applyCustomerVerification] email failed:", mailErr);
      }
    }
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin/dashboard");
  revalidatePath("/staff/customers");
  revalidatePath("/staff/dashboard");
  revalidatePath("/user/profile");
  revalidatePath("/user/dashboard");
  revalidatePath("/user/cars");

  return {
    ok: true,
    accountStatus: nextStatus,
    message: verified
      ? "Customer account VERIFIED / APPROVED! Approval email sent and customer can now book vehicles."
      : "Customer verification status updated and notification email sent.",
  };
}

export async function toggleUserVerificationAction(formData: FormData) {
  const session = await requireRole("admin", "staff");
  const userId = int(formData, "user_id");
  const returnTo = str(formData, "return_to") || "/admin/users?role=user";
  const verified = str(formData, "verified") === "true";
  const remarks = str(formData, "remarks") || null;

  const result = await applyCustomerVerification({
    actorUserId: session.userId,
    userId,
    verified,
    remarks,
    requireApprovedRevisions: true,
  });

  if (!result.ok) {
    flashRedirect(returnTo, "error", result.error);
  }

  flashRedirect(returnTo, "success", result.message);
}

/**
 * In-place customer verification action for the Notification Bell modal.
 * Returns structured JSON instead of redirecting so Admin/Staff stay on their current page.
 */
export async function verifyCustomerDocumentsAction(input: {
  userId: number;
  decision: "APPROVED" | "REJECTED";
  remarks?: string | null;
}): Promise<VerificationResult> {
  const session = await requireRole("admin", "staff");
  const userId = Number(input.userId);
  const decision = input.decision;
  const remarks = input.remarks?.trim() || null;

  if (!Number.isFinite(userId) || userId <= 0) {
    return { ok: false, error: "Invalid customer ID." };
  }

  if (decision !== "APPROVED" && decision !== "REJECTED") {
    return { ok: false, error: "Invalid verification decision." };
  }

  return applyCustomerVerification({
    actorUserId: session.userId,
    userId,
    verified: decision === "APPROVED",
    remarks,
    requireApprovedRevisions: false,
  });
}

/**
 * Per-document review action (PDF Admin Review & Section 13):
 * Allows Admin/Staff to set an individual document to APPROVED, PENDING_REVIEW,
 * or REJECTED (with remarks), triggering an automated Document Replacement email
 * when rejected.
 */
export async function reviewUserDocumentAction(formData: FormData) {
  const session = await requireRole("admin", "staff");
  const revisionId = int(formData, "revision_id");
  const userId = int(formData, "user_id");
  const rawDocType = str(formData, "doc_type");
  const decision = str(formData, "decision"); // "APPROVED" | "REJECTED" | "PENDING_REVIEW"
  const remarks = str(formData, "admin_remarks") || null;
  const returnTo = str(formData, "return_to") || "/admin/users?role=user";

  if (
    !userId ||
    (decision !== "APPROVED" && decision !== "REJECTED" && decision !== "PENDING_REVIEW")
  ) {
    flashRedirect(returnTo, "error", "Invalid document review parameters.");
  }

  const docLabels: Record<string, string> = {
    primary_id: "Valid ID 1 (Primary ID)",
    secondary_id: "Valid ID 2 (Secondary ID)",
    proof_of_billing: "Proof of Billing",
  };
  const colMap: Record<string, "primary_id_url" | "secondary_id_url" | "proof_of_billing_url"> = {
    primary_id: "primary_id_url",
    secondary_id: "secondary_id_url",
    proof_of_billing: "proof_of_billing_url",
  };

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;
  const nowIso = new Date().toISOString();
  const cleanRemarks =
    decision === "REJECTED"
      ? remarks || "Please upload a clearer, readable copy of this document."
      : decision === "PENDING_REVIEW"
        ? remarks
        : null;

  let docType = rawDocType || "primary_id";

  if (revisionId > 0) {
    const { data: rev, error } = await db
      .from("user_document_revisions")
      .update({
        status: decision,
        admin_remarks: cleanRemarks,
        reviewed_by: session.userId,
        reviewed_at: nowIso,
      })
      .eq("id", revisionId)
      .eq("user_id", userId)
      .select("doc_type")
      .maybeSingle();

    if (error) {
      flashRedirect(returnTo, "error", `Document review failed: ${error.message}`);
    }
    if ((rev as { doc_type?: string } | null)?.doc_type) {
      docType = (rev as { doc_type: string }).doc_type;
    }
  } else {
    // Legacy user document without a revision row yet: seed v1 row with this review decision
    const col = colMap[docType];
    if (!col) {
      flashRedirect(returnTo, "error", "Invalid document type.");
    }
    const { data: uRow } = await db
      .from("users")
      .select("id, primary_id_url, secondary_id_url, proof_of_billing_url")
      .eq("id", userId)
      .maybeSingle();

    const filePath = (uRow as Record<string, string | null> | null)?.[col];
    if (!filePath) {
      flashRedirect(returnTo, "error", "No uploaded file found for this document slot.");
    }

    const { error: insErr } = await db.from("user_document_revisions").insert({
      user_id: userId,
      doc_type: docType,
      version: 1,
      file_path: filePath,
      file_name: filePath.split("/").pop() || docType,
      status: decision,
      admin_remarks: cleanRemarks,
      is_current: true,
      reviewed_by: session.userId,
      reviewed_at: nowIso,
    });

    if (insErr) {
      flashRedirect(returnTo, "error", `Document review failed: ${insErr.message}`);
    }
  }

  const documentLabel = docLabels[docType] ?? "Verification Document";

  if (decision === "REJECTED") {
    await db
      .from("users")
      .update({
        account_status: "REJECTED",
        id_verified: false,
        account_verification_remarks: cleanRemarks || `${documentLabel} requires replacement.`,
      })
      .eq("id", userId);

    const documentsUrl = `${resolveAppUrl()}/user/profile?tab=documents`;
    after(async () => {
      try {
        const { data: targetUser } = await db
          .from("users")
          .select("name, email")
          .eq("id", userId)
          .maybeSingle();

        const typedTarget = targetUser as { name?: string | null; email?: string | null } | null;
        if (typedTarget?.email) {
          await queueEmail({
            type: "document_replacement",
            email: typedTarget.email,
            data: {
              name: typedTarget.name || "Customer",
              documentLabel,
              remarks: cleanRemarks || "Please upload a clearer, readable copy of this document.",
              documentsUrl,
            },
          });
        }
      } catch (mailErr) {
        console.error("[reviewUserDocumentAction] replacement email failed:", mailErr);
      }
    });
  } else if (decision === "PENDING_REVIEW") {
    await db
      .from("users")
      .update({
        account_status: "PENDING_VERIFICATION",
        id_verified: false,
      })
      .eq("id", userId);
  } else if (decision === "APPROVED") {
    // If account was previously REJECTED and no other current doc is REJECTED, return to PENDING_VERIFICATION
    const [{ data: remainingRevs }, { data: userStatusRow }] = await Promise.all([
      db
        .from("user_document_revisions")
        .select("status")
        .eq("user_id", userId)
        .eq("is_current", true),
      db
        .from("users")
        .select("account_status")
        .eq("id", userId)
        .maybeSingle(),
    ]);

    const hasRejected = (remainingRevs ?? []).some(
      (r) => (r as { status: string }).status === "REJECTED",
    );

    if (
      !hasRejected &&
      (userStatusRow as { account_status?: string } | null)?.account_status === "REJECTED"
    ) {
      await db
        .from("users")
        .update({
          account_status: "PENDING_VERIFICATION",
          account_verification_remarks: null,
        })
        .eq("id", userId);
    }
  }

  revalidatePath("/admin/users");
  revalidatePath("/staff/customers");
  revalidatePath("/user/profile");
  revalidatePath("/user/dashboard");
  const returnToPath = returnTo.split("?")[0];
  if (
    returnToPath &&
    returnToPath.startsWith("/") &&
    !["/admin/users", "/staff/customers", "/user/profile", "/user/dashboard"].includes(returnToPath)
  ) {
    revalidatePath(returnToPath);
  }
  flashRedirect(
    returnTo,
    "success",
    decision === "APPROVED"
      ? `${documentLabel} marked APPROVED.`
      : decision === "PENDING_REVIEW"
        ? `${documentLabel} set to PENDING REVIEW.`
        : `${documentLabel} marked REJECTED / FOR REPLACEMENT and notification email sent.`,
  );
}
