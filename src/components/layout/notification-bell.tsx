"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ShieldAlert,
  Volume2,
  VolumeX,
} from "lucide-react";

import { NotificationVerificationModal } from "@/components/admin/view-customer-documents-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatRelativeTimestamp, type DashboardNotification } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/types";

export function NotificationBell({
  notifications,
  unreadCount,
  muted,
  role,
  onToggleMute,
  onTestSound,
  onMarkRead,
  onMarkAllRead,
}: {
  notifications: DashboardNotification[];
  unreadCount: number;
  muted: boolean;
  role: UserRole;
  onToggleMute: () => void;
  onTestSound: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [activeVerification, setActiveVerification] = useState<DashboardNotification | null>(
    null,
  );

  const urgentUnreadCount = notifications.filter(
    (n) => !n.read && n.priority === "urgent",
  ).length;
  const viewAllHref =
    role === "staff" ? "/staff/customers" : "/admin/users?role=user&verification=unverified";

  const handleOpenNotification = (item: DashboardNotification) => {
    if (!item.read) {
      onMarkRead(item.id);
    }
    setOpen(false);
    if (
      item.type === "account_verification" &&
      item.userId &&
      (role === "admin" || role === "staff")
    ) {
      setActiveVerification(item);
      return;
    }
    router.push(item.href);
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.currentTarget.blur()}
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
          title={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
          className={cn(
            "relative inline-flex size-9 sm:size-11 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-black bg-white text-black transition-all hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] dark:border-[#facc15] dark:bg-[#18181b] dark:text-[#facc15] dark:hover:border-white dark:hover:shadow-[0_0_12px_rgba(255,255,255,0.35)] cursor-pointer",
            urgentUnreadCount > 0 && "ring-2 ring-[#ffcc00]/40",
          )}
        >
          {urgentUnreadCount > 0 ? (
            <BellRing className="size-4" />
          ) : (
            <Bell className="size-4" />
          )}

          {unreadCount > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="absolute -right-1.5 -top-1.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black leading-none text-white ring-2 ring-white dark:ring-[#141414]"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[380px] sm:w-[420px] max-w-[calc(100vw-1.5rem)] p-0 rounded-xl border border-[#e2e8f0] bg-white text-foreground shadow-2xl dark:border-[#27272a] dark:bg-[#141414] overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] px-4 py-3 dark:border-[#27272a]">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-tight text-foreground">
              Notifications
            </span>
            {unreadCount > 0 ? (
              <span className="inline-flex items-center rounded-full bg-[#FFD700] px-2 py-0.5 text-[10px] font-black text-black">
                {unreadCount} new
              </span>
            ) : (
              <span className="text-[11px] font-medium text-muted-foreground">
                All caught up
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? "Unmute alert sound" : "Mute alert sound"}
              aria-label={muted ? "Unmute alert sound" : "Mute alert sound"}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer",
                muted
                  ? "border-border bg-muted text-muted-foreground hover:text-foreground"
                  : "border-[#ffcc00]/50 bg-[#fffbe6] text-[#8a6a00] hover:bg-[#fff3b0] dark:bg-[#1a1600] dark:text-[#ffcc00] dark:hover:bg-[#262100]",
              )}
            >
              {muted ? (
                <VolumeX className="size-3.5" />
              ) : (
                <Volume2 className="size-3.5" />
              )}
              <span>{muted ? "Muted" : "Sound"}</span>
            </button>

            <button
              type="button"
              onClick={onTestSound}
              title="Play test urgent alert sound"
              className="inline-flex items-center rounded-lg border border-border bg-background px-2 py-1 text-[11px] font-bold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
            >
              Test sound
            </button>
          </div>
        </div>

        {/* Sub-bar with Mark all read */}
        {notifications.length > 0 && (
          <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#f8f9fa] px-4 py-2 dark:border-[#27272a] dark:bg-[#18181b]">
            <span className="text-[11px] font-semibold text-muted-foreground">
              {notifications.length}{" "}
              {notifications.length === 1 ? "alert" : "alerts"}
            </span>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a6a00] hover:underline disabled:opacity-40 disabled:no-underline dark:text-[#FFD700] cursor-pointer disabled:cursor-default"
            >
              <CheckCheck className="size-3.5" />
              Mark all read
            </button>
          </div>
        )}

        {/* Notification Rows */}
        <div className="max-h-[380px] overflow-y-auto divide-y divide-[#e2e8f0] dark:divide-[#27272a]">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" />
              </div>
              <p className="text-sm font-bold text-foreground">No pending alerts</p>
              <p className="mt-1 text-xs text-muted-foreground">
                New customer registrations needing verification will appear here in real time.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const isUrgent = item.priority === "urgent";
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleOpenNotification(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenNotification(item);
                    }
                  }}
                  className={cn(
                    "group flex items-start gap-3 p-3.5 text-left transition-colors hover:bg-[#f8fafc] dark:hover:bg-[#1f1f23] cursor-pointer outline-none focus-visible:bg-[#f8fafc] dark:focus-visible:bg-[#1f1f23]",
                    !item.read &&
                      (isUrgent
                        ? "bg-[#fffbe6]/70 dark:bg-[#1a1600]/45"
                        : "bg-muted/40"),
                  )}
                >
                  {/* Category Icon */}
                  <div
                    className={cn(
                      "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border",
                      isUrgent
                        ? "border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-400"
                        : "border-[#ffcc00]/40 bg-[#FFD700]/20 text-[#8a6a00] dark:text-[#FFD700]",
                    )}
                  >
                    {item.type === "account_verification" ? (
                      <ShieldAlert className="size-4" />
                    ) : (
                      <Bell className="size-4" />
                    )}
                  </div>

                  {/* Body */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {item.badgeLabel ? (
                          <span className="inline-flex shrink-0 items-center rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                            {item.badgeLabel}
                          </span>
                        ) : null}
                        <span className="truncate text-[11px] font-medium text-muted-foreground">
                          {formatRelativeTimestamp(item.createdAt)}
                        </span>
                      </div>

                      {!item.read && (
                        <span
                          aria-label="Unread"
                          className="size-2.5 shrink-0 rounded-full bg-[#FFD700] ring-2 ring-[#FFD700]/30"
                        />
                      )}
                    </div>

                    <p className="mt-1 text-xs font-bold leading-snug text-foreground">
                      {item.title}
                    </p>

                    {(item.customerName || item.customerEmail) && (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground/90">
                          {item.customerName || "Customer"}
                        </span>
                        {item.customerEmail ? ` • ${item.customerEmail}` : ""}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8a6a00] group-hover:underline dark:text-[#FFD700]">
                        Verify account
                        <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                      </span>

                      {!item.read && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkRead(item.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                        >
                          <Check className="size-3" />
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-[#e2e8f0] bg-[#f8f9fa] px-4 py-2.5 dark:border-[#27272a] dark:bg-[#18181b]">
          <Link
            href={viewAllHref}
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-foreground transition-colors hover:text-[#8a6a00] dark:hover:text-[#FFD700]"
          >
            <span>Open Customer Verification Queue</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>

    <NotificationVerificationModal
      open={Boolean(activeVerification)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setActiveVerification(null);
      }}
      notification={activeVerification}
      role={role}
    />
    </>
  );
}
