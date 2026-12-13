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

  const isAdmin = session.role === "admin";
  const isStaffOrAdmin = isAdmin || session.role === "staff";
  const db = isStaffOrAdmin ? (getAdminClient() ?? supabase) : null;

  const branchesPromise = isAdmin
    ? supabase
        .from("branches")
        .select("id, name, address, phone, is_active, created_at")
        .eq("is_active", true)
        .order("name", { ascending: true })
        .then(({ data }) => (data ?? []) as Branch[])
    : Promise.resolve<Branch[]>([]);

  const pendingUsersPromise = db
    ? db
        .from("users")
        .select("id, name, email, created_at, id_verified, account_status")
        .eq("role", "user")
        .eq("id_verified", false)
        .order("created_at", { ascending: false })
        .limit(50)
        .then(({ data }) => (data ?? []) as PendingVerificationRow[])
    : Promise.resolve<PendingVerificationRow[]>([]);

  const notifRowsPromise = db
    ? (async (): Promise<NotificationTableRow[]> => {
        try {
          const { data, error } = await db
            .from("notifications")
            .select(
              "id, user_id, type, priority, title, message, customer_name, customer_email, target_url, target_roles, is_read, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(20);
          return !error && Array.isArray(data) ? (data as NotificationTableRow[]) : [];
        } catch {
          /* `notifications` table optional */
          return [];
        }
      })()
    : Promise.resolve<NotificationTableRow[]>([]);

  const [resolvedBranches, pendingUsers, notifRows] = await Promise.all([
    branchesPromise,
    pendingUsersPromise,
    notifRowsPromise,
  ]);

  branches = resolvedBranches;

  if (isStaffOrAdmin) {
    const byId = new Map<string, DashboardNotification>();
    for (const row of pendingUsers) {
      if (row.account_status === "REJECTED") continue;
      const notif = buildPendingUserNotification(row, session.role);
      byId.set(notif.id, notif);
    }

    for (const row of notifRows) {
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
