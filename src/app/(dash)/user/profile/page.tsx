import { connection } from "next/server";

import { Flash } from "@/components/common/flash";
import { PageHeader } from "@/components/common/page-header";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { getCurrentUser, getSupabase, requireRole } from "@/lib/auth";
import { readFlash, searchParam } from "@/lib/flash";
import { BUCKETS, signedFileUrls } from "@/lib/storage";
import { getAdminClient } from "@/lib/supabase-admin";
import type { UserDocumentRevision } from "@/lib/types";

export const instant = false;

function extractPendingEmail(
  verificationToken: string | null | undefined,
  tokenExpiry: string | null | undefined,
): string | null {
  if (!verificationToken || !verificationToken.startsWith("email_change:")) return null;
  if (tokenExpiry && new Date() > new Date(tokenExpiry)) return null;
  const parts = verificationToken.split(":");
  return parts[1] || null;
}

export default async function UserProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const session = await requireRole("user");
  const params = await searchParams;
  const flash = readFlash(params);
  const initialTab =
    searchParam(params, "tab") === "documents"
      ? "documents"
      : searchParam(params, "tab") === "security"
        ? "security"
        : "personal";

  // Fetch user profile and document revision history in parallel
  const supabase = await getSupabase();
  const [user, { data: revisionsData }] = await Promise.all([
    getCurrentUser(),
    supabase
      .from("user_document_revisions")
      .select(
        "id, user_id, doc_type, version, file_path, file_name, status, admin_remarks, is_current, reviewed_by, reviewed_at, uploaded_at",
      )
      .eq("user_id", session.userId)
      .order("version", { ascending: false }),
  ]);

  const documentRevisions = (revisionsData ?? []) as UserDocumentRevision[];

  // Build signed URLs for viewing current and historical documents
  const rawPaths = Array.from(
    new Set(
      [
        user?.primary_id_url,
        user?.secondary_id_url,
        user?.proof_of_billing_url,
        ...documentRevisions.map((r) => r.file_path),
      ].filter((p): p is string => Boolean(p && p.trim())),
    ),
  );

  const signedUrls: Record<string, string> = {};
  if (rawPaths.length > 0) {
    const db = getAdminClient() ?? supabase;
    const resolved = await signedFileUrls(db, BUCKETS.userDocuments, rawPaths);
    rawPaths.forEach((p, idx) => {
      if (resolved[idx]) signedUrls[p] = resolved[idx];
    });
  }

  const pendingEmail = extractPendingEmail(user?.verification_token, user?.token_expiry);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile & Settings"
        subtitle="Account Preferences"
        description="Manage your account information, verification documents, and security settings."
      />

      <Flash {...flash} />

      <ProfileEditor
        session={session}
        user={user}
        returnTo="/user/profile?tab=documents"
        documentRevisions={documentRevisions}
        signedUrls={signedUrls}
        pendingEmail={pendingEmail}
        initialTab={initialTab}
      />

      <footer className="pt-10 pb-4 text-center text-xs text-muted-foreground">
        © 2026 Car Rental System. All rights reserved.
      </footer>
    </div>
  );
}
