"use client";

import {
  CalendarDays,
  Car,
  Clock,
  ExternalLink,
  MapPin,
  Star,
  Truck,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Money } from "@/components/common/money";
import { StatusBadge } from "@/components/common/status-badge";
import { TrackStageDialog } from "@/components/customer/track-stage-dialog";
import { CustomerReviewDialog } from "@/components/customer/customer-review-dialog";
import type { BookingRow } from "@/lib/data/bookings";
import { formatDate, formatTime } from "@/lib/datetime";

type CustomerBookingsTableProps = {
  bookings: BookingRow[];
};

export function CustomerBookingsTable({
  bookings,
}: CustomerBookingsTableProps) {
  const [selectedBooking, setSelectedBooking] = React.useState<BookingRow | null>(
    null,
  );
  const [modalOpen, setModalOpen] = React.useState(false);
  const [reviewBooking, setReviewBooking] = React.useState<BookingRow | null>(
    null,
  );

  const handleTrackStage = (b: BookingRow) => {
    setSelectedBooking(b);
    setModalOpen(true);
  };

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={Car}
        title="No Bookings Found"
        description="No bookings matched your filter criteria. Try adjusting your search."
        headingLevel="h2"
        action={
          <Link
            href="/user/cars"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ffcc00] px-4 py-2 text-sm font-bold text-black"
          >
            Browse Fleet
          </Link>
        }
      />
    );
  }

    return (
    <>
      {/* Mobile Card Layout (< md) */}
      <div className="space-y-3 md:hidden">
        {bookings.map((booking) => {
          const carName =
            [booking.cars?.brand, booking.cars?.model].filter(Boolean).join(" ") || "Vehicle";
          const isDelivery =
            booking.fulfillment_type?.toLowerCase() === "delivery" ||
            Boolean(booking.delivery_address);

          return (
            <div
              key={booking.id}
              className="rounded-2xl border-2 border-[#ffcc00] dark:border-[#ffcc00]/80 bg-card p-4 space-y-3 shadow-xs transition hover:border-[#ffcc00]"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-xs font-black text-foreground bg-muted/80 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700">
                    #BK-{booking.id}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 dark:border-neutral-700 bg-muted/60 px-2 py-0.5 text-[10px] font-bold text-foreground">
                    <Truck className="size-3 text-amber-600 dark:text-[#ffcc00]" />
                    {isDelivery ? "Delivery" : "Pickup"}
                  </span>
                </div>
                <StatusBadge
                  status={booking.status === "Pending" ? "Pending Verification" : booking.status}
                  className={
                    booking.status === "Pending"
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-950 dark:text-amber-300 dark:bg-amber-500/25 font-black"
                      : undefined
                  }
                />
              </div>

              <div>
                <p className="font-black text-base text-foreground leading-snug">{carName}</p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 font-medium mt-0.5">
                  {booking.cars?.type || "Standard Vehicle"}
                </p>
              </div>

              <div className="space-y-1.5 rounded-xl bg-neutral-100/60 dark:bg-neutral-900/60 p-3 text-xs border border-neutral-300 dark:border-neutral-700">
                <div className="flex items-center gap-2 text-foreground font-bold">
                  <CalendarDays className="size-3.5 text-[#ffcc00] shrink-0" />
                  <span>
                    {formatDate(booking.start_date)} – {formatDate(booking.end_date)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400 text-[11px] font-medium">
                  <Clock className="size-3 shrink-0" />
                  <span>
                    {formatTime(booking.pickup_time)} – {formatTime(booking.return_time)}
                  </span>
                </div>
                {booking.delivery_address ? (
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium truncate pt-1 border-t border-neutral-200 dark:border-neutral-800">
                    Location: {booking.delivery_address}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-700">
                <div>
                  <span className="text-xs text-muted-foreground font-bold mr-1.5">Total:</span>
                  <Money value={booking.total_price} className="font-black text-base text-foreground" />
                  {booking.down_payment ? (
                    <span className="text-[10px] text-emerald-500 font-bold ml-1.5">
                      (Paid: <Money value={booking.down_payment} />)
                    </span>
                  ) : null}
                </div>

                <div>
                  {booking.status === "Completed" ? (
                    <button
                      type="button"
                      onClick={() => setReviewBooking(booking)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#ffcc00]/60 bg-[#ffcc00]/15 px-3 py-1.5 text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] hover:bg-[#ffcc00] hover:text-black transition shadow-xs cursor-pointer"
                    >
                      <Star className="size-3.5 fill-current" />
                      <span>Review</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTrackStage(booking)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#ffcc00]/60 bg-[#ffcc00]/10 px-3 py-1.5 text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] hover:bg-[#ffcc00] hover:text-black transition shadow-xs cursor-pointer"
                    >
                      <Truck className="size-3.5" />
                      <span>Track Trip</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Spreadsheet View (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[650px] text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-3.5 py-3 text-left font-extrabold">Booking Info</th>
              <th className="px-3.5 py-3 text-left font-extrabold">Vehicle Details</th>
              <th className="px-3.5 py-3 text-left font-extrabold">Rental Window</th>
              <th className="px-3.5 py-3 text-left font-extrabold">Financial Details</th>
              <th className="px-3.5 py-3 text-center font-extrabold">Fulfillment</th>
              <th className="px-3.5 py-3 text-center font-extrabold">Status</th>
              <th className="px-3.5 py-3 text-right font-extrabold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {bookings.map((booking) => {
              const carName =
                [booking.cars?.brand, booking.cars?.model]
                  .filter(Boolean)
                  .join(" ") || "Vehicle";
              const isDelivery =
                booking.fulfillment_type?.toLowerCase() === "delivery" ||
                Boolean(booking.delivery_address);

              return (
                <tr
                  key={booking.id}
                  className="transition hover:bg-muted/30"
                >
                  {/* 1. BOOKING INFO */}
                  <td className="px-3.5 py-3.5 align-middle">
                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                      #BK-{booking.id}
                    </span>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {formatDate(booking.created_at, "short")}
                    </p>
                  </td>

                  {/* 2. VEHICLE DETAILS */}
                  <td className="px-3.5 py-3.5 align-middle">
                    <p className="font-bold text-foreground text-xs leading-tight">
                      {carName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {booking.cars?.type || "Standard Vehicle"}
                    </p>
                  </td>

                  {/* 3. RENTAL WINDOW */}
                  <td className="px-3.5 py-3.5 align-middle">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <CalendarDays className="size-3.5 text-[#ffcc00] shrink-0" />
                      <span>
                        {formatDate(booking.start_date)} – {formatDate(booking.end_date)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="size-3 shrink-0" />
                      <span>
                        {formatTime(booking.pickup_time)} to {formatTime(booking.return_time)}
                      </span>
                    </div>
                  </td>

                  {/* 4. FINANCIAL DETAILS */}
                  <td className="px-3.5 py-3.5 align-middle">
                    <p className="font-bold text-foreground">
                      <Money value={booking.total_price} />
                    </p>
                    {booking.down_payment ? (
                      <p className="text-[11px] text-muted-foreground">
                        DP: <Money value={booking.down_payment} />
                      </p>
                    ) : null}
                  </td>

                  {/* 5. FULFILLMENT METHOD */}
                  <td className="px-3.5 py-3.5 text-center align-middle">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-semibold text-foreground">
                      <Truck className="size-3.5 text-amber-600 dark:text-[#ffcc00]" />
                      <span>{isDelivery ? "Car Delivery" : "Self Pickup"}</span>
                    </span>
                    {booking.delivery_address ? (
                      <p
                        className="mt-1 max-w-[170px] mx-auto truncate text-[11px] text-muted-foreground"
                        title={booking.delivery_address}
                      >
                        {booking.delivery_address}
                      </p>
                    ) : null}
                  </td>

                  {/* 6. STATUS */}
                  <td className="px-3.5 py-3.5 text-center align-middle">
                    <StatusBadge
                  status={booking.status === "Pending" ? "Pending Verification" : booking.status}
                  className={
                    booking.status === "Pending"
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-950 dark:text-amber-300 dark:bg-amber-500/25 font-black"
                      : undefined
                  }
                />
                  </td>

                  {/* 7. ACTION (Strictly ONE clear action button per row) */}
                  <td className="px-3.5 py-3.5 text-right align-middle">
                    <div className="flex items-center justify-end">
                      {booking.status === "Completed" ? (
                        <button
                          type="button"
                          onClick={() => setReviewBooking(booking)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ffcc00]/60 bg-[#ffcc00]/15 px-3 py-1.5 text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] transition hover:bg-[#ffcc00] hover:text-black shadow-xs cursor-pointer"
                          title="Rate Your Experience"
                        >
                          <Star className="size-3.5 fill-current" />
                          <span>Review</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTrackStage(booking)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ffcc00]/60 bg-[#ffcc00]/10 px-3 py-1.5 text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] transition hover:bg-[#ffcc00] hover:text-black shadow-xs cursor-pointer"
                          title="View Trip Status & Fulfillment"
                        >
                          <Truck className="size-3.5" />
                          <span>Track Trip</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Stage Tracker Modal */}
      <TrackStageDialog
        booking={selectedBooking}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onOpenReview={(b) => setReviewBooking(b)}
      />

      {/* Customer Review Modal */}
      <CustomerReviewDialog
        booking={reviewBooking}
        open={Boolean(reviewBooking)}
        onOpenChange={(open) => !open && setReviewBooking(null)}
      />
    </>
  );
}
