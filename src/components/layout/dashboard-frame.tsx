"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";

import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { RealtimeListener } from "@/components/common/realtime-listener";
import { ROLE_HOME } from "@/lib/constants";
import {
  ensureAudioUnlocked,
  isNotificationsMuted,
  playUrgentAlertChime,
  setNotificationsMuted,
  useNotificationMuted,
} from "@/lib/notification-sound";
import {
  buildPendingUserNotification,
  buildTableNotification,
  parseReadIds,
  readStoredReadIdsRaw,
  subscribeReadNotifications,
  writeStoredReadIds,
  type DashboardNotification,
  type NotificationTableRow,
  type PendingVerificationRow,
} from "@/lib/notifications";
import { cn } from "@/lib/utils";
import type { AppSession, Branch } from "@/lib/types";
import { createClient } from "@/utils/supabase/client";

const SIDEBAR_COLLAPSED_KEY = "instacar-sidebar-collapsed";
const SIDEBAR_COLLAPSE_EVENT = "instacar:sidebar-collapse-change";

function readSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function subscribeSidebarCollapsed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === SIDEBAR_COLLAPSED_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(SIDEBAR_COLLAPSE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(SIDEBAR_COLLAPSE_EVENT, callback);
  };
}

/**
 * Client frame that owns the off-canvas sidebar state shared between the
 * sidebar itself and the top bar hamburger button, plus desktop collapse
 * persistence and admin/staff realtime urgent alerts.
 */
