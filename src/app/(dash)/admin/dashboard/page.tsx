import { Suspense } from "react";
import {
  CalendarCheck,
  CarFront,
  CircleAlert,
  Globe,
  KeyRound,
  Mail,
  ShieldLock,
  Store,
  TrendingUp,
  Users,
  UserRound,
  Wallet,
  Wrench,
} from "lucide-react";
import Link from "next/link";

import { connection } from "next/server";
import { DashboardQuickAvailabilitySearch } from "@/components/booking/dashboard-quick-availability-search";
import type {
  ManualCarOption,
  ManualCustomerOption,
} from "@/components/admin/manual-booking-dialog";
import { Flash } from "@/components/common/flash";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatGridSkeleton, TableSkeleton } from "@/components/ui/admin-page-skeleton";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { getSupabase, requireRole } from "@/lib/auth";
import { listBranches } from "@/lib/data/cars";
import { OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { branchFilter, fetchRows } from "@/lib/data/scope";
import { bookingsNeedingAttention, recentBookings, actionCheckList } from "@/lib/data/bookings";
import { NeedsAttentionPanel } from "@/components/dashboard/needs-attention-panel";
import { ActionCheckCard } from "@/components/dashboard/action-check-card";
import { adminDashboardStats, type AdminDashboardStats } from "@/lib/data/misc";
import { addDays, formatDate, formatTime, manilaLongToday, manilaToday } from "@/lib/datetime";
import { readFlash } from "@/lib/flash";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AppSession } from "@/lib/types";

