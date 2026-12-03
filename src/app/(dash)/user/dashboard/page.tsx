import {
  AlertTriangle,
  CalendarCheck,
  CarFront,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  FileCheck,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { Flash } from "@/components/common/flash";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { StatusBadge } from "@/components/common/status-badge";
import { signOutAction } from "@/lib/actions/auth";
import { getSupabase, requireRole } from "@/lib/auth";
import { customerBookings } from "@/lib/data/bookings";
import { formatDate, formatTime, manilaLongToday } from "@/lib/datetime";
import { readFlash } from "@/lib/flash";

/**
 * User account dashboard — Screen 6 (`My Account`) + KPIs & recent bookings.
 */
export const instant = false;

export default async function UserDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const session = await requireRole("user");
  const params = await searchParams;
  const flash = readFlash(params);

  const supabase = await getSupabase();

  const [bookings, { data: userRow }, { data: rejectedRevs }] = await Promise.all([
    customerBookings(session, session.userId),
    supabase
      .from("users")
      .select(
        "name, email, phone, account_status, id_verified, account_verification_remarks, primary_id_url, secondary_id_url, proof_of_billing_url",
      )
      .eq("id", session.userId)
      .maybeSingle(),
    supabase
      .from("user_document_revisions")
      .select("id")
      .eq("user_id", session.userId)
      .eq("is_current", true)
      .eq("status", "REJECTED"),
  ]);

  const profile = userRow as {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    account_status?: string | null;
    id_verified?: boolean | null;
    account_verification_remarks?: string | null;
    primary_id_url?: string | null;
    secondary_id_url?: string | null;
    proof_of_billing_url?: string | null;
  } | null;

  const isApproved =
    profile?.account_status === "APPROVED" || Boolean(profile?.id_verified);
  const isRejected = profile?.account_status === "REJECTED";
  const rejectedCount = (rejectedRevs ?? []).length;

  const displayName = profile?.name || session.name || "Member";
  const displayEmail = profile?.email || session.email;
  const displayPhone = profile?.phone || "No mobile number set";

  const totalBookings = bookings.length;
  const activeRentals = bookings.filter(
    (b) => b.status === "Confirmed" || b.status === "Released",
  ).length;
  const totalSpent = bookings
    .filter((b) => b.status === "Completed")
    .reduce((sum, b) => sum + Number(b.total_price ?? 0), 0);

  const recent = bookings.slice(0, 5);

  return (
    <div className="space-y-5 pb-28 md:pb-6 overflow-x-hidden">
      <PageHeader
        title="My Account"
        subtitle="Customer Area"
        description={`Welcome to your InstaCar member portal • ${manilaLongToday()}`}
        actions={
          <Link
            href="/user/cars"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-5 py-2.5 text-sm font-bold text-black transition hover:bg-[#ffd633] hover:shadow-[0_4px_15px_rgba(255,204,0,0.3)]"
          >
            <Compass className="size-4" />
            Book Now
          </Link>
        }
      />

      <Flash {...flash} />

      {/* Screen 6: Profile Header Card + Verification Banner */}
      <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 sm:p-7 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#ffcc00] text-black font-black shadow-sm">
                <UserRound className="size-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black truncate">{displayName}</h2>
                  {isApproved ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      <ShieldCheck className="size-3" />
                      Verified / Approved
                    </span>
                  ) : isRejected ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-300">
                      <AlertTriangle className="size-3" />
                      Action Required
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#ffcc00]/40 bg-[#ffcc00]/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#ffcc00]">
                      <Clock className="size-3" />
                      Pending Verification
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/75">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Mail className="size-3.5 shrink-0 text-[#ffcc00]" />
                    {displayEmail}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="size-3.5 shrink-0 text-[#ffcc00]" />
                    {displayPhone}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/user/cars"
                className="inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-4 py-2 text-xs sm:text-sm font-black text-black transition hover:bg-[#ffd633]"
              >
                <Compass className="size-4" />
                Book Now
              </Link>
            </div>
          </div>
        </div>

        {/* Verification Status Banner */}
        {!isApproved && (
          <div
            className={
              isRejected || rejectedCount > 0
                ? "border-t border-rose-500/30 bg-rose-500/10 px-5 py-4 sm:px-7"
                : "border-t border-amber-500/30 bg-amber-500/10 px-5 py-4 sm:px-7"
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs sm:text-sm font-black text-foreground flex items-center gap-1.5">
                  {isRejected || rejectedCount > 0 ? (
                    <>
                      <AlertTriangle className="size-4 text-rose-500 shrink-0" />
                      <span>Action Required — Document Replacement Needed</span>
                    </>
                  ) : (
                    <>
                      <Clock className="size-4 text-amber-600 dark:text-[#ffcc00] shrink-0" />
                      <span>Pending Verification</span>
                    </>
                  )}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {isRejected || rejectedCount > 0
                    ? profile?.account_verification_remarks ||
                      "One or more of your verification documents was flagged for replacement. Please review and re-upload under My Documents."
                    : "Your account is currently under review. You can still update or replace your submitted documents."}
                </p>
                <p className="text-[11px] font-bold text-amber-800 dark:text-[#ffcc00]">
                  Follow-up / Support: 0991 590 7335 / 0917 554 0394
                </p>
              </div>
              <Link
                href="/user/profile?tab=documents"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffcc00] px-4 py-2 text-xs font-black text-black hover:bg-[#ffd633] transition shrink-0"
              >
                <FileCheck className="size-3.5" />
                {isRejected || rejectedCount > 0 ? "Fix Documents" : "Manage Documents"}
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Screen 6: Quick Account Menu */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/user/profile?tab=documents"
          className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-[#ffcc00]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#ffcc00]/15 text-[#b38a00] dark:text-[#ffcc00]">
              <FileCheck className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-black text-foreground truncate">My Documents</p>
                {rejectedCount > 0 ? (
                  <span className="inline-flex items-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                    {rejectedCount}
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-muted-foreground truncate">
                View, replace or re-upload requirements
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground shrink-0" />
        </Link>

        <Link
          href="/user/mybookings"
          className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-[#ffcc00]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <CalendarCheck className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black text-foreground truncate">My Bookings</p>
              <p className="text-[11px] text-muted-foreground truncate">
                View trips &amp; reservation status
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground shrink-0" />
        </Link>

        <Link
          href="/user/profile?tab=personal"
          className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs transition hover:border-[#ffcc00]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
              <Settings className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-black text-foreground truncate">Account Settings</p>
              <p className="text-[11px] text-muted-foreground truncate">
                Profile info, email &amp; password
              </p>
            </div>
          </div>
          <ChevronRight className="size-4 text-muted-foreground group-hover:text-foreground shrink-0" />
        </Link>

        <form action={signOutAction} className="contents">
          <button
            type="submit"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-xs transition hover:border-rose-500/50 hover:bg-rose-500/5 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <LogOut className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-black text-rose-600 dark:text-rose-400 truncate">
                  Logout
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Sign out of your account
                </p>
              </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground group-hover:text-rose-500 shrink-0" />
          </button>
        </form>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Bookings"
          value={totalBookings}
          hint="All time"
          icon={CalendarCheck}
        />
        <StatCard
          label="Active Rentals"
          value={activeRentals}
          hint="Currently active"
          icon={KeyRound}
          tone="primary"
        />
        <StatCard
          label="Total Spent"
          value={<Money value={totalSpent} />}
          hint="Completed rentals"
          icon={TrendingUp}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Recent bookings */}
        <div className="lg:col-span-8">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-base font-bold text-foreground">Recent Bookings</h2>
            <Link
              href="/user/mybookings"
              className="text-xs font-semibold text-[#b38a00] hover:underline"
            >
              View All ({totalBookings}) →
            </Link>
          </div>

          <SectionCard bodyClassName="p-0">
            {recent.length === 0 ? (
              <div className="py-10 text-center">
                <CarFront className="mx-auto size-10 text-muted-foreground/40" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  No bookings found
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  You haven&apos;t booked any cars yet.
                </p>
                <Link
                  href="/user/cars"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#ffcc00] px-4 py-1.5 text-xs font-bold text-black"
                >
                  Book Now
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[580px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="px-3 py-3 text-left font-bold">Booking</th>
                      <th className="px-3 py-3 text-left font-bold">Vehicle</th>
                      <th className="px-3 py-3 text-left font-bold">Rental Dates</th>
                      <th className="px-3 py-3 text-left font-bold">Total</th>
                      <th className="px-3 py-3 text-center font-bold">Status</th>
                      <th className="px-3 py-3 text-right font-bold">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((booking) => (
                      <tr
                        key={booking.id}
                        className="border-b border-border last:border-0 hover:bg-muted/30"
                      >
                        <td className="px-3 py-3 font-semibold text-foreground">
                          #BK-{booking.id}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-foreground">
                            {[booking.cars?.brand, booking.cars?.model]
                              .filter(Boolean)
                              .join(" ") || "Vehicle"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {booking.cars?.plate_number ?? "—"}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-xs text-foreground">
                            {formatDate(booking.start_date)} - {formatDate(booking.end_date)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatTime(booking.pickup_time)}
                          </p>
                        </td>
                        <td className="px-3 py-3 font-bold text-foreground">
                          <Money value={booking.total_price} />
                        </td>
                        <td className="px-3 py-3 text-center">
                          {booking.status === "Pending" ? (
                            <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/20 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-950 dark:text-amber-300">
                              Pending Verification
                            </span>
                          ) : (
                            <StatusBadge status={booking.status} />
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <Link
                            href="/user/mybookings"
                            className="inline-flex items-center rounded-lg border border-border px-3 py-1 text-xs font-semibold text-foreground transition hover:border-[#ffcc00] hover:text-[#b38a00]"
                          >
                            View Trip
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        {/* Info & quick guide */}
        <div className="lg:col-span-4">
          <h2 className="mb-2 px-1 text-base font-bold text-foreground">Rental Guide</h2>

          <SectionCard bodyClassName="space-y-4 p-5">
            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                <Compass className="size-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">1. Choose a Vehicle</p>
                <p className="text-xs text-muted-foreground">
                  Browse our fleet and select your vehicle type, pickup, and return schedule.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                <CreditCard className="size-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">2. Account &amp; Payment</p>
                <p className="text-xs text-muted-foreground">
                  Keep your 2 Valid IDs &amp; Proof of Billing verified on file, then upload Proof of Downpayment when booking.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <ShieldCheck className="size-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-foreground">3. Fast Follow-Up</p>
                <p className="text-xs text-muted-foreground">
                  For faster verification or delivery arrangements, call 0991 590 7335 / 0917 554 0394.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