export function DashboardFrame({
  session,
  branches,
  initialNotifications = [],
  children,
}: {
  session: AppSession;
  branches: Branch[];
  initialNotifications?: DashboardNotification[];
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tabletCollapsed, setTabletCollapsed] = useState(false);
  const desktopCollapsed = useSyncExternalStore(
    subscribeSidebarCollapsed,
    readSidebarCollapsed,
    () => false,
  );
  const pathname = usePathname();

  const isStaffOrAdmin = session.role === "admin" || session.role === "staff";
  const muted = useNotificationMuted();
  const readIdsRaw = useSyncExternalStore(
    subscribeReadNotifications,
    readStoredReadIdsRaw,
    () => "[]",
  );
  const readIds = useMemo(() => parseReadIds(readIdsRaw), [readIdsRaw]);
  const [liveNotifications, setLiveNotifications] = useState<DashboardNotification[]>([]);
  const [resolvedUserIds, setResolvedUserIds] = useState<number[]>([]);
  const [resolvedIds, setResolvedIds] = useState<string[]>([]);
  const knownIdsRef = useRef<Set<string> | null>(null);
  if (knownIdsRef.current === null) {
    knownIdsRef.current = new Set(initialNotifications.map((n) => n.id));
  }

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen((open) => !open);
    } else {
      setTabletCollapsed((collapsed) => !collapsed);
    }
  };

  const handleToggleDesktopCollapse = useCallback(() => {
    try {
      const next = !readSidebarCollapsed();
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "true" : "false");
      window.dispatchEvent(new CustomEvent(SIDEBAR_COLLAPSE_EVENT));
    } catch {
      /* ignore */
    }
  }, []);

  // Unlock Web Audio on first user gesture
  useEffect(() => {
    if (!isStaffOrAdmin) return;
    return ensureAudioUnlocked();
  }, [isStaffOrAdmin]);

  // Chime if server refresh delivers a newly arrived urgent notification (e.g. for staff)
  useEffect(() => {
    if (!isStaffOrAdmin) return;
    const known = knownIdsRef.current;
    if (!known) return;

    let hasNewUrgent = false;
    for (const item of initialNotifications) {
      if (!known.has(item.id)) {
        known.add(item.id);
        if (item.priority === "urgent" && !item.read) {
          hasNewUrgent = true;
        }
      }
    }

    if (hasNewUrgent && !isNotificationsMuted()) {
      void playUrgentAlertChime();
    }
  }, [initialNotifications, isStaffOrAdmin]);

  // Listen for realtime urgent notifications from RealtimeListener
  useEffect(() => {
    if (!isStaffOrAdmin) return;

    const onUrgentNotification = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          source: "users" | "notifications";
          row: Record<string, unknown>;
        }>
      ).detail;
      if (!detail?.row) return;

      const notif =
        detail.source === "users"
          ? buildPendingUserNotification(
              detail.row as unknown as PendingVerificationRow,
              session.role,
              false,
            )
          : buildTableNotification(
              detail.row as unknown as NotificationTableRow,
              session.role,
              false,
            );

      if (detail.source === "notifications") {
        const targetRoles = (detail.row as NotificationTableRow).target_roles;
        if (
          Array.isArray(targetRoles) &&
          targetRoles.length > 0 &&
          !targetRoles.includes(session.role)
        ) {
          return;
        }
      }

      if (notif.userId) {
        setResolvedUserIds((prev) => prev.filter((id) => id !== notif.userId));
      }
      setResolvedIds((prev) => prev.filter((id) => id !== notif.id));

      const known = knownIdsRef.current;
      const isNew = known ? !known.has(notif.id) : true;
      if (known) known.add(notif.id);

      setLiveNotifications((prev) => {
        const filtered = prev.filter((item) => item.id !== notif.id);
        return [notif, ...filtered];
      });

      // Ensure a re-submitted account becomes unread again
      if (isNew) {
        const currentRead = parseReadIds(readStoredReadIdsRaw());
        if (currentRead.includes(notif.id)) {
          writeStoredReadIds(currentRead.filter((id) => id !== notif.id));
        }

        if (notif.priority === "urgent" && !isNotificationsMuted()) {
          void playUrgentAlertChime();
        }
      }
    };

    const onResolved = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: number; id?: string }>).detail;
      const userId = detail?.userId;
      const notifId = detail?.id;
      if (!userId && !notifId) return;
      if (userId) {
        setResolvedUserIds((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
        setLiveNotifications((prev) => prev.filter((n) => n.userId !== userId));
        knownIdsRef.current?.delete(`verify-user-${userId}`);
      }
      if (notifId) {
        setResolvedIds((prev) => (prev.includes(notifId) ? prev : [...prev, notifId]));
        setLiveNotifications((prev) => prev.filter((n) => n.id !== notifId));
        knownIdsRef.current?.delete(notifId);
      }
    };

    window.addEventListener("instacar:urgent-notification", onUrgentNotification);
    window.addEventListener("instacar:urgent-notification-resolved", onResolved);
    return () => {
      window.removeEventListener("instacar:urgent-notification", onUrgentNotification);
      window.removeEventListener("instacar:urgent-notification-resolved", onResolved);
    };
  }, [isStaffOrAdmin, session.role]);

  const notifications = useMemo(() => {
    if (!isStaffOrAdmin) return [];
    const readSet = new Set(readIds);
    const resolvedSet = new Set(resolvedUserIds);
    const resolvedIdSet = new Set(resolvedIds);
    const merged = new Map<string, DashboardNotification>();

    for (const item of [...liveNotifications, ...initialNotifications]) {
      if (item.userId && resolvedSet.has(item.userId)) continue;
      if (resolvedIdSet.has(item.id)) continue;
      if (!merged.has(item.id)) {
        merged.set(item.id, {
          ...item,
          read: item.read || readSet.has(item.id),
        });
      }
    }

    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [initialNotifications, isStaffOrAdmin, liveNotifications, readIds, resolvedIds, resolvedUserIds]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleMarkNotificationRead = useCallback(
    (id: string) => {
      const current = parseReadIds(readStoredReadIdsRaw());
      if (!current.includes(id)) {
        writeStoredReadIds([...current, id]);
      }

      const target = notifications.find((n) => n.id === id);
      if (target?.tableId) {
        const supabase = createClient();
        void supabase
          .from("notifications")
          .update({ is_read: true, read_at: new Date().toISOString() })
          .eq("id", target.tableId)
          .then(() => undefined, () => undefined);
      }
    },
    [notifications],
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    const current = parseReadIds(readStoredReadIdsRaw());
    const allIds = notifications.map((n) => n.id);
    writeStoredReadIds(Array.from(new Set([...current, ...allIds])));

    const tableIds = notifications
      .map((n) => n.tableId)
      .filter((id): id is number => typeof id === "number" && id > 0);
    if (tableIds.length > 0) {
      const supabase = createClient();
      void supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .in("id", tableIds)
        .then(() => undefined, () => undefined);
    }
  }, [notifications]);

  const handleToggleMute = useCallback(() => {
    setNotificationsMuted(!muted);
  }, [muted]);

  const handleTestSound = useCallback(() => {
    void playUrgentAlertChime();
  }, []);

  // Auto-close mobile sidebar and open modals on navigation
  useEffect(() => {
    setSidebarOpen(false);
    window.dispatchEvent(new CustomEvent("instacar:close-modals"));
  }, [pathname]);

  // Multi-tab session conflict protection:
  // If another tab changed the active session role (e.g. logging in as User in Tab 2 while Tab 1 is on Admin),
  // immediately reload to the correct role home to prevent router freezing or deadlocks.
  useEffect(() => {
    const isMismatched =
      (session.role === "user" && (pathname.startsWith("/admin") || pathname.startsWith("/staff") || pathname.startsWith("/operator"))) ||
      (session.role !== "admin" && pathname.startsWith("/admin"));

    if (isMismatched) {
      window.location.replace(ROLE_HOME[session.role]);
    }
  }, [pathname, session.role]);

  return (
    <div className="min-h-screen bg-background">
      <RealtimeListener />
      <Suspense
        fallback={
          <aside
            className={cn(
              "fixed inset-y-0 left-0 z-[1090] hidden border-r border-[#333] bg-black p-[20px_14px] md:block",
              desktopCollapsed
                ? "md:w-[72px] lg:w-[72px] xl:w-[72px]"
                : "md:w-[200px] lg:w-[240px] xl:w-[260px]",
            )}
          />
        }
      >
        <Sidebar
          role={session.role}
          branches={branches}
          viewBranch={session.viewBranch}
          open={sidebarOpen}
          tabletCollapsed={tabletCollapsed}
          desktopCollapsed={desktopCollapsed}
          onToggleDesktopCollapse={handleToggleDesktopCollapse}
          onClose={() => setSidebarOpen(false)}
        />
      </Suspense>

      <div
        className={cn(
          "min-w-0 max-w-full transition-all duration-300",
          tabletCollapsed
            ? "md:pl-0"
            : desktopCollapsed
              ? "md:pl-[72px]"
              : "md:pl-[200px]",
          desktopCollapsed ? "lg:pl-[72px] xl:pl-[72px]" : "lg:pl-[240px] xl:pl-[260px]",
        )}
      >
        <Topbar
          session={session}
          branches={branches}
          onToggleSidebar={handleToggleSidebar}
          notifications={notifications}
          unreadCount={unreadCount}
          notificationsMuted={muted}
          onToggleMuteNotifications={handleToggleMute}
          onTestNotificationSound={handleTestSound}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />

        <main className="min-w-0 max-w-full overflow-x-hidden px-3.5 pt-4 pb-28 sm:px-5 sm:pt-5 sm:pb-28 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
