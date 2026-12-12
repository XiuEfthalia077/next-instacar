import { NextResponse } from "next/server";

import { getSession, getSupabase } from "@/lib/auth";
import { BUCKETS, signedFileUrls } from "@/lib/storage";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AccountVerificationStatus, UserDocumentRevision } from "@/lib/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role !== "admin" && session.role !== "staff") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number.parseInt(id, 10);
  if (!Number.isFinite(userId) || userId <= 0) {
    return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  }

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const [{ data: userRow, error: userError }, { data: revRows, error: revError }] =
    await Promise.all([
      db
        .from("users")
        .select(
          "id, name, email, phone, role, created_at, id_verified, account_status, account_verification_remarks, primary_id_url, secondary_id_url, proof_of_billing_url",
        )
        .eq("id", userId)
        .eq("role", "user")
        .maybeSingle(),
      db
        .from("user_document_revisions")
        .select("*")
        .eq("user_id", userId)
        .order("version", { ascending: false }),
    ]);

  if (userError) {
    return NextResponse.json(
      { error: "Failed to load customer profile." },
      { status: 500 },
    );
  }

  if (!userRow) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  const typedUser = userRow as {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    created_at: string | null;
    id_verified: boolean | null;
    account_status: AccountVerificationStatus | null;
    account_verification_remarks: string | null;
    primary_id_url: string | null;
    secondary_id_url: string | null;
    proof_of_billing_url: string | null;
  };

  const revisions = revError ? [] : ((revRows ?? []) as UserDocumentRevision[]);

  const rawPaths = Array.from(
    new Set(
      [
        typedUser.primary_id_url,
        typedUser.secondary_id_url,
        typedUser.proof_of_billing_url,
        ...revisions.map((r) => r.file_path),
      ].filter((p): p is string => Boolean(p && p.trim())),
    ),
  );

  const signedUrls: Record<string, string> = {};
  if (rawPaths.length > 0) {
    const resolved = await signedFileUrls(db, BUCKETS.userDocuments, rawPaths);
    rawPaths.forEach((p, idx) => {
      if (resolved[idx]) signedUrls[p] = resolved[idx];
    });
  }

  return NextResponse.json(
    {
      customer: {
        ...typedUser,
        revisions,
        signedUrls,
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