/** Legacy `formatNumberShort()` — 1.2M / 18.4k / 950. */
function shortNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${Math.round((value / 1_000_000_000) * 10) / 10}B`;
  if (abs >= 1_000_000) return `${Math.round((value / 1_000_000) * 10) / 10}M`;
  if (abs >= 1_000) return `${Math.round((value / 1_000) * 10) / 10}k`;
  return value.toLocaleString("en-PH");
}

async function BranchBadge({ session }: { session: AppSession }) {
  const branches = await listBranches();
  const branchName =
    session.viewBranch === "all"
      ? null
      : branches.find((branch) => branch.id === session.viewBranch)?.name ?? "Branch";

  return (
    <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#ffcc00]/35 bg-[#ffcc00]/15 px-3 py-1 text-xs font-bold text-[#ffcc00]">
      {branchName === null ? <Globe className="size-3.5" /> : <Store className="size-3.5" />}
      {branchName === null ? "Viewing All Branches" : `Viewing: ${branchName}`}
    </span>
  );
}

async function UnreadMessagesBadge({
  statsPromise,
}: {
  statsPromise: Promise<AdminDashboardStats>;
}) {
  const stats = await statsPromise;
  if (stats.unreadMessages <= 0) return null;

  return (
    <span className="ml-1 inline-flex size-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-extrabold text-white">
      {stats.unreadMessages}
    </span>
  );
}

async function QuickAvailabilitySection({
  session,
  day,
}: {
  session: AppSession;
  day: string;
}) {
  const supabase = await getSupabase();
  const scopedBranch = branchFilter(session);

  let carQuery = supabase
    .from("cars")
    .select(
      "id, brand, model, plate_number, type, price_10_hours, price_12_hours, price_24_hours, ext_price_1_6, ext_price_7_10, ext_price_11_12, ext_price_13_24",
    )
    .neq("status", "Maintenance")
    .order("brand", { ascending: true });

  if (scopedBranch !== null) {
    carQuery = carQuery.eq("branch_id", scopedBranch);
  }

  const [customers, carRows, branches] = await Promise.all([
    fetchRows<{ id: number; name: string | null; email?: string | null }>(
      supabase
        .from("users")
        .select("id, name, email")
        .eq("role", "user")
        .order("name", { ascending: true }),
    ),
    fetchRows<Omit<ManualCarOption, "busySlots">>(carQuery),
    listBranches(),
  ]);

  const carIds = carRows.map((car) => car.id);
  const availabilityDb = getAdminClient() ?? supabase;

  const [busyRows, schedRows] = await Promise.all([
    carIds.length
      ? fetchRows<{
          car_id: number | null;
          start_date: string | null;
          end_date: string | null;
          pickup_time: string | null;
          return_time: string | null;
        }>(
          availabilityDb
            .from("bookings")
            .select("car_id, start_date, end_date, pickup_time, return_time")
            .in("car_id", carIds)
            .in("status", OPEN_BOOKING_STATUSES),
        )
      : [],
    carIds.length
      ? fetchRows<{
          car_id: number;
          start_date: string;
          end_date: string;
          start_time?: string | null;
          end_time?: string | null;
        }>(
          availabilityDb
            .from("car_schedules")
            .select("car_id, start_date, end_date, start_time, end_time")
            .in("car_id", carIds),
        )
      : [],
  ]);

  const busyByCar = new Map<number, { start: string; end: string }[]>();
  for (const busy of busyRows) {
    if (busy.car_id == null || !busy.start_date || !busy.end_date) continue;
    const list = busyByCar.get(busy.car_id) ?? [];
    list.push({
      start: `${busy.start_date}T${busy.pickup_time ?? "00:00:00"}`,
      end: `${busy.end_date}T${busy.return_time ?? "23:59:59"}`,
    });
    busyByCar.set(busy.car_id, list);
  }
  for (const sched of schedRows) {
    if (sched.car_id == null || !sched.start_date || !sched.end_date) continue;
    const list = busyByCar.get(sched.car_id) ?? [];
    list.push({
      start: `${sched.start_date}T${sched.start_time ?? "00:00:00"}`,
      end: `${sched.end_date}T${sched.end_time ?? "23:59:59"}`,
    });
    busyByCar.set(sched.car_id, list);
  }

  const manualCars: ManualCarOption[] = carRows.map((car) => ({
    ...car,
    busySlots: busyByCar.get(car.id) ?? [],
  }));

  const customerOptions: ManualCustomerOption[] = customers.map((c) => ({
    id: c.id,
    name: c.name ?? "Unnamed customer",
    email: c.email ?? null,
  }));

  const branchLabel =
    scopedBranch === null
      ? "All Branches"
      : (branches.find((b) => b.id === scopedBranch)?.name ?? "Branch");

  return (
    <DashboardQuickAvailabilitySearch
      branchId={scopedBranch}
      branchLabel={branchLabel}
      customers={customerOptions}
      cars={manualCars}
      defaultStartDate={day}
      defaultEndDate={addDays(day, 1)}
    />
  );
}

async function NeedsAttentionSection({ session }: { session: AppSession }) {
  const attentionItems = await bookingsNeedingAttention(session, 20);
  return <NeedsAttentionPanel initialItems={attentionItems} />;
}

async function KpiGridSection({
  statsPromise,
}: {
  statsPromise: Promise<AdminDashboardStats>;
}) {
  const stats = await statsPromise;

  return (
    <div className="mb-4 sm:mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4 w-full">
      <StatCard
        label="Total Fleet"
        value={stats.totalCars}
        hint={`${stats.availableCars} Available`}
        icon={CarFront}
        tone="info"
      />
      <StatCard
        label="Monthly Net"
        value={<Money value={stats.monthlyNet} showSign={false} />}
        hint="This month"
        icon={TrendingUp}
        tone="primary"
      />
      <StatCard
        label="Active Trips"
        value={stats.activeBookings}
        hint="Currently Rented"
        icon={KeyRound}
        tone="success"
      />
      <StatCard
        label="Total Revenue"
        value={`₱${shortNumber(stats.totalNet)}`}
        hint="All time"
        icon={Wallet}
        tone="purple"
      />
      <StatCard
        label="Total Bookings"
        value={stats.totalBookings}
        hint={`${stats.completedThisMonth} Completed`}
        icon={CalendarCheck}
        tone="info"
      />
      <StatCard
        label="Customers"
        value={stats.totalCustomers}
        hint="Registered users"
        icon={Users}
        tone="success"
      />
      <StatCard
        label="Pending Tasks"
        value={stats.pendingBookings}
        hint="Awaiting check"
        icon={CircleAlert}
        tone="warning"
      />
      <StatCard
        label="Operators"
        value={stats.totalOperators}
        hint="Active partners"
        icon={UserRound}
        tone="purple"
      />
    </div>
  );
}

async function ActionCheckSection({ session }: { session: AppSession }) {
  const actionItems = await actionCheckList(session, "all", 50);
  return <ActionCheckCard items={actionItems} />;
}

async function RecentBookingsSection({ session }: { session: AppSession }) {
  const recent = await recentBookings(session, 5);

  return (
    <SectionCard bodyClassName="p-0">
      {recent.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">
          No recent bookings found.
        </p>
      ) : (
        <>
          {/* Mobile Cards View (< md) */}
          <div className="space-y-3 p-3 sm:p-4 md:hidden">
            {recent.map((booking) => {
              const customerName = booking.users?.name ?? booking.guest_name ?? "Guest";
              const initial = customerName.charAt(0).toUpperCase();
              const carTitle = [booking.cars?.brand, booking.cars?.model].filter(Boolean).join(" ") || "Vehicle";

              return (
                <div
                  key={booking.id}
                  className="rounded-2xl border border-border bg-card p-3.5 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-black text-foreground bg-muted/80 px-2 py-0.5 rounded-md border border-border/40 shrink-0">
                        #BK-{booking.id}
                      </span>
                      <StatusBadge status={booking.status} />
                    </div>
                    <Link
                      href={`/shared/booking_details?id=${booking.id}`}
                      className="text-xs font-bold text-amber-800 dark:text-[#ffcc00] hover:underline shrink-0"
                    >
                      Details →
                    </Link>
                  </div>

                  <div className="flex items-center gap-2.5 pt-0.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ffcc00]/15 text-xs font-black text-amber-800 dark:text-[#ffcc00]">
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-foreground text-sm truncate">{customerName}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {carTitle} {booking.cars?.plate_number ? `(${booking.cars.plate_number})` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border/40 text-muted-foreground">
                    <span>{formatDate(booking.start_date)} - {formatDate(booking.end_date)}</span>
                    <span className="font-black text-foreground text-sm">
                      <Money value={booking.total_price} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Spreadsheet Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-3 text-left font-bold">Customer</th>
                  <th className="px-3 py-3 text-left font-bold">Vehicle</th>
                  <th className="px-3 py-3 text-left font-bold">Dates</th>
                  <th className="px-3 py-3 text-left font-bold">Total</th>
                  <th className="px-3 py-3 text-center font-bold">Status</th>
                  <th className="px-3 py-3 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((booking) => {
                  const customerName = booking.users?.name ?? booking.guest_name ?? "Guest";
                  const initial = customerName.charAt(0).toUpperCase();
                  const carTitle = [booking.cars?.brand, booking.cars?.model].filter(Boolean).join(" ") || "Vehicle";

                  return (
                    <tr key={booking.id} className="border-b border-border last:border-0 hover:bg-muted/40 transition-colors">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#ffcc00]/15 text-xs font-bold text-[#b38a00] dark:text-[#ffd700]">
                            {initial}
                          </span>
                          <div>
                            <p className="font-bold text-foreground text-xs sm:text-sm">
                              {customerName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">#BK-{booking.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-xs sm:text-sm">
                          {carTitle}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{booking.cars?.plate_number ?? "—"}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-xs font-medium">
                          {formatDate(booking.start_date)} - {formatDate(booking.end_date)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{formatTime(booking.pickup_time)}</p>
                      </td>
                      <td className="px-3 py-3 font-bold text-xs sm:text-sm">
                        <Money value={booking.total_price} />
                      </td>
                      <td className="px-3 py-3 text-center">
                        <StatusBadge status={booking.status} />
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={`/shared/booking_details?id=${booking.id}`}
                          className="inline-flex items-center rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-foreground transition hover:border-[#ffcc00] hover:text-[#b38a00]"
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </SectionCard>
  );
}

async function RecentVehiclesSection({ session }: { session: AppSession }) {
  const supabase = await getSupabase();
  const branch = branchFilter(session);

  let query = supabase
    .from("cars")
    .select("id, brand, model, plate_number, status")
    .order("id", { ascending: false })
    .limit(5);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  const recentCars = await fetchRows<{
    id: number;
    brand: string | null;
    model: string | null;
    plate_number: string | null;
    status: string;
  }>(query);

  return (
    <SectionCard bodyClassName="p-0">
      {recentCars.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">No vehicles found.</p>
      ) : (
        <>
          {/* Mobile Cards View (< md) */}
          <div className="space-y-2.5 p-3 sm:p-4 md:hidden">
            {recentCars.map((car) => (
              <div
                key={car.id}
                className="rounded-xl border border-border bg-card p-3 flex items-center justify-between gap-2 shadow-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-foreground text-xs sm:text-sm truncate">
                    {[car.brand, car.model].filter(Boolean).join(" ") || "Vehicle"}
                  </p>
                  <code className="text-[11px] text-muted-foreground font-mono">
                    {car.plate_number ?? "—"}
                  </code>
                </div>
                <StatusBadge status={car.status} />
              </div>
            ))}
          </div>

          {/* Desktop Spreadsheet Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-3 text-left font-bold">Vehicle</th>
                  <th className="px-3 py-3 text-left font-bold">Plate</th>
                  <th className="px-3 py-3 text-center font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentCars.map((car) => (
                  <tr key={car.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-3 font-semibold text-xs sm:text-sm">
                      {[car.brand, car.model].filter(Boolean).join(" ") || "Vehicle"}
                    </td>
                    <td className="px-3 py-3">
                      <code className="text-xs text-muted-foreground">{car.plate_number ?? "—"}</code>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <StatusBadge status={car.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </SectionCard>
  );
}

async function SystemPrioritySection({
  statsPromise,
}: {
  statsPromise: Promise<AdminDashboardStats>;
}) {
  const stats = await statsPromise;

  return (
    <SectionCard bodyClassName="space-y-4 p-4 sm:p-5 h-auto">
      <div className="flex gap-3 items-center">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-400">
          <Wrench className="size-4" />
        </span>
        <div>
          <p className="text-xs sm:text-sm font-bold text-foreground">Pending Bookings</p>
          <p className="text-xs text-muted-foreground">
            {stats.pendingBookings} booking(s) awaiting confirmation.
          </p>
        </div>
      </div>

      <div className="flex gap-3 items-center border-t border-border/40 pt-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
          <Wallet className="size-4" />
        </span>
        <div>
          <p className="text-xs sm:text-sm font-bold text-foreground">Revenue Overview</p>
          <p className="text-xs text-muted-foreground">
            <Money value={stats.monthlyNet} /> earned this month.
          </p>
        </div>
      </div>

      <div className="flex gap-3 items-center border-t border-border/40 pt-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-400">
          <CarFront className="size-4" />
        </span>
        <div>
          <p className="text-xs sm:text-sm font-bold text-foreground">Fleet Status</p>
          <p className="text-xs text-muted-foreground">
            {stats.availableCars} cars available for rent.
          </p>
        </div>
      </div>
    </SectionCard>
  );
}

/**
 * Admin dashboard — port of `car-rental/pages/admin/dashboard.php`.
 *
 * The layout renders `DashboardShell`; this page only renders the content.
 */
export const instant = false;

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const session = await requireRole("admin");
  const params = await searchParams;
  const flash = readFlash(params);

  const statsPromise = adminDashboardStats(session);
  const day = manilaToday();

  return (
    <>
      <PageHeader title="Admin Dashboard" subtitle="Main View" />

      <Flash {...flash} />

      {/* Welcome banner */}
      <section className="mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 p-6 text-white shadow-lg md:p-8">
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <h2 className="text-xl font-bold md:text-2xl">
              Welcome back, <span className="text-[#ffcc00]">{session.name || "Admin"}</span>! 👋
            </h2>
            <p className="mt-2 text-sm text-white/75 md:text-base">
              Platform summary and system control center • {manilaLongToday()}
            </p>

            <Suspense
              fallback={
                <span className="mt-3 inline-flex h-6 w-40 animate-pulse rounded-full bg-white/10" />
              }
            >
              <BranchBadge session={session} />
            </Suspense>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link
                href="/admin/contact_messages"
                className="inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-5 py-2.5 text-sm font-bold text-black transition hover:-translate-y-0.5 hover:bg-[#ffd633] hover:shadow-[0_4px_15px_rgba(255,204,0,0.4)]"
              >
                <Mail className="size-4" />
                View Messages
                <Suspense fallback={null}>
                  <UnreadMessagesBadge statsPromise={statsPromise} />
                </Suspense>
              </Link>

              <Link
                href="/admin/analytics"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-white/20"
              >
                <TrendingUp className="size-4 text-[#ffcc00]" />
                Profit Analytics
              </Link>
            </div>
          </div>
          <ShieldLock className="hidden size-32 shrink-0 text-white/15 md:block" />
        </div>
      </section>

      {/* Quick Availability Inquiry Search */}
      <Suspense
        fallback={
          <div className="mb-4 sm:mb-6 h-44 w-full animate-pulse rounded-3xl border border-border bg-card/60" />
        }
      >
        <QuickAvailabilitySection session={session} day={day} />
      </Suspense>

      {/* Needs Attention Alert Panel for Overdue Releases / Returns */}
      <Suspense
        fallback={
          <div className="mb-6 h-20 w-full animate-pulse rounded-3xl border border-border bg-card/60" />
        }
      >
        <NeedsAttentionSection session={session} />
      </Suspense>

      {/* KPI grid */}
      <Suspense fallback={<StatGridSkeleton count={8} />}>
        <KpiGridSection statsPromise={statsPromise} />
      </Suspense>

      {/* Action Check: Urgent actions today & warnings tomorrow */}
      <Suspense
        fallback={
          <div className="mb-6 h-40 w-full animate-pulse rounded-3xl border border-border bg-card/60" />
        }
      >
        <ActionCheckSection session={session} />
      </Suspense>

      <div className="grid gap-4 lg:grid-cols-12 h-auto">
        {/* Recent bookings */}
        <div className="lg:col-span-7 h-auto">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-sm sm:text-base font-bold text-foreground">Recent Bookings</h2>
            <Link href="/admin/bookings_online" className="text-xs font-semibold text-[#b38a00] hover:underline">
              View All →
            </Link>
          </div>

          <Suspense fallback={<TableSkeleton rows={5} />}>
            <RecentBookingsSection session={session} />
          </Suspense>
        </div>

        {/* Recent vehicles + priorities */}
        <div className="lg:col-span-5 h-auto space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-bold text-foreground">Recent Vehicles</h2>
              <Link href="/shared/cars" className="text-xs font-semibold text-[#b38a00] hover:underline">
                View All →
              </Link>
            </div>

            <Suspense fallback={<TableSkeleton rows={4} />}>
              <RecentVehiclesSection session={session} />
            </Suspense>
          </div>

          <div>
            <h2 className="mb-2 px-1 text-sm sm:text-base font-bold text-foreground">System Priority</h2>

            <Suspense
              fallback={
                <div className="h-52 w-full animate-pulse rounded-2xl border border-border bg-card/60" />
              }
            >
              <SystemPrioritySection statsPromise={statsPromise} />
            </Suspense>
          </div>
        </div>
      </div>
    </>
  );
}
