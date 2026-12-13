"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, ChevronsLeft, ChevronsRight, LogOut, X } from "lucide-react";

import { InstaCarLogo } from "@/components/common/instacar-logo";
import { triggerTopLoader } from "@/components/common/top-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/lib/actions/auth";
import { ROLE_HOME, SIDEBAR_NAV, isNavParent } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { Branch, UserRole } from "@/lib/types";

const STORAGE_KEY = "sidebar-open-groups";

function isHrefActive(
  pathname: string,
  searchParams: URLSearchParams,
  href: string,
) {
  const [path, query] = href.split("?");
  if (path !== pathname) return false;
  if (!query) return true;
  const [key, value] = query.split("=");
  return searchParams.get(key) === value;
}

function getActiveGroupLabels(
  groups: (typeof SIDEBAR_NAV)[UserRole],
  pathname: string,
  searchParams: URLSearchParams,
): string[] {
  const active: string[] = [];
  groups.forEach((group) => {
    group.items.forEach((entry) => {
      if (!isNavParent(entry)) return;
      const child = entry.children.find((c) =>
        isHrefActive(pathname, searchParams, c.href),
      );
      if (child && !active.includes(entry.label)) {
        active.push(entry.label);
      }
    });
  });
  return active;
}

export function Sidebar({
  role,
  open: mobileOpen = false,
  tabletCollapsed = false,
  desktopCollapsed = false,
  onToggleDesktopCollapse,
  onClose,
}: {
  role: UserRole;
  branches?: Branch[];
  viewBranch?: string | number;
  open?: boolean;
  tabletCollapsed?: boolean;
  desktopCollapsed?: boolean;
  onToggleDesktopCollapse?: () => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const groups = SIDEBAR_NAV[role];
  const isMinimized = desktopCollapsed && !mobileOpen;

  // Initialize with groups whose children match the current URL.
  // Because pathname and searchParams are identical on server and client,
  // this matches SSR without causing hydration mismatches.
  const [open, setOpen] = useState<string[]>(() =>
    getActiveGroupLabels(groups, pathname, searchParams).slice(0, 1),
  );

  const setMobileOpen = useCallback((value: boolean) => {
    if (!value) onClose?.();
  }, [onClose]);

  // Restore additional open collapse groups from sessionStorage after hydration.
  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
      if (Array.isArray(stored) && stored.length > 0) {
        setOpen((prev) => (prev.length > 0 ? prev : [stored[0]]));
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(open));
    } catch {
      /* ignore */
    }
  }, [open]);

  // Auto expand the group that owns the active child when navigating.
  useEffect(() => {
    const active = getActiveGroupLabels(groups, pathname, searchParams);
    if (active.length > 0) {
      setOpen([active[0]]);
    }
  }, [groups, pathname, searchParams]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, searchParams, setMobileOpen]);

  const handleLinkClick = (href?: string) => {
    setMobileOpen(false);
    if (href) triggerTopLoader(href);
  };

  const toggle = (label: string) =>
    setOpen((prev) => (prev.includes(label) ? [] : [label]));

  const renderChild = (child: { label: string; href: string; icon: typeof ChevronRight }) => {
    const active = isHrefActive(pathname, searchParams, child.href);
    const Icon = child.icon;
    return (
      <li key={child.href}>
        <Link
          href={child.href}
          prefetch={true}
          onClick={() => handleLinkClick(child.href)}
          onMouseEnter={() => router.prefetch(child.href)}
          className={cn(
            "flex items-center gap-2 rounded-lg px-3 py-2.5 min-h-[44px] text-[13px] transition-colors",
            active
              ? "font-bold text-[#FFD700]"
              : "text-[#BBBBBB] hover:text-[#FFD700]",
          )}
        >
          <Icon className="size-3.5 shrink-0" />
          {child.label}
        </Link>
      </li>
    );
  };

  return (
    <>
      {/* Mobile overlay */}
      <div
        id="sidebarOverlay"
        onClick={() => setMobileOpen(false)}
        className={cn(
          "fixed inset-0 z-[1080] bg-black/70 backdrop-blur-[2px] transition-opacity duration-300 ease-in-out md:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-[1090] flex w-[280px] -translate-x-full flex-col overflow-y-auto border-r border-[#333] bg-black p-[20px_14px] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
          // Mobile open state
          mobileOpen && "translate-x-0",
          // Tablet width & collapsible state
          tabletCollapsed ? "md:-translate-x-full" : "md:translate-x-0",
          // Desktop/Tablet minimized vs expanded width
          isMinimized
            ? "md:w-[72px] md:px-2.5 md:py-4 lg:w-[72px] xl:w-[72px]"
            : "md:w-[200px] lg:w-[240px] xl:w-[260px]",
          // Laptop/Desktop layout (always visible)
          "lg:translate-x-0",
        )}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="absolute right-3.5 top-3.5 size-11 flex items-center justify-center rounded-xl bg-white/10 text-white md:hidden hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
        >
          <X className="size-6" />
        </button>

        {isMinimized ? (
          <div className="mb-4 flex flex-col items-center gap-2.5">
            <Link
              href={ROLE_HOME[role] || "/admin/dashboard"}
              className="flex size-10 items-center justify-center rounded-xl transition-transform hover:scale-105"
              title={`InstaCar (${role} Portal) — Go to Dashboard`}
              aria-label="InstaCar Dashboard"
            >
              <InstaCarLogo variant="icon" tone="dark" className="h-9 w-9" />
            </Link>
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="hidden md:inline-flex size-8 items-center justify-center rounded-lg border border-[#333] bg-[#121212] text-[#BBBBBB] transition-colors hover:border-[#FFD700]/60 hover:bg-[#1A1A1A] hover:text-[#FFD700] cursor-pointer"
            >
              <ChevronsRight className="size-4" />
            </button>
          </div>
        ) : (
          <div className="mb-4 flex items-center justify-between gap-2 px-2">
            <Link
              href={ROLE_HOME[role] || "/admin/dashboard"}
              className="block min-w-0 group"
              title="Go to Dashboard"
              aria-label={`InstaCar ${role} Portal — Go to Dashboard`}
            >
              <InstaCarLogo
                variant="full"
                tone="dark"
                showTagline={true}
                className="h-9 w-auto max-w-full transition-opacity group-hover:opacity-90"
              />
              <small
                className="mt-1.5 block text-[10px] font-extrabold uppercase tracking-wide text-[#FFD700]"
              >
                {role} Portal
              </small>
            </Link>

            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden md:inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#333] bg-[#121212] text-[#BBBBBB] transition-colors hover:border-[#FFD700]/60 hover:bg-[#1A1A1A] hover:text-[#FFD700] cursor-pointer"
            >
              <ChevronsLeft className="size-4" />
            </button>
          </div>
        )}

        <nav aria-label="Sidebar navigation" className="flex-1">
          {groups.map((group, groupIdx) => (
            <div key={group.section ?? group.items[0]?.label}>
              {group.section ? (
                isMinimized ? (
                  groupIdx > 0 ? (
                    <div className="my-2.5 h-px bg-[#222]" aria-hidden="true" />
                  ) : null
                ) : (
                  <div className="mb-2.5 mt-6 px-2.5 text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#666]">
                    {group.section}
                  </div>
                )
              ) : null}

              <ul className="flex list-none flex-col px-0">
                {group.items.map((entry) => {
                  if (!isNavParent(entry)) {
                    const active = isHrefActive(
                      pathname,
                      searchParams,
                      entry.href,
                    );
                    const Icon = entry.icon;
                    return (
                      <li key={entry.href}>
                        <Link
                          href={entry.href}
                          prefetch={true}
                          onClick={() => handleLinkClick(entry.href)}
                          onMouseEnter={() => router.prefetch(entry.href)}
                          title={isMinimized ? entry.label : undefined}
                          aria-label={entry.label}
                          className={cn(
                            "relative mb-1 flex min-h-[44px] w-full items-center rounded-lg text-[13px] transition-colors",
                            isMinimized ? "justify-center px-0" : "gap-3 px-3 py-2.5",
                            active
                              ? cn(
                                  "bg-[#FFD700] font-bold text-black shadow-[0_4px_15px_rgba(255,215,0,0.3)] before:absolute before:top-1/2 before:h-[70%] before:w-1 before:-translate-y-1/2 before:rounded-[10px] before:bg-[#FFD700]",
                                  isMinimized ? "before:-left-2.5" : "before:-left-3.5",
                                )
                              : "text-[#EEEEEE] hover:bg-[#1A1A1A] hover:text-[#FFD700]",
                          )}
                        >
                          <Icon className="size-4 shrink-0" />
                          {!isMinimized && <span className="truncate">{entry.label}</span>}
                        </Link>
                      </li>
                    );
                  }

                  const isOpen = open.includes(entry.label);
                  const hasActiveChild = entry.children.some((child) =>
                    isHrefActive(pathname, searchParams, child.href),
                  );
                  const Icon = entry.icon;

                  if (isMinimized) {
                    return (
                      <li key={entry.label}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              title={entry.label}
                              aria-label={entry.label}
                              className={cn(
                                "relative mb-1 flex min-h-[44px] w-full items-center justify-center rounded-lg px-0 text-[13px] transition-colors cursor-pointer",
                                hasActiveChild
                                  ? "bg-[#1A1A1A] font-bold text-[#FFD700] before:absolute before:-left-2.5 before:top-1/2 before:h-[70%] before:w-1 before:-translate-y-1/2 before:rounded-[10px] before:bg-[#FFD700]"
                                  : "text-[#EEEEEE] hover:bg-[#1A1A1A] hover:text-[#FFD700]",
                              )}
                            >
                              <Icon className="size-4 shrink-0" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            side="right"
                            align="start"
                            sideOffset={10}
                            className="z-[1200] w-52 rounded-xl border border-[#333] bg-[#0a0a0a] p-1.5 text-[#EEEEEE] shadow-2xl"
                          >
                            <div className="px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FFD700]">
                              {entry.label}
                            </div>
                            {entry.children.map((child) => {
                              const ChildIcon = child.icon;
                              const active = isHrefActive(pathname, searchParams, child.href);
                              return (
                                <DropdownMenuItem key={child.href} asChild>
                                  <Link
                                    href={child.href}
                                    onClick={() => handleLinkClick(child.href)}
                                    className={cn(
                                      "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors",
                                      active
                                        ? "bg-[#FFD700] font-bold text-black"
                                        : "text-[#EEEEEE] hover:bg-[#1A1A1A] hover:text-[#FFD700]",
                                    )}
                                  >
                                    <ChildIcon className="size-3.5 shrink-0" />
                                    <span>{child.label}</span>
                                  </Link>
                                </DropdownMenuItem>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    );
                  }

                  return (
                    <li key={entry.label}>
                      <button
                        type="button"
                        onClick={() => toggle(entry.label)}
                        aria-expanded={isOpen}
                        className={cn(
                          "relative mb-1 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 min-h-[44px] text-left text-[13px] transition-colors cursor-pointer",
                          hasActiveChild
                            ? "bg-[#1A1A1A] font-bold text-[#FFD700] before:absolute before:-left-3.5 before:top-1/2 before:h-[70%] before:w-1 before:-translate-y-1/2 before:rounded-[10px] before:bg-[#FFD700]"
                            : "text-[#EEEEEE] hover:bg-[#1A1A1A] hover:text-[#FFD700]",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        {entry.label}
                        <ChevronRight
                          className={cn(
                            "ml-auto size-3.5 transition-transform duration-200 ease-in-out",
                            isOpen && "rotate-90",
                            hasActiveChild && "text-[#FFD700]",
                          )}
                        />
                      </button>

                      <div
                        className={cn(
                          "grid transition-all duration-200 ease-in-out overflow-hidden",
                          isOpen
                            ? "grid-rows-[1fr] opacity-100"
                            : "grid-rows-[0fr] opacity-0 pointer-events-none",
                        )}
                      >
                        <div className="overflow-hidden">
                          <ul className="list-none pb-2.5 pl-5 pt-1.5 space-y-0.5">
                            {entry.children.map((child) => renderChild(child))}
                          </ul>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mt-4 border-t border-[#222] pt-3">
          <form action={signOutAction}>
            <button
              type="submit"
              title="Sign Out"
              aria-label="Sign Out"
              className={cn(
                "flex min-h-[44px] w-full items-center rounded-lg text-[13px] font-semibold text-red-400 transition-colors hover:bg-red-500/15 hover:text-red-300 cursor-pointer",
                isMinimized ? "justify-center px-0" : "gap-3 px-3 py-2.5",
              )}
            >
              <LogOut className="size-4 shrink-0" />
              {!isMinimized && <span>Sign Out</span>}
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
