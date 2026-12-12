import { DashboardFrame } from "@/components/layout/dashboard-frame";
import { getSupabase, requireSession } from "@/lib/auth";
import {
  buildPendingUserNotification,
  buildTableNotification,
  type DashboardNotification,
  type NotificationTableRow,
  type PendingVerificationRow,
} from "@/lib/notifications";
import { getAdminClient } from "@/lib/supabase-admin";
import type { Branch } from "@/lib/types";

/**
 * Dashboard shell — the Next.js equivalent of the legacy
 * `pages/components/sidebar.php` + `pages/components/header.php` pair.
 */
export async function DashboardShell({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const supabase = await getSupabase();

  let branches: Branch[] = [];
  let initialNotifications: DashboardNotification[] = [];

  if (session.role === "admin") {
    const { data } = await supabase
      .from("branches")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true });
    branches = (data ?? []) as Branch[];
  }

  if (session.role === "admin" || session.role === "staff") {
    const db = getAdminClient() ?? supabase;

    const { data: pendingUsers } = await db
      .from("users")
      .select("id, name, email, created_at, id_verified, account_status")
      .eq("role", "user")
      .eq("id_verified", false)
      .order("created_at", { ascending: false })
      .limit(50);

    const byId = new Map<string, DashboardNotification>();
    for (const row of (pendingUsers ?? []) as PendingVerificationRow[]) {
      if (row.account_status === "REJECTED") continue;
      const notif = buildPendingUserNotification(row, session.role);
      byId.set(notif.id, notif);
    }

    // Safely include rows from `public.notifications` if the table exists
    try {
      const { data: notifRows, error: notifError } = await db
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);

      if (!notifError && Array.isArray(notifRows)) {
        for (const row of notifRows as NotificationTableRow[]) {
          if (
            Array.isArray(row.target_roles) &&
            row.target_roles.length > 0 &&
            !row.target_roles.includes(session.role)
          ) {
            continue;
          }
          if (row.type === "account_verification" && row.is_read) {
            continue;
          }
          const mapped = buildTableNotification(row, session.role);
          const existing = byId.get(mapped.id);
          if (existing) {
            existing.tableId = mapped.tableId ?? existing.tableId;
            existing.read = existing.read || mapped.read;
            existing.title = mapped.title || existing.title;
          } else {
            byId.set(mapped.id, mapped);
          }
        }
      }
    } catch {
      /* `notifications` table optional */
    }

    initialNotifications = Array.from(byId.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  return (
    <DashboardFrame
      session={session}
      branches={branches}
      initialNotifications={initialNotifications}
    >
      {children}
    </DashboardFrame>
  );
}
