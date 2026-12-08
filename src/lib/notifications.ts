import type { UserRole } from "@/lib/types";

export type DashboardNotification = {
  id: string;
  tableId?: number;
  userId?: number;
  type: "account_verification" | "general";
  priority: "urgent" | "normal";
  badgeLabel?: string;
  title: string;
  customerName?: string | null;
  customerEmail?: string | null;
  href: string;
  createdAt: string;
  read: boolean;
};

export type PendingVerificationRow = {
  id: number;
  name?: string | null;
  email?: string | null;
  created_at?: string | null;
  id_verified?: boolean | null;
  account_status?: string | null;
};

export type NotificationTableRow = {
  id: number | string;
  user_id?: number | null;
  type?: string | null;
  priority?: string | null;
  title?: string | null;
  message?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  target_url?: string | null;
  target_roles?: string[] | null;
  href?: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
};

export const READ_NOTIFICATIONS_KEY = "instacar-read-notifications";
const READ_NOTIFICATIONS_EVENT = "instacar:notifications-read-change";

export function verificationTargetHref(role: UserRole, email?: string | null): string {
  const query = email ? `&search=${encodeURIComponent(email)}` : "";
  if (role === "staff") {
    return email ? `/staff/customers?search=${encodeURIComponent(email)}` : "/staff/customers";
  }
  return `/admin/users?role=user${query}`;
}

export function buildPendingUserNotification(
  user: PendingVerificationRow,
  role: UserRole,
  read = false,
): DashboardNotification {
  const email = user.email?.trim() || null;
  const name = user.name?.trim() || "New Customer";
  return {
    id: `verify-user-${user.id}`,
    userId: user.id,
    type: "account_verification",
    priority: "urgent",
    badgeLabel: "URGENT • VERIFY ACCOUNT",
    title: "Pending customer verification",
    customerName: name,
    customerEmail: email,
    href: verificationTargetHref(role, email),
    createdAt: user.created_at || new Date().toISOString(),
    read,
  };
}

export function buildTableNotification(
  row: NotificationTableRow,
  role: UserRole,
  read = false,
): DashboardNotification {
  const isAccountVerification =
    row.type === "account_verification" || row.priority === "urgent";
  const rawHref = row.target_url || row.href;
  const defaultHref = verificationTargetHref(role, row.customer_email);
  const href =
    role === "staff" && rawHref?.startsWith("/admin/users")
      ? defaultHref
      : rawHref || defaultHref;
  const numericId = Number(row.id);

  return {
    id: row.user_id && isAccountVerification ? `verify-user-${row.user_id}` : `notif-${row.id}`,
    tableId: Number.isFinite(numericId) && numericId > 0 ? numericId : undefined,
    userId: row.user_id ?? undefined,
    type: row.type === "account_verification" ? "account_verification" : "general",
    priority: row.priority === "urgent" || isAccountVerification ? "urgent" : "normal",
    badgeLabel: isAccountVerification ? "URGENT • VERIFY ACCOUNT" : undefined,
    title: row.title?.trim() || row.message?.trim() || "New alert",
    customerName: row.customer_name?.trim() || null,
    customerEmail: row.customer_email?.trim() || null,
    href,
    createdAt: row.created_at || new Date().toISOString(),
    read: Boolean(row.is_read) || read,
  };
}

export function formatRelativeTimestamp(iso: string): string {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function readStoredReadIdsRaw(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(READ_NOTIFICATIONS_KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function parseReadIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function writeStoredReadIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    // Cap stored IDs to keep localStorage lean
    window.localStorage.setItem(READ_NOTIFICATIONS_KEY, JSON.stringify(ids.slice(-200)));
    window.dispatchEvent(new CustomEvent(READ_NOTIFICATIONS_EVENT));
  } catch {
    /* ignore */
  }
}

export function subscribeReadNotifications(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === READ_NOTIFICATIONS_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(READ_NOTIFICATIONS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(READ_NOTIFICATIONS_EVENT, callback);
  };
}
