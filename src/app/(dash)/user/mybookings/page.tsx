import {
  CalendarCheck,
  Car,
  CheckCircle2,
  KeyRound,
  PhoneCall,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import {
  FilterBar,
  FilterField,
  FilterSubmitButton,
  FilterResetButton,
  filterControlClass,
} from "@/components/common/filter-bar";
import { Flash } from "@/components/common/flash";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { CustomerBookingsTable } from "@/components/customer/customer-bookings-table";
import { TripLifecycleTracker } from "@/components/customer/trip-lifecycle-tracker";
import { requireRole } from "@/lib/auth";
import { customerBookings } from "@/lib/data/bookings";
import { formatDate, formatTime } from "@/lib/datetime";
import { readFlash, searchParam } from "@/lib/flash";

export const instant = false;

export default async function UserMyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole("user");
  const params = await searchParams;
  const flash = readFlash(params);

  const search = searchParam(params, "search")?.toLowerCase() || "";
  const statusFilter = searchParam(params, "status") || "All";

  const allBookings = await customerBookings(session, session.userId);

  const totalBookings = allBookings.length;
  const activeRentals = allBookings.filter(
    (b) => b.status === "Confirmed" || b.status === "Released",
  ).length;
  const totalSpent = allBookings
    .filter((b) => b.status === "Completed")
    .reduce((sum, b) => sum + Number(b.total_price ?? 0), 0);

  const filtered = allBookings.filter((b) => {
    if (statusFilter !== "All") {
      if (statusFilter === "Approved") {
        if (b.status !== "Confirmed" && b.status !== "Released") return false;
      } else if (b.status !== statusFilter) {
        return false;
      }
    }

    if (search) {
      const matchBrand = b.cars?.brand?.toLowerCase().includes(search);
      const matchModel = b.cars?.model?.toLowerCase().includes(search);
      const matchPlate = b.cars?.plate_number?.toLowerCase().includes(search);
      const matchId = String(b.id).includes(search);
      if (!matchBrand && !matchModel && !matchPlate && !matchId) return false;
    }

    return true;
  });

  return (
    <div className="space-y-4 pb-28 md:pb-6 overflow-x-hidden">
      <PageHeader
        title="My Bookings"
        subtitle="Trips & Reservations"
        description="View your past and current rental history, track approvals, and leave reviews."
        actions={
          <Link
            href="/user/cars"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-4 py-2 text-sm font-bold text-black transition hover:bg-[#ffd633]"
          >
            <Car className="size-4" />
            Book Another Car
          </Link>
        }
      />

      {flash.success?.includes("BOOKING SUBMITTED SUCCESSFULLY!") ? (
        <div
          role="status"
          className="mb-4 rounded-2xl border-2 border-emerald-500/50 bg-card p-5 sm:p-6 shadow-md space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start gap-3.5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="size-6" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-emerald-700 dark:text-emerald-300">
                  BOOKING SUBMITTED SUCCESSFULLY!
                </h2>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Pending Verification
                </span>
              </div>
              <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
                Your booking and submitted requirements are currently under review. Please wait for
                our staff to verify your documents and payment and confirm your booking.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#ffcc00]/60 bg-[#ffcc00]/10 p-3.5 text-xs">
            <div className="flex items-start sm:items-center gap-2.5">
              <PhoneCall className="size-4 text-[#b38a00] dark:text-[#ffcc00] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="font-bold text-foreground">
                  For faster confirmation, please contact us:
                </p>
                <p className="text-sm font-black text-[#b38a00] dark:text-[#ffcc00]">
                  <a href="tel:09915907335" className="hover:underline">
                    0991 590 7335
                  </a>
                  {" / "}
                  <a href="tel:09175540394" className="hover:underline">
                    0917 554 0394
                  </a>
                </p>
              </div>
            </div>
            <Link
              href="/user/mybookings"
              className="inline-flex items-center justify-center rounded-xl bg-[#ffcc00] px-4 py-2 text-xs font-black text-black hover:bg-[#ffd633] transition shrink-0"
            >
              View My Trips
            </Link>
          </div>
        </div>
      ) : null}

      <Flash
        success={
          flash.success?.includes("BOOKING SUBMITTED SUCCESSFULLY!") ? undefined : flash.success
        }
        error={flash.error}
        warning={flash.warning}
      />

      {/* KPI Tiles */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Bookings"
          value={totalBookings}
          hint="All time"
          icon={CalendarCheck}
        />
        <StatCard
          label="Active Rentals"
          value={activeRentals}
          hint="Ongoing or Confirmed"
          icon={KeyRound}
          tone="primary"
        />
        <StatCard
          label="Total Spent"
          value={<Money value={totalSpent} />}
          hint="Completed bookings"
          icon={TrendingUp}
        />
      </div>

      {/* Active Trip Tracker Card (if any active booking exists) */}
      {(() => {
        const activeTrip = allBookings.find(
          (b) => b.status === "Pending" || b.status === "Confirmed" || b.status === "Released",
        );
        if (!activeTrip) return null;

        const carName =
          [activeTrip.cars?.brand, activeTrip.cars?.model].filter(Boolean).join(" ") ||
          "Vehicle";

        const tripWithFees = activeTrip as typeof activeTrip & {
          carwash_fee?: number | null;
          fuel_charge?: number | null;
          driver_fee?: number | null;
          damage_fee?: number | null;
        };
        const activeFeeItems = [
          { label: "Carwash Fee", amount: Number(tripWithFees.carwash_fee ?? 0) },
          { label: "Delivery Fee", amount: Number(tripWithFees.delivery_fee ?? 0) },
          { label: "Pick Up Fee", amount: Number(tripWithFees.pickup_fee ?? 0) },
          { label: "Fuel Charge", amount: Number(tripWithFees.fuel_charge ?? 0) },
          { label: "Driver Fee", amount: Number(tripWithFees.driver_fee ?? 0) },
          { label: "Damage Fee", amount: Number(tripWithFees.damage_fee ?? 0) },
        ].filter((item) => item.amount > 0);
        const activeFeesTotal = activeFeeItems.reduce((sum, item) => sum + item.amount, 0);
        const activeRemaining = Number(activeTrip.total_price ?? 0);
        const activeDownPayment = Number(activeTrip.down_payment ?? 0);
        const activeBaseRental = Math.max(
          0,
          activeRemaining -
            activeFeesTotal -
            Number(activeTrip.extension_price ?? 0) +
            Number(activeTrip.discount_price ?? 0),
        );

        return (
          <div className="mb-5 rounded-2xl border border-[#ffcc00]/40 bg-card p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-[#ffcc00]">
                    <Sparkles className="size-3.5" />
                    Current Booking Progress
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.2 font-mono text-xs font-bold text-foreground">
                    #BK-{activeTrip.id}
                  </span>
                </div>
                <h2 className="mt-1 text-base font-extrabold text-foreground">
                  {carName} ({activeTrip.cars?.type || "Sedan"})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  status={
                    activeTrip.status === "Pending" ? "Pending Verification" : activeTrip.status
                  }
                  className={
                    activeTrip.status === "Pending"
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-950 dark:text-amber-300 dark:bg-amber-500/25 font-black"
                      : undefined
                  }
                />
              </div>
            </div>

            {/* Stepper */}
            <div className="pt-3">
              <TripLifecycleTracker status={activeTrip.status} />
            </div>

            {/* Payment & Additional Fees Summary */}
            <div className="mt-4 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs space-y-1.5">
              {activeFeeItems.length > 0 ? (
                <>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Base Rental</span>
                    <Money value={activeBaseRental} className="font-semibold text-foreground" />
                  </div>
                  {activeFeeItems.map((fee) => (
                    <div key={fee.label} className="flex items-center justify-between text-amber-800 dark:text-[#ffd700]">
                      <span>{fee.label}</span>
                      <span className="font-semibold">+ <Money value={fee.amount} /></span>
                    </div>
                  ))}
                  <div className="border-t border-dashed border-border my-1" />
                </>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-foreground">
                <span>{activeDownPayment > 0 ? "Remaining Balance" : "Total Rental"}</span>
                <Money value={activeRemaining} className="text-sm font-black text-[#b38a00] dark:text-[#ffd700]" />
              </div>
              {activeDownPayment > 0 ? (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Paid / Down Payment</span>
                  <Money value={activeDownPayment} />
                </div>
              ) : null}
            </div>
          </div>
        );
      })()}

      {/* Search & Filter */}
      <FilterBar
        actions={
          <>
            <FilterSubmitButton />
            <FilterResetButton href="/user/mybookings" />
          </>
        }
      >
        <FilterField label="Search Vehicle or ID" htmlFor="mybookings-search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="mybookings-search"
              type="text"
              name="search"
              defaultValue={searchParam(params, "search")}
              placeholder="e.g. Toyota, BK-12..."
              className={`${filterControlClass} pl-9`}
            />
          </div>
        </FilterField>

        <FilterField label="Status" htmlFor="mybookings-status">
          <select
            id="mybookings-status"
            name="status"
            defaultValue={statusFilter}
            className={filterControlClass}
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending Verification</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Released">Released (Ongoing)</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </FilterField>
      </FilterBar>

      {/* Bookings List */}
      <SectionCard>
        <CustomerBookingsTable bookings={filtered} />
      </SectionCard>
    </div>
  );
}
