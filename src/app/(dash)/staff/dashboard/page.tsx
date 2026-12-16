import { Suspense } from "react";
import { CalendarDays, ClipboardCheck, ClipboardList, Clock, KeyRound, TriangleAlert, Truck } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { DashboardQuickAvailabilitySearch } from "@/components/booking/dashboard-quick-availability-search";
import type {
  ManualCarOption,
  ManualCustomerOption,
} from "@/components/admin/manual-booking-dialog";
import { Flash } from "@/components/common/flash";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { Money } from "@/components/common/money";
import { getSupabase, requireRole } from "@/lib/auth";
import { bookingCounters, bookingsNeedingAttention, recentBookings, actionCheckList } from "@/lib/data/bookings";
import { listBranches } from "@/lib/data/cars";
import { OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { branchFilter, fetchRows } from "@/lib/data/scope";
import { NeedsAttentionPanel } from "@/components/dashboard/needs-attention-panel";
import { ActionCheckCard } from "@/components/dashboard/action-check-card";
import { addDays, formatDate, manilaLongToday, manilaToday } from "@/lib/datetime";
import { readFlash } from "@/lib/flash";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AppSession } from "@/lib/types";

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
      : (branches.find((b) => b.id === scopedBranch)?.name ?? null);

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

/**
 * Staff dashboard — port of `car-rental/pages/staff/dashboard.php`.
 *
 * The welcome banner, the four KPI tiles, today's pickup/return list and the
 * last five bookings are kept in the same order as the legacy page.
 */
export const instant = false;

export default async function StaffDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const session = await requireRole("staff");
  const params = await searchParams;
  const flash = readFlash(params);

  const [counters, actionItems, recent, attentionItems] = await Promise.all([
    bookingCounters(session),
    actionCheckList(session, "all", 50),
    recentBookings(session, 5),
    bookingsNeedingAttention(session, 20),
  ]);

  const day = manilaToday();

  return (
    <>
      <PageHeader
        title="Staff Dashboard"
        subtitle="Operations"
        description={`Branch overview for ${manilaLongToday()}.`}
      />

      <Flash {...flash} />

      {/* Welcome banner */}
      <section className="mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 p-6 text-white shadow-lg md:p-8">
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <h2 className="text-xl font-bold md:text-2xl">
              Good day, <span className="text-[#ffcc00]">{session.name || "Staff"}</span>! 👋
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-white/75 md:text-base">
              You have <strong className="text-white">{counters.pickupsToday}</strong>{" "}
              pickup{counters.pickupsToday === 1 ? "" : "s"} and{" "}
              <strong className="text-white">{counters.returnsToday}</strong>{" "}
              return{counters.returnsToday === 1 ? "" : "s"} scheduled for today —{" "}
              {manilaLongToday()}.
            </p>
            <Link
              href="/staff/bookings"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-6 py-2.5 text-sm font-bold text-black transition hover:-translate-y-0.5 hover:bg-[#ffd633] hover:shadow-[0_4px_15px_rgba(255,204,0,0.4)]"
            >
              <ClipboardCheck className="size-4" />
              View All Bookings
            </Link>
          </div>
          <ClipboardCheck className="hidden size-32 shrink-0 text-white/15 md:block" />
        </div>
      </section>

      {/* Quick Availability Inquiry Search */}
      <Suspense
        fallback={
          <div className="mb-4 h-44 w-full animate-pulse rounded-3xl border border-border bg-card/60" />
        }
      >
        <QuickAvailabilitySection session={session} day={day} />
      </Suspense>

      {/* Needs Attention Alert Panel for Overdue Releases / Returns */}
      <NeedsAttentionPanel initialItems={attentionItems} />

      {/* Stat cards */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Today's Pickups" value={counters.pickupsToday} hint="Cars going out" icon={Truck} />
        <StatCard label="Today's Returns" value={counters.returnsToday} hint="Cars coming in" icon={CalendarDays} />
        <StatCard label="Pending" value={counters.pending} hint="Awaiting action" icon={TriangleAlert} />
        <StatCard label="Active Rentals" value={counters.activeRentals} hint="On the road" icon={KeyRound} />
      </div>

      {/* Recent bookings */}
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
          <ClipboardList className="size-4 text-[#b38a00]" />
          Recent Bookings
        </h2>
        <Link href="/staff/bookings" className="text-xs font-semibold text-[#b38a00] hover:underline">
          View All →
        </Link>
      </div>

      <SectionCard bodyClassName="p-0">
        {recent.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No bookings yet." className="py-12" />
        ) : (
          <table className="w-full min-w-[580px] text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 text-left font-bold">Vehicle</th>
                <th className="px-4 py-3 text-left font-bold">Customer</th>
                <th className="px-4 py-3 text-left font-bold">Dates</th>
                <th className="px-4 py-3 text-center font-bold">Status</th>
                <th className="px-4 py-3 text-right font-bold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((booking) => (
                <tr key={booking.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">
                      {[booking.cars?.brand, booking.cars?.model].filter(Boolean).join(" ") || "Vehicle"}
                    </p>
                    <code className="text-xs text-muted-foreground">{booking.cars?.plate_number ?? "—"}</code>
                  </td>
                  <td className="px-4 py-3">
                    {booking.users?.name ?? booking.guest_name ?? "Guest"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatDate(booking.start_date)} → {formatDate(booking.end_date)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusBadge status={booking.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-bold">
                    <Money value={booking.total_price} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>
    </>
  );
}
