"use server";

/**
 * Booking server actions — the port of
 *   car-rental/pages/admin/process/booking_actions.php
 *   car-rental/pages/admin/process/save_payment.php
 *   car-rental/pages/admin/process/reset_settlement.php
 *   car-rental/pages/shared/handlers/update_booking.php
 *   car-rental/pages/shared/handlers/update_customer_info.php
 *   car-rental/pages/shared/handlers/delete_customer_item.php
 *   car-rental/pages/user/process/booking_process.php
 *
 * Business rules (unchanged from the PHP app):
 *
 *   Pending   -> Confirmed  only
 *   Confirmed -> Released   only   (car -> Active)
 *   Released  -> Completed  only   (car -> Available, extension fee)
 *   any       -> Cancelled         (total_price = 500, car -> Available)
 *
 *   Manual bookings are created directly as `Confirmed` / `manual`, hold the
 *   car (`Active`) and do NOT create a `booking_payments` row — that row is
 *   created at settlement time.
 */

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { getSession, getSupabase, requireRole } from "@/lib/auth";
import { calculatePriceByHours, computeOperatorShare } from "@/lib/pricing";
import {
  bookingConfirmedEmail,
  bookingCancelledEmail,
  siteUrl,
  tripCompletedEmail,
  vehicleReleasedEmail,
} from "@/lib/emails/booking";
import { flashRedirect } from "@/lib/flash";
import { manilaNowString, manilaNowTimestamp, wallClockTimestamp } from "@/lib/datetime";
import { notifyCarOperatorOfBookingEvent } from "@/lib/emails/operator-notifications";
import type { OperatorBookingLifecycleStage } from "@/lib/emails/templates";
import { sendTransactionalEmail } from "@/lib/email-service";
import { sendMail, adminInbox, EMAILS_DISABLED } from "@/lib/mailer";
import { queueEmail, resolveAppUrl } from "@/lib/queue";
import { BUCKETS, buildFileName, uploadFile, removeFile } from "@/lib/storage";
import { bookingPhotoKey } from "@/lib/storage";
import { insertBranchId } from "@/lib/data/scope";
import { getAdminClient } from "@/lib/supabase-admin";
import { bookingMutex } from "@/lib/concurrency";
import { OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import type { ActionState } from "@/lib/action-state";
import type { AppSession } from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function str(form: FormData, key: string, fallback = ""): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : fallback;
}

function int(form: FormData, key: string, fallback = 0): number {
  const parsed = Number.parseInt(str(form, key), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Robustly parses vehicle/car id from FormData.
 * Accepts car_id, vehicle_id, carId, vehicleId, as string, number, or JSON object { id: ... }.
 */
function parseVehicleId(form: FormData): number {
  for (const key of ["car_id", "vehicle_id", "carId", "vehicleId"]) {
    const raw = form.get(key);
    if (!raw) continue;
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (parsed && typeof parsed.id === "number") return parsed.id;
          if (parsed && typeof parsed.car_id === "number") return parsed.car_id;
          if (parsed && typeof parsed.vehicle_id === "number") return parsed.vehicle_id;
        } catch {
          // ignore
        }
      }
      const num = Number.parseInt(trimmed, 10);
      if (Number.isFinite(num) && num > 0) return num;
    }
    if (typeof raw === "number" && raw > 0) return raw;
  }
  return 0;
}

function money(form: FormData, key: string): number {
  const parsed = Number.parseFloat(str(form, key).replace(/,/g, ""));
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(Math.max(0, parsed), 1_000_000);
}

function file(form: FormData, key: string): File | null {
  const value = form.get(key);
  if (!(value instanceof File)) return null;
  if (!value.size) return null;
  return value;
}

/** Landing page of the booking listings, per role and source. */
function bookingsHome(session: AppSession, source: string): string {
  const manual = source === "manual";

  if (session.role === "staff") {
    return manual ? "/staff/bookings_manual" : "/staff/bookings";
  }

  if (session.role === "operator") {
    return manual ? "/shared/calendar" : "/operator/bookings";
  }

  return manual ? "/admin/bookings_manual" : "/admin/bookings_online";
}

type BookingRevalidateScope = {
  bookingType?: "online" | "manual" | "all";
  includeAvailability?: boolean;
  includeFinancials?: boolean;
  includeDetails?: boolean;
};

function refreshBookingViews(scope: BookingRevalidateScope = {}) {
  const {
    bookingType = "all",
    includeAvailability = true,
    includeFinancials = false,
    includeDetails = true,
  } = scope;

  if (bookingType === "online" || bookingType === "all") {
    revalidatePath("/admin/bookings_online");
    revalidatePath("/staff/bookings");
    revalidatePath("/user/mybookings");
    revalidatePath("/user/dashboard");
    if (includeAvailability) {
      revalidatePath("/user/cars");
    }
  }
  if (bookingType === "manual" || bookingType === "all") {
    revalidatePath("/admin/bookings_manual");
    revalidatePath("/staff/bookings_manual");
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/staff/dashboard");
  revalidatePath("/operator/bookings");
  revalidatePath("/operator/dashboard");
  revalidatePath("/shared/calendar");
  revalidatePath("/shared/cars");

  if (includeDetails) {
    revalidatePath("/shared/booking_details");
  }
  if (includeAvailability) {
    revalidatePath("/availability");
    revalidatePath("/");
  }
  if (includeFinancials) {
    revalidatePath("/admin/financials");
    revalidatePath("/admin/settlements");
    revalidatePath("/staff/staff_settlements");
    revalidatePath("/operator/revenue");
  }
}

type BookingRow = {
  id: number;
  car_id: number | null;
  user_id: number | null;
  guest_name: string | null;
  gmail: string | null;
  phone_number: string | null;
  branch_id: number | null;
  start_date: string;
  end_date: string;
  pickup_time: string | null;
  return_time: string | null;
  status: string;
  total_price: number | null;
  primary_id_path: string | null;
  secondary_id_path: string | null;
  proof_billing_path: string | null;
  proof_payment_path: string | null;
  fulfillment_type?: string | null;
  delivery_address?: string | null;
  return_delivery_address?: string | null;
};

const STATUS_TO_OPERATOR_STAGE: Record<string, OperatorBookingLifecycleStage> = {
  Confirmed: "confirmed",
  Released: "ongoing",
  Completed: "completed",
  Cancelled: "cancelled",
};

function isActiveOrConfirmedStatus(status: string | null | undefined): boolean {
  const normalized = (status ?? "").trim().toLowerCase();
  return (
    normalized === "pending" ||
    normalized === "confirmed" ||
    normalized === "released" ||
    normalized === "active"
  );
}

/**
 * Ensures staff users can only view or mutate bookings that belong to their assigned branch.
 * Admins have unrestricted global access.
 */
function assertBranchAccess(
  session: { role: string; branchId: number | null },
  bookingBranchId: number | null | undefined,
  backUrl: string,
) {
  if (session.role === "staff") {
    if (session.branchId && bookingBranchId && bookingBranchId !== session.branchId) {
      flashRedirect(backUrl, "error", "Unauthorized: Booking belongs to a different branch.");
    }
  }
}

/** Customer contact of a booking (registered customer first, guest second). */
async function bookingContact(
  bookingId: number,
  client?: NonNullable<ReturnType<typeof getAdminClient>> | Awaited<ReturnType<typeof getSupabase>>,
) {
  const supabase = client ?? getAdminClient() ?? (await getSupabase());

  const { data: booking } = await supabase
    .from("bookings")
    .select(
      "guest_name, gmail, users!bookings_user_id_fkey ( name, email )",
    )
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking) return { name: "", email: "" };

  const row = booking as {
    guest_name: string | null;
    gmail: string | null;
    users: { name: string | null; email: string | null } | { name: string | null; email: string | null }[] | null;
  };

  const user = Array.isArray(row.users) ? row.users[0] : row.users;

  return {
    name: user?.name ?? row.guest_name ?? "Customer",
    email: user?.email ?? row.gmail ?? "",
  };
}

/**
 * Non-blocking asynchronous background notification.
 * Invoked inside Next.js `after()` so the HTTP response is never blocked on SMTP/Resend handshakes.
 */
async function notifyAsync(to: string, mail: { subject: string; html: string }) {
  if (!to || EMAILS_DISABLED || process.env.DISABLE_EMAIL === "true") return;
  try {
    await sendTransactionalEmail({
      to,
      subject: mail.subject,
      html: mail.html,
    });
  } catch (error) {
    console.error("[instacar][async-email-error] Background email delivery failed:", error);
  }
}

/**
 * Overlap check — matches
 *
 *   requested_start < existing_end AND requested_end > existing_start
 *   AND status IN ('Pending', 'Confirmed', 'Released')
 */
async function hasOverlap(options: {
  carId: number;
  start: string;
  end: string;
  pickupTime?: string | null;
  returnTime?: string | null;
  excludeBookingId?: number;
}): Promise<boolean> {
  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const [bookingsRes, schedulesRes] = await Promise.all([
    db
      .from("bookings")
      .select("id, start_date, end_date, pickup_time, return_time")
      .eq("car_id", options.carId)
      .in("status", OPEN_BOOKING_STATUSES),
    db
      .from("car_schedules")
      .select("id, start_date, end_date, start_time, end_time")
      .eq("car_id", options.carId),
  ]);
  const data = bookingsRes.data;

  const requestedStart = wallClockTimestamp(
    options.start,
    options.pickupTime || "00:00:00",
  );
  const requestedEnd = wallClockTimestamp(
    options.end,
    options.returnTime || "23:59:59",
  );

  for (const row of (data ?? []) as {
    id: number;
    start_date: string;
    end_date: string;
    pickup_time: string | null;
    return_time: string | null;
  }[]) {
    if (options.excludeBookingId && row.id === options.excludeBookingId) continue;

    const existingStart = wallClockTimestamp(
      row.start_date,
      row.pickup_time ?? "00:00:00",
    );
    const existingEnd = wallClockTimestamp(
      row.end_date,
      row.return_time ?? "23:59:59",
    );

    if (requestedStart < existingEnd && requestedEnd > existingStart) {
      return true;
    }
  }

  for (const sched of (schedulesRes.data ?? []) as {
    id: number;
    start_date: string;
    end_date: string;
    start_time?: string | null;
    end_time?: string | null;
  }[]) {
    const schedStart = wallClockTimestamp(
      sched.start_date,
      sched.start_time ?? "00:00:00",
    );
    const schedEnd = wallClockTimestamp(
      sched.end_date,
      sched.end_time ?? "23:59:59",
    );

    if (requestedStart < schedEnd && requestedEnd > schedStart) {
      return true;
    }
  }

  return false;
}

/**
 * Syncs `cars.status` after a booking status mutation using a privileged client
 * so staff/operator actions are not silently dropped by `cars_update` RLS.
 * Preserves `Maintenance` and keeps `Active` if another trip is still `Released`.
 */
async function syncCarStatusForBookingChange(
  db: NonNullable<ReturnType<typeof getAdminClient>> | Awaited<ReturnType<typeof getSupabase>>,
  carId: number | null | undefined,
  targetStatus: "Active" | "Available",
) {
  if (!carId) return;

  const { data: carRow, error: fetchErr } = await db
    .from("cars")
    .select("id, status")
    .eq("id", carId)
    .maybeSingle();

  if (fetchErr || !carRow) {
    if (fetchErr) console.error("[syncCarStatus] Failed to read car:", fetchErr.message);
    return;
  }

  if (carRow.status === "Maintenance") return;

  if (targetStatus === "Available") {
    const { data: activeTrips } = await db
      .from("bookings")
      .select("id")
      .eq("car_id", carId)
      .eq("status", "Released")
      .limit(1);

    if (activeTrips && activeTrips.length > 0) return;
  }

  const { error: updateErr } = await db
    .from("cars")
    .update({ status: targetStatus })
    .eq("id", carId);

  if (updateErr) {
    console.error(`[syncCarStatus] Failed to update car #${carId} to ${targetStatus}:`, updateErr.message);
  }
}

/** Car pricing columns used by the legacy calculator. */
type CarPricing = {
  id: number;
  brand: string | null;
  model: string | null;
  branch_id: number | null;
  price_10_hours: number | null;
  price_12_hours: number | null;
  price_24_hours: number | null;
  ext_price_1_6: number | null;
  ext_price_7_10: number | null;
  ext_price_11_12: number | null;
  ext_price_13_24: number | null;
  operator_10_hours: number | null;
  operator_12_hours: number | null;
  operator_24_hours: number | null;
};

async function carPricing(carId: number): Promise<CarPricing | null> {
  const adminClient = getAdminClient();
  const supabase = adminClient ?? (await getSupabase());

  const { data, error } = await supabase
    .from("cars")
    .select(
      "id, brand, model, branch_id, price_10_hours, price_12_hours, price_24_hours, ext_price_1_6, ext_price_7_10, ext_price_11_12, ext_price_13_24, operator_10_hours, operator_12_hours, operator_24_hours",
    )
    .eq("id", carId)
    .maybeSingle();

  if (error) {
    console.error(`[carPricing] Error querying car #${carId}:`, error.message);
    return null;
  }

  return (data as CarPricing | null) ?? null;
}

function priceFor(car: CarPricing, hours: number): number {
  return calculatePriceByHours(
    hours,
    Number(car.price_10_hours ?? 0),
    Number(car.price_12_hours ?? 0),
    Number(car.price_24_hours ?? 0),
    Number(car.ext_price_1_6 ?? 0),
    Number(car.ext_price_7_10 ?? 0),
    Number(car.ext_price_11_12 ?? 0),
    Number(car.ext_price_13_24 ?? 0),
  );
}

/** Normalises the posted fulfilment value to the enum (`Pickup`/`Delivery`). */
function fulfillmentValue(raw: string) {
  return raw.toLowerCase() === "delivery" ? "Delivery" : "Pickup";
}

/** Normalises `HH:MM` to `HH:MM:SS`. */
function timeValue(raw: string): string {
  if (!raw) return "00:00:00";
  return raw.length === 5 ? `${raw}:00` : raw;
}

/* ------------------------------------------------------------------ */
/* 1. Status machine                                                   */
/* ------------------------------------------------------------------ */

export async function updateBookingStatusAction(formData: FormData) {
  const session = await requireRole("admin", "staff", "operator");

  const bookingId = int(formData, "id");
  const newStatus = str(formData, "status");
  const source = str(formData, "source", "online");
  const filter = str(formData, "filter", "All");
  const redirectTo = str(formData, "redirectTo");

  const home = bookingsHome(session, source);
  const back = `${home}?filter=${encodeURIComponent(filter)}`;
  const detailsUrl = `/shared/booking_details?id=${bookingId}`;

  const valid = ["Pending", "Confirmed", "Released", "Completed", "Cancelled"];

  if (!bookingId || !valid.includes(newStatus)) {
    flashRedirect(back, "error", `Invalid status: ${newStatus}`);
  }

  const supabase = await getSupabase();

  const { data: current } = await supabase
    .from("bookings")
    .select(
      "id, car_id, status, start_date, end_date, pickup_time, return_time, fulfillment_type, total_price, user_id, guest_name, gmail, branch_id, created_by, users!bookings_user_id_fkey ( name, email ), cars!bookings_car_id_fkey ( user_id )",
    )
    .eq("id", bookingId)
    .maybeSingle();

  const booking = current as (BookingRow & {
    created_by?: number | null;
    users?: { name: string | null; email: string | null } | { name: string | null; email: string | null }[] | null;
    cars?: { user_id: number | null } | { user_id: number | null }[] | null;
  }) | null;

  if (!booking) {
    flashRedirect(back, "error", "Booking not found.");
  }

  assertBranchAccess(session, booking.branch_id, back);

  // If operator, verify they own the vehicle or created the booking
  if (session.role === "operator" && booking.car_id) {
    const rawCar = Array.isArray(booking.cars) ? booking.cars[0] : booking.cars;
    if (rawCar?.user_id !== session.userId && booking.created_by !== session.userId) {
      flashRedirect(back, "error", "Unauthorized: You do not own the vehicle for this reservation.");
    }
  }

  const rawUser = Array.isArray(booking.users) ? booking.users[0] : booking.users;
  const customerName = rawUser?.name ?? booking.guest_name ?? "Customer";
  const customerEmail = rawUser?.email ?? booking.gmail ?? "";

  const oldStatus = booking.status;
  const statusChanged = oldStatus !== newStatus;
  const cancellationReason =
    str(formData, "cancellation_reason") || str(formData, "reason") || null;

  if (newStatus === "Confirmed" && oldStatus !== "Pending") {
    flashRedirect(back, "error", "Error: Can only Confirm a Pending booking.");
  }

  if (newStatus === "Released" && oldStatus !== "Confirmed") {
    flashRedirect(back, "error", "Error: Can only Release a Confirmed booking.");
  }

  if (newStatus === "Completed" && oldStatus !== "Released") {
    flashRedirect(back, "error", "Error: Can only Complete a Released booking.");
  }

  const now = new Date().toISOString();
  const actor = session.userId;
  const db = getAdminClient() ?? supabase;

  const bookingSourceType = source === "manual" ? "manual" : "online";

  /* ---------------- Released ---------------- */
  if (newStatus === "Released") {
    const bookingUpdate = await db
      .from("bookings")
      .update({
        status: "Released",
        last_action_by: actor,
        last_action_at: now,
        last_action_type: "Released",
      })
      .eq("id", bookingId);

    if (bookingUpdate.error) flashRedirect(back, "error", `Failed to update booking: ${bookingUpdate.error.message}`);

    await syncCarStatusForBookingChange(db, booking.car_id, "Active");

    after(async () => {
      try {
        await Promise.allSettled([
          notifyAsync(
            customerEmail,
            vehicleReleasedEmail(customerName, siteUrl("/user/dashboard")),
          ),
          statusChanged
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId: booking.car_id,
                stage: "ongoing",
                customerName,
                pickupDate: booking.start_date,
                pickupTime: booking.pickup_time,
                returnDate: booking.end_date,
                returnTime: booking.return_time,
                fulfillmentType: booking.fulfillment_type,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[bookings:after] Released email error:", err);
      }
    });

    refreshBookingViews({ bookingType: bookingSourceType, includeAvailability: true });
    flashRedirect(redirectTo || detailsUrl, "success", "Vehicle Released successfully.");
  }

  /* ---------------- Completed ---------------- */
  if (newStatus === "Completed") {
    const car = booking.car_id ? await carPricing(booking.car_id) : null;

    if (!car) {
      flashRedirect(back, "error", "Booking not found.");
    }

    const startStamp = wallClockTimestamp(
      booking.start_date,
      booking.pickup_time ?? "00:00:00",
    );
    const expectedEnd = wallClockTimestamp(
      booking.end_date,
      booking.return_time ?? "00:00:00",
    );
    const actualStamp = manilaNowTimestamp();

    const originalHours = (expectedEnd - startStamp) / 3_600_000;
    const actualHours = (actualStamp - startStamp) / 3_600_000;

    const extensionHours = Math.max(0, Math.ceil(actualHours - originalHours));

    const actualReturnTimestamp = `${manilaNowString()} PHT`;

    if (extensionHours > 0) {
      const originalTotal = priceFor(car, originalHours);
      const newTotal = priceFor(car, actualHours);
      const additionalFee = newTotal - originalTotal;

      const extUpdate = await db
        .from("bookings")
        .update({
          status: "Completed",
          extension_hours: extensionHours,
          extension_price: additionalFee,
          total_price: newTotal,
          last_action_by: actor,
          last_action_at: now,
          last_action_type: "Completed",
        })
        .eq("id", bookingId);

      if (extUpdate.error) flashRedirect(back, "error", `Failed to update booking: ${extUpdate.error.message}`);

      await syncCarStatusForBookingChange(db, booking.car_id, "Available");

      after(async () => {
        try {
          await Promise.allSettled([
            notifyAsync(
              customerEmail,
              tripCompletedEmail(customerName, siteUrl(`/leave_review?booking_id=${bookingId}`)),
            ),
            statusChanged
              ? notifyCarOperatorOfBookingEvent({
                  bookingId,
                  carId: booking.car_id,
                  stage: "completed",
                  customerName,
                  pickupDate: booking.start_date,
                  pickupTime: booking.pickup_time,
                  returnDate: booking.end_date,
                  returnTime: booking.return_time,
                  actualReturnTimestamp,
                  fulfillmentType: booking.fulfillment_type,
                  supabase: db,
                })
              : Promise.resolve(),
          ]);
        } catch (err) {
          console.error("[bookings:after] Completed email error:", err);
        }
      });

      refreshBookingViews({
        bookingType: bookingSourceType,
        includeAvailability: true,
        includeFinancials: true,
      });
      flashRedirect(
        redirectTo || detailsUrl,
        "warning",
        [
          "EXTENSION / LATE RETURN DETECTED!",
          "--------------------------------------",
          `Original Booking: ${originalHours.toFixed(1)} hours`,
          `Actual Duration: ${actualHours.toFixed(1)} hours`,
          `Extension: +${extensionHours} hour(s)`,
          `Original Total: ${originalTotal.toFixed(2)}`,
          `Additional Fee: ${additionalFee.toFixed(2)}`,
          `NEW TOTAL: ${newTotal.toFixed(2)}`,
        ].join("\n"),
      );
    }

    const bookingUpdate = await db
      .from("bookings")
      .update({
        status: "Completed",
        last_action_by: actor,
        last_action_at: now,
        last_action_type: "Completed",
      })
      .eq("id", bookingId);

    if (bookingUpdate.error) flashRedirect(back, "error", `Failed to update booking: ${bookingUpdate.error.message}`);

    await syncCarStatusForBookingChange(db, booking.car_id, "Available");

    after(async () => {
      try {
        await Promise.allSettled([
          notifyAsync(
            customerEmail,
            tripCompletedEmail(customerName, siteUrl(`/leave_review?booking_id=${bookingId}`)),
          ),
          statusChanged
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId: booking.car_id,
                stage: "completed",
                customerName,
                pickupDate: booking.start_date,
                pickupTime: booking.pickup_time,
                returnDate: booking.end_date,
                returnTime: booking.return_time,
                actualReturnTimestamp,
                fulfillmentType: booking.fulfillment_type,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[bookings:after] Completed email error:", err);
      }
    });

    refreshBookingViews({
      bookingType: bookingSourceType,
      includeAvailability: true,
      includeFinancials: true,
    });
    flashRedirect(
      redirectTo || detailsUrl,
      "success",
      `Booking completed! Review email sent to ${customerEmail || "the customer"}.`,
    );
  }

  /* ---------------- Confirmed ---------------- */
  if (newStatus === "Confirmed") {
    // 1. Try atomic PostgreSQL RPC function first
    let rpcHandled = false;
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc("confirm_booking_transaction", {
        p_booking_id: bookingId,
        p_actor_id: actor,
      });

      if (!rpcErr && rpcRes && (rpcRes as { success?: boolean }).success) {
        rpcHandled = true;
      }
    } catch {
      // Fall through to fallback execution
    }

    if (!rpcHandled) {
      // 2. Fallback database mutation
      const bookingUpdate = await db
        .from("bookings")
        .update({
          status: "Confirmed",
          last_action_by: actor,
          last_action_at: now,
          last_action_type: "Confirmed",
        })
        .eq("id", bookingId);

      if (bookingUpdate.error) {
        flashRedirect(back, "error", `Failed to update booking: ${bookingUpdate.error.message}`);
      }

      await syncCarStatusForBookingChange(db, booking.car_id, "Active");
    }

    // 3. Decoupled background email dispatch using Next.js after()
    after(async () => {
      try {
        await Promise.allSettled([
          notifyAsync(customerEmail, bookingConfirmedEmail(customerName, siteUrl("/user/dashboard"))),
          statusChanged
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId: booking.car_id,
                stage: "confirmed",
                customerName,
                pickupDate: booking.start_date,
                pickupTime: booking.pickup_time,
                returnDate: booking.end_date,
                returnTime: booking.return_time,
                fulfillmentType: booking.fulfillment_type,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[bookings:after] Confirmed email error:", err);
      }
    });

    refreshBookingViews({ bookingType: bookingSourceType, includeAvailability: true });
    flashRedirect(redirectTo || back, "success", `Booking confirmed! Notification sent to ${customerEmail || "the customer"}.`);
  }

  /* ---------------- Cancelled ---------------- */
  if (newStatus === "Cancelled") {
    const bookingUpdate = await db
      .from("bookings")
      .update({
        status: "Cancelled",
        total_price: 500,
        last_action_by: actor,
        last_action_at: now,
        last_action_type: "Cancelled",
      })
      .eq("id", bookingId);

    if (bookingUpdate.error) flashRedirect(back, "error", `Failed to update booking: ${bookingUpdate.error.message}`);

    await syncCarStatusForBookingChange(db, booking.car_id, "Available");

    after(async () => {
      try {
        await Promise.allSettled([
          notifyAsync(customerEmail, bookingCancelledEmail(customerName, siteUrl("/user/dashboard"))),
          statusChanged
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId: booking.car_id,
                stage: "cancelled",
                customerName,
                pickupDate: booking.start_date,
                pickupTime: booking.pickup_time,
                returnDate: booking.end_date,
                returnTime: booking.return_time,
                fulfillmentType: booking.fulfillment_type,
                cancellationReason,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[bookings:after] Cancelled email error:", err);
      }
    });

    refreshBookingViews({
      bookingType: bookingSourceType,
      includeAvailability: true,
      includeFinancials: true,
    });
    flashRedirect(redirectTo || back, "success", "Booking cancelled and email sent.");
  }

  refreshBookingViews({ bookingType: bookingSourceType, includeAvailability: true });
  flashRedirect(redirectTo || back, "success", `Booking status updated to ${newStatus}.`);
}

/* ------------------------------------------------------------------ */
/* 2. Manual booking (walk-in)                                         */
/* ------------------------------------------------------------------ */

export async function addManualBookingAction(formData: FormData) {
  const session = await requireRole("admin", "staff", "operator");

  const carId = parseVehicleId(formData);
  const startDate = str(formData, "start_date");
  const endDate = str(formData, "end_date");
  const pickupTime = timeValue(str(formData, "pickup_time"));
  const returnTime = timeValue(str(formData, "return_time"));
  const overrideConflict = str(formData, "override_conflict") === "true";

  const home =
    session.role === "staff"
      ? "/staff/bookings_manual"
      : session.role === "operator"
        ? "/shared/calendar"
        : "/admin/bookings_manual";

  if (!carId || !startDate || !endDate) {
    flashRedirect(home, "error", "Please fill in all required fields (vehicle and rental dates).");
  }

  const startStamp = wallClockTimestamp(startDate, pickupTime);
  const endStamp = wallClockTimestamp(endDate, returnTime);
  const hours = (endStamp - startStamp) / 3_600_000;

  if (hours <= 0) {
    flashRedirect(home, "error", "Return date/time must be after pickup date/time!");
  }

  const uploadEntries = [
    ["primary_id", "primary", "primary", file(formData, "primary_id")],
    ["secondary_id", "secondary", "secondary", file(formData, "secondary_id")],
    ["proof_of_billing", "billing", "billing", file(formData, "proof_of_billing")],
  ] as const;
  const hasUploads = uploadEntries.some(([, , , f]) => Boolean(f));

  const [overlap, car] = await Promise.all([
    hasUploads
      ? hasOverlap({
          carId,
          start: startDate,
          end: endDate,
          pickupTime,
          returnTime,
        })
      : Promise.resolve(false),
    carPricing(carId),
  ]);

  if (overlap && !overrideConflict) {
    flashRedirect(
      home,
      "error",
      "This vehicle is already booked or unavailable during your selected time slot. Check 'Authorize & Override Schedule Conflict' to proceed.",
    );
  }

  if (!car) {
    flashRedirect(home, "error", "Vehicle not found.");
  }

  const baseRate = priceFor(car, hours);
  const deliveryFeeAmount = money(formData, "delivery_fee") ?? 0;
  const pickupFeeAmount = money(formData, "pickup_fee") ?? 0;
  const discountAmount = money(formData, "discount_price") ?? 0;
  const subtotalPrice = baseRate + deliveryFeeAmount + pickupFeeAmount;
  const totalPrice = Math.max(0, subtotalPrice - discountAmount);

  const userId = int(formData, "user_id");
  const guestName = str(formData, "guest_name");
  const guestEmail = str(formData, "guest_email");
  const guestPhone = str(formData, "guest_phone");

  const branchId =
    session.role === "staff"
      ? session.branchId || insertBranchId(session)
      : int(formData, "branch_id") || insertBranchId(session);
  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  let folder: string;
  if (userId) {
    folder = `user_${userId}_${Math.floor(Date.now() / 1000)}`;
  } else {
    const identifier = (guestName || guestEmail || `guest_${Date.now()}`)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    folder = `${identifier}_${Math.floor(Date.now() / 1000)}`;
  }

  const uploads: { primary: string; secondary: string; billing: string } = {
    primary: "",
    secondary: "",
    billing: "",
  };

  if (hasUploads) {
    await Promise.all(
      uploadEntries.map(async ([, prefix, key, upload]) => {
        if (!upload) return;
        const fileName = buildFileName(prefix, upload);
        const result = await uploadFile(db, {
          bucket: BUCKETS.bookingUploads,
          folder,
          fileName,
          file: upload,
        });
        if (result.ok) uploads[key] = `${folder}/${fileName}`;
      }),
    );
  }

  const rawFulfillment = str(formData, "fulfillment_type");
  const fulfillmentType: "Pickup" | "Delivery" =
    rawFulfillment.toLowerCase() === "delivery" ? "Delivery" : "Pickup";
  const deliveryAddress = str(formData, "delivery_address") || null;
  const returnDeliveryAddress =
    str(formData, "return_delivery_address") ||
    str(formData, "return_address") ||
    null;

  let inserted: { id: number } | null = null;
  const releaseLock = await bookingMutex.lock(`car:${carId}`);
  try {
    const raceOverlap = await hasOverlap({
      carId,
      start: startDate,
      end: endDate,
      pickupTime,
      returnTime,
    });
    if (raceOverlap && !overrideConflict) {
      flashRedirect(
        home,
        "error",
        "This vehicle was just reserved by another customer for the selected dates.",
      );
    }

    const rawRemarks = str(formData, "remarks") || "";
    const overrideTag =
      overrideConflict && (overlap || raceOverlap)
        ? "[Admin Schedule Override: Authorized Overlap]"
        : "";
    const finalRemarks = [rawRemarks, overrideTag].filter(Boolean).join("\n") || null;

    const { data, error } = await db
      .from("bookings")
      .insert({
        user_id: userId || null,
        created_by: session.userId,
        last_action_by: session.userId,
        last_action_at: new Date().toISOString(),
        last_action_type: "Confirmed",
        branch_id: branchId,
        guest_name: guestName || null,
        gmail: guestEmail || null,
        phone_number: guestPhone || null,
        primary_id_path: uploads.primary || null,
        secondary_id_path: uploads.secondary || null,
        proof_billing_path: uploads.billing || null,
        car_id: carId,
        start_date: startDate,
        end_date: endDate,
        pickup_time: pickupTime,
        return_time: returnTime,
        total_price: totalPrice,
        discount_price: money(formData, "discount_price"),
        down_payment: money(formData, "down_payment"),
        delivery_fee: money(formData, "delivery_fee"),
        pickup_fee: money(formData, "pickup_fee"),
        fulfillment_type: fulfillmentType,
        delivery_address: deliveryAddress,
        return_delivery_address: returnDeliveryAddress,
        remarks: finalRemarks,
        status: "Confirmed",
        booking_type: "manual",
      })
      .select("id")
      .maybeSingle();

    if (error) {
      const isConflict =
        error.code === "23P01" ||
        error.message?.includes("Double-booking prevented") ||
        error.message?.includes("already reserved");
      flashRedirect(
        home,
        "error",
        isConflict
          ? "This vehicle was just reserved by another customer for the selected dates."
          : `Database error: ${error.message}`,
      );
    }
    inserted = data as { id: number } | null;
  } finally {
    releaseLock();
  }

  await db.from("cars").update({ status: "Active" }).eq("id", carId);

  const bookingId = (inserted as { id: number } | null)?.id ?? 0;
  refreshBookingViews({ bookingType: "manual", includeAvailability: true });

  // Feature B: Queue walk-in / manual booking confirmation to client & admin in background
  const appUrl = resolveAppUrl();
  const adminEmail = adminInbox();
  after(async () => {
    try {
      const carName = `${car.brand ?? ""} ${car.model ?? ""}`.trim() || "Vehicle";
      let recipientEmail = guestEmail;
      let recipientName = guestName || "Customer";

      if (!recipientEmail && userId) {
        const { data: member } = await db
          .from("users")
          .select("name, email")
          .eq("id", userId)
          .maybeSingle();
        if (member?.email) {
          recipientEmail = member.email;
          if (member.name) recipientName = member.name;
        }
      }

      await Promise.allSettled([
        recipientEmail
          ? queueEmail({
              type: "booking_client_confirmation",
              email: recipientEmail,
              data: {
                bookingId,
                name: recipientName,
                carName,
                startDate,
                endDate,
                pickupTime,
                returnTime,
                fulfillmentType,
                deliveryAddress,
                totalPrice,
                dashboardUrl: `${appUrl}/user/mybookings`,
              },
            })
          : Promise.resolve(),
        adminEmail
          ? queueEmail({
              type: "booking_admin_notification",
              email: adminEmail,
              data: {
                bookingId,
                customerName: recipientName,
                customerEmail: recipientEmail || null,
                customerPhone: guestPhone || null,
                carName,
                startDate,
                endDate,
                bookingType: "manual",
                totalPrice,
                adminUrl: `${appUrl}/admin/bookings_manual`,
              },
            })
          : Promise.resolve(),
        bookingId
          ? notifyCarOperatorOfBookingEvent({
              bookingId,
              carId,
              stage: "booked",
              customerName: recipientName,
              pickupDate: startDate,
              pickupTime,
              returnDate: endDate,
              returnTime,
              fulfillmentType,
              supabase: db,
            })
          : Promise.resolve(),
      ]);
    } catch (err) {
      console.error("[addManualBookingAction] Failed to enqueue booking notifications:", err);
    }
  });

  flashRedirect(
    home,
    "success",
    `Walk-in booking confirmed successfully. Total: ${totalPrice.toFixed(2)}`,
  );
}

/* ------------------------------------------------------------------ */
/* 3. Full booking edit (admin)                                        */
/* ------------------------------------------------------------------ */

export async function updateBookingAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const source = str(formData, "source", "online");
  const home = bookingsHome(session, source);

  if (!bookingId) flashRedirect(home, "error", "Invalid booking.");

  const carId = parseVehicleId(formData);
  const pickupRaw = str(formData, "pickup_datetime");
  const returnRaw = str(formData, "return_datetime");

  const pickup = new Date(pickupRaw.replace(" ", "T"));
  const ret = new Date(returnRaw.replace(" ", "T"));

  if (!Number.isFinite(pickup.getTime()) || !Number.isFinite(ret.getTime()) || ret <= pickup) {
    flashRedirect(home, "error", "Return date/time must be after pickup date/time!");
  }

  const startDate = pickupRaw.slice(0, 10);
  const endDate = returnRaw.slice(0, 10);
  const pickupTime = timeValue(pickupRaw.slice(11, 16));
  const returnTime = timeValue(returnRaw.slice(11, 16));
  const overrideConflict = str(formData, "override_conflict") === "true";

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const [overlap, { data: oldData }, car] = await Promise.all([
    hasOverlap({
      carId,
      start: startDate,
      end: endDate,
      pickupTime,
      returnTime,
      excludeBookingId: bookingId,
    }),
    db
      .from("bookings")
      .select(
        "id, car_id, status, user_id, guest_name, gmail, primary_id_path, secondary_id_path, proof_billing_path, branch_id, start_date, end_date, pickup_time, return_time, fulfillment_type, delivery_address, return_delivery_address",
      )
      .eq("id", bookingId)
      .maybeSingle(),
    carPricing(carId),
  ]);

  if (overlap && !overrideConflict) {
    flashRedirect(
      home,
      "error",
      "This vehicle is already booked or unavailable during your selected time slot.",
    );
  }

  const old = oldData as BookingRow | null;

  if (!old) flashRedirect(home, "error", "Booking tracking log missing!");

  assertBranchAccess(session, old.branch_id, home);

  const rawNextStatus = str(formData, "status");
  const validStatuses = ["Pending", "Confirmed", "Released", "Completed", "Cancelled"];
  const previousStatus = old.status ?? "Pending";
  const nextStatus =
    rawNextStatus && validStatuses.includes(rawNextStatus)
      ? rawNextStatus
      : previousStatus;
  const statusChanged = previousStatus !== nextStatus;
  const cancellationReason =
    str(formData, "cancellation_reason") || str(formData, "reason") || null;

  if (!car) flashRedirect(home, "error", "Vehicle not found.");

  const hours = (ret.getTime() - pickup.getTime()) / 3_600_000;
  const totalPrice = priceFor(car, hours);

  const customerType = str(formData, "customer_type", "registered");
  const userId = customerType === "registered" ? int(formData, "user_id") : 0;

  const folder =
    (old.primary_id_path ?? old.secondary_id_path ?? old.proof_billing_path ?? "").split(
      "/",
    )[0] || `edit_customer_${bookingId}_${Math.floor(Date.now() / 1000)}`;

  const paths = {
    primary: old.primary_id_path ?? "",
    secondary: old.secondary_id_path ?? "",
    billing: old.proof_billing_path ?? "",
  };

  await Promise.all(
    (
      [
        ["primary_id", "primary", "primary"],
        ["secondary_id", "secondary", "secondary"],
        ["proof_of_billing", "billing", "billing"],
      ] as const
    ).map(async ([field, prefix, key]) => {
      const upload = file(formData, field);
      if (!upload) return;

      const fileName = buildFileName(prefix, upload);
      const result = await uploadFile(db, {
        bucket: BUCKETS.bookingUploads,
        folder,
        fileName,
        file: upload,
      });

      if (result.ok) paths[key] = `${folder}/${fileName}`;
    }),
  );

  const { error } = await db
    .from("bookings")
    .update({
      user_id: userId || null,
      guest_name: customerType === "registered" ? null : str(formData, "guest_name") || null,
      gmail: customerType === "registered" ? null : str(formData, "guest_email") || null,
      phone_number: customerType === "registered" ? null : str(formData, "guest_phone") || null,
      primary_id_path: paths.primary || null,
      secondary_id_path: paths.secondary || null,
      proof_billing_path: paths.billing || null,
      car_id: carId,
      start_date: startDate,
      end_date: endDate,
      pickup_time: pickupTime,
      return_time: returnTime,
      discount_price: money(formData, "discount_price"),
      down_payment: money(formData, "down_payment"),
      delivery_fee: money(formData, "delivery_fee"),
      pickup_fee: money(formData, "pickup_fee"),
      delivery_address: str(formData, "delivery_address") || old.delivery_address || null,
      return_delivery_address:
        str(formData, "return_delivery_address") ||
        old.return_delivery_address ||
        null,
      remarks: (() => {
        const raw = str(formData, "remarks") || "";
        const overrideTag =
          overrideConflict && overlap
            ? "[Admin Schedule Override: Authorized Overlap]"
            : "";
        return [raw, overrideTag].filter(Boolean).join("\n") || null;
      })(),
      total_price: totalPrice,
      ...(statusChanged ? { status: nextStatus } : {}),
      last_action_by: session.userId,
      last_action_at: new Date().toISOString(),
      last_action_type: statusChanged ? nextStatus : "Edited",
    })
    .eq("id", bookingId);

  if (error) flashRedirect(home, "error", `Failed to update booking: ${error.message}`);

  if (old.car_id && old.car_id !== carId) {
    await Promise.all([
      db.from("cars").update({ status: "Available" }).eq("id", old.car_id),
      db.from("cars").update({ status: "Active" }).eq("id", carId),
    ]);
  }

  const oldPickupTime = timeValue(old.pickup_time ?? "");
  const oldReturnTime = timeValue(old.return_time ?? "");
  const scheduleChanged =
    old.start_date !== startDate ||
    old.end_date !== endDate ||
    (old.pickup_time ?? "") !== pickupTime ||
    (old.return_time ?? "") !== returnTime;
  const operatorScheduleChanged =
    old.start_date !== startDate ||
    old.end_date !== endDate ||
    oldPickupTime !== pickupTime ||
    oldReturnTime !== returnTime;
  const vehicleChanged = Boolean(old.car_id && old.car_id !== carId);

  const operatorStatusStage = statusChanged
    ? STATUS_TO_OPERATOR_STAGE[nextStatus] ?? null
    : null;
  const shouldNotifyOperatorReschedule =
    !statusChanged && operatorScheduleChanged && isActiveOrConfirmedStatus(nextStatus);
  const operatorStage = operatorStatusStage ?? (shouldNotifyOperatorReschedule ? "rescheduled" : null);

  if (scheduleChanged || vehicleChanged || operatorStage) {
    const carName = `${car.brand ?? ""} ${car.model ?? ""}`.trim() || "Vehicle";
    const actualReturnTimestamp =
      operatorStage === "completed" ? `${manilaNowString()} PHT` : null;
    const previousSchedule = `${old.start_date} ${oldPickupTime} – ${old.end_date} ${oldReturnTime}`;

    after(async () => {
      try {
        const [prevCar, contact] = await Promise.all([
          vehicleChanged && old.car_id ? carPricing(old.car_id) : Promise.resolve(null),
          bookingContact(bookingId, db),
        ]);
        const previousCarName = prevCar
          ? `${prevCar.brand ?? ""} ${prevCar.model ?? ""}`.trim() || undefined
          : undefined;
        const changes: string[] = [];
        if (vehicleChanged) changes.push(`Vehicle changed to ${carName}`);
        if (scheduleChanged) {
          changes.push(`Schedule updated to ${startDate} ${pickupTime} – ${endDate} ${returnTime}`);
        }

        await Promise.allSettled([
          (scheduleChanged || vehicleChanged) && contact.email
            ? queueEmail({
                type: "booking_updated",
                email: contact.email,
                data: {
                  name: contact.name,
                  bookingId,
                  carName,
                  previousCarName,
                  startDate,
                  endDate,
                  pickupTime,
                  returnTime,
                  totalPrice,
                  changeSummary: changes.join("; "),
                },
              })
            : Promise.resolve(),
          operatorStage
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId,
                stage: operatorStage,
                customerName: contact.name,
                pickupDate: startDate,
                pickupTime,
                returnDate: endDate,
                returnTime,
                actualReturnTimestamp,
                fulfillmentType: old.fulfillment_type ?? null,
                cancellationReason,
                previousSchedule: operatorStage === "rescheduled" ? previousSchedule : null,
                changeSummary: operatorStage === "rescheduled" ? changes.join("; ") || null : null,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[updateBookingAction] notification email error:", err);
      }
    });
  }

  refreshBookingViews({
    bookingType: source === "manual" ? "manual" : "online",
    includeAvailability: scheduleChanged || vehicleChanged || statusChanged,
    includeFinancials: statusChanged && (nextStatus === "Completed" || nextStatus === "Cancelled"),
  });
  flashRedirect(home, "success", `Booking updated successfully! New total: ${totalPrice.toFixed(2)}`);
}

/* ------------------------------------------------------------------ */
/* 4. Reservation edit (credentials modal)                             */
/* ------------------------------------------------------------------ */

export async function updateReservationAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const source = str(formData, "source", "online");
  const home = bookingsHome(session, source);

  if (!bookingId) flashRedirect(home, "error", "Invalid booking.");

  const startDate = str(formData, "start_date");
  const endDate = str(formData, "end_date");
  const pickupTime = timeValue(str(formData, "pickup_time"));
  const returnTime = timeValue(str(formData, "return_time"));

  if (!startDate || !endDate) flashRedirect(home, "error", "Invalid dates.");

  const formCarId = int(formData, "car_id");
  const uploadEntries = [
    ["primary_id", "primary", "primary", file(formData, "primary_id")],
    ["secondary_id", "secondary", "secondary", file(formData, "secondary_id")],
    ["proof_of_billing", "billing", "billing", file(formData, "proof_of_billing")],
    ["proof_of_payment", "payment", "payment", file(formData, "proof_of_payment")],
  ] as const;
  const hasUploads = uploadEntries.some(([, , , f]) => Boolean(f));

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const [{ data: oldData }, preUploadOverlap, prefetchedNewCar] = await Promise.all([
    db
      .from("bookings")
      .select(
        "id, car_id, status, start_date, end_date, pickup_time, return_time, primary_id_path, secondary_id_path, proof_billing_path, proof_payment_path, branch_id, total_price, delivery_fee, pickup_fee, discount_price",
      )
      .eq("id", bookingId)
      .maybeSingle(),
    formCarId > 0 && hasUploads
      ? hasOverlap({
          carId: formCarId,
          start: startDate,
          end: endDate,
          pickupTime,
          returnTime,
          excludeBookingId: bookingId,
        })
      : Promise.resolve(false),
    formCarId > 0 ? carPricing(formCarId) : Promise.resolve(null),
  ]);

  const old = oldData as (BookingRow & {
    delivery_fee?: number | null;
    pickup_fee?: number | null;
    discount_price?: number | null;
  }) | null;
  if (!old) flashRedirect(home, "error", "Booking record not found.");

  assertBranchAccess(session, old.branch_id, home);

  const carId = formCarId || old.car_id || 0;

  // Task 5: Lock vehicle swap if booking status is RELEASED, ACTIVE, or COMPLETED
  const oldStatusNorm = (old.status ?? "").toUpperCase();
  if (["RELEASED", "ACTIVE", "COMPLETED"].includes(oldStatusNorm)) {
    if (carId && old.car_id && carId !== old.car_id) {
      flashRedirect(home, "error", `Cannot change assigned vehicle: Booking is already ${old.status}.`);
    }
  }

  if (hasUploads) {
    const overlap =
      formCarId > 0
        ? preUploadOverlap
        : await hasOverlap({
            carId,
            start: startDate,
            end: endDate,
            pickupTime,
            returnTime,
            excludeBookingId: bookingId,
          });
    if (overlap) {
      flashRedirect(
        home,
        "error",
        "This vehicle is already booked or unavailable during selected dates.",
      );
    }
  }

  const fulfillment = fulfillmentValue(str(formData, "fulfillment_type", "pickup"));

  const folder =
    (old.primary_id_path ?? old.secondary_id_path ?? old.proof_billing_path ?? "").split(
      "/",
    )[0] || `booking_${bookingId}_${Math.floor(Date.now() / 1000)}`;

  const paths = {
    primary: old.primary_id_path ?? "",
    secondary: old.secondary_id_path ?? "",
    billing: old.proof_billing_path ?? "",
    payment: old.proof_payment_path ?? "",
  };

  if (hasUploads) {
    await Promise.all(
      uploadEntries.map(async ([, prefix, key, upload]) => {
        if (!upload) return;
        const fileName = buildFileName(prefix, upload);
        const result = await uploadFile(db, {
          bucket: BUCKETS.bookingUploads,
          folder,
          fileName,
          file: upload,
        });
        if (result.ok) paths[key] = `${folder}/${fileName}`;
      }),
    );
  }

  let resolvedFinalTotal = money(formData, "total_price");

  const releaseLock = await bookingMutex.lock(`car:${carId}`);
  try {
    const needsCarPricing = Boolean(carId && carId !== old.car_id && !prefetchedNewCar);
    const [raceOverlap, loadedNewCar] = await Promise.all([
      hasOverlap({
        carId,
        start: startDate,
        end: endDate,
        pickupTime,
        returnTime,
        excludeBookingId: bookingId,
      }),
      needsCarPricing ? carPricing(carId) : Promise.resolve(prefetchedNewCar),
    ]);

    if (raceOverlap) {
      flashRedirect(
        home,
        "error",
        "This vehicle was just reserved by another customer for the selected dates.",
      );
    }

    let finalTotalPrice = money(formData, "total_price");

    // If unit changed and rate needs recalculating:
    if (carId && carId !== old.car_id && loadedNewCar) {
      const p = new Date(`${startDate}T${pickupTime || "00:00:00"}`);
      const r = new Date(`${endDate}T${returnTime || "23:59:59"}`);
      const hours = (r.getTime() - p.getTime()) / 3_600_000;
      if (hours > 0) {
        const newBaseRate = priceFor(loadedNewCar, hours);
        const delFee = Number(old.delivery_fee ?? 0);
        const pickFee = Number(old.pickup_fee ?? 0);
        const disc = Number(old.discount_price ?? 0);
        // If total_price in form was unchanged from old total, recalculate with new unit rate
        if (!finalTotalPrice || finalTotalPrice === old.total_price) {
          finalTotalPrice = Math.max(0, newBaseRate + delFee + pickFee - disc);
        }
      }
    }

    resolvedFinalTotal = finalTotalPrice ?? money(formData, "total_price");

    const { error } = await db
      .from("bookings")
      .update({
        car_id: carId,
        fulfillment_type: fulfillment,
        delivery_address: str(formData, "delivery_address") || null,
        start_date: startDate,
        end_date: endDate,
        pickup_time: pickupTime,
        return_time: returnTime,
        total_price: resolvedFinalTotal,
        down_payment: money(formData, "down_payment"),
        primary_id_path: paths.primary || null,
        secondary_id_path: paths.secondary || null,
        proof_billing_path: paths.billing || null,
        proof_payment_path: paths.payment || null,
        last_action_by: session.userId,
        last_action_at: new Date().toISOString(),
        last_action_type: "Edited",
      })
      .eq("id", bookingId);

    if (error) {
      const isConflict =
        error.code === "23P01" ||
        error.message?.includes("Double-booking prevented") ||
        error.message?.includes("already reserved");
      flashRedirect(
        home,
        "error",
        isConflict
          ? "This vehicle is already booked or unavailable during selected dates."
          : `Failed to update reservation: ${error.message}`,
      );
    }
  } finally {
    releaseLock();
  }

  const oldPickupTime = timeValue(old.pickup_time ?? "");
  const oldReturnTime = timeValue(old.return_time ?? "");
  const scheduleChanged =
    old.start_date !== startDate ||
    old.end_date !== endDate ||
    (old.pickup_time ?? "") !== pickupTime ||
    (old.return_time ?? "") !== returnTime;
  const operatorScheduleChanged =
    old.start_date !== startDate ||
    old.end_date !== endDate ||
    oldPickupTime !== pickupTime ||
    oldReturnTime !== returnTime;
  const vehicleChanged = Boolean(old.car_id && old.car_id !== carId);
  const shouldNotifyOperatorReschedule =
    operatorScheduleChanged && isActiveOrConfirmedStatus(old.status);

  if (scheduleChanged || vehicleChanged || shouldNotifyOperatorReschedule) {
    const previousSchedule = `${old.start_date} ${oldPickupTime} – ${old.end_date} ${oldReturnTime}`;

    after(async () => {
      try {
        const [newCarInfo, prevCarInfo, contact] = await Promise.all([
          prefetchedNewCar
            ? Promise.resolve(prefetchedNewCar)
            : carId
              ? carPricing(carId)
              : Promise.resolve(null),
          vehicleChanged && old.car_id ? carPricing(old.car_id) : Promise.resolve(null),
          bookingContact(bookingId, db),
        ]);
        const carName = newCarInfo
          ? `${newCarInfo.brand ?? ""} ${newCarInfo.model ?? ""}`.trim() || "Vehicle"
          : "Vehicle";
        const previousCarName = prevCarInfo
          ? `${prevCarInfo.brand ?? ""} ${prevCarInfo.model ?? ""}`.trim() || undefined
          : undefined;
        const changes: string[] = [];
        if (vehicleChanged) changes.push(`Vehicle changed to ${carName}`);
        if (scheduleChanged) {
          changes.push(`Schedule updated to ${startDate} ${pickupTime} – ${endDate} ${returnTime}`);
        }

        await Promise.allSettled([
          contact.email && (scheduleChanged || vehicleChanged)
            ? queueEmail({
                type: "booking_updated",
                email: contact.email,
                data: {
                  name: contact.name,
                  bookingId,
                  carName,
                  previousCarName,
                  startDate,
                  endDate,
                  pickupTime,
                  returnTime,
                  fulfillmentType: fulfillment,
                  totalPrice: resolvedFinalTotal,
                  changeSummary: changes.join("; "),
                },
              })
            : Promise.resolve(),
          shouldNotifyOperatorReschedule
            ? notifyCarOperatorOfBookingEvent({
                bookingId,
                carId,
                stage: "rescheduled",
                customerName: contact.name,
                pickupDate: startDate,
                pickupTime,
                returnDate: endDate,
                returnTime,
                fulfillmentType: fulfillment,
                previousSchedule,
                changeSummary: changes.join("; ") || null,
                supabase: db,
              })
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error("[updateReservationAction] notification email error:", err);
      }
    });
  }

  refreshBookingViews({
    bookingType: source === "manual" ? "manual" : "online",
    includeAvailability: scheduleChanged || vehicleChanged,
    includeFinancials: resolvedFinalTotal !== Number(old.total_price ?? 0),
  });
  flashRedirect(home, "success", "Reservation details updated successfully!");
}

export type AvailableVehicleOption = {
  id: number;
  brand: string | null;
  model: string | null;
  plate_number: string | null;
  type: string | null;
  price_10_hours: number | null;
  price_12_hours: number | null;
  price_24_hours: number | null;
  ext_price_1_6: number | null;
  ext_price_7_10: number | null;
  ext_price_11_12: number | null;
  ext_price_13_24: number | null;
};

export async function getAvailableVehiclesAction(options: {
  startDate: string;
  endDate: string;
  pickupTime?: string;
  returnTime?: string;
  excludeBookingId?: number;
  branchId?: number | null;
}): Promise<AvailableVehicleOption[]> {
  const session = await requireRole("admin", "staff", "operator");
  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  let query = db
    .from("cars")
    .select(
      "id, brand, model, plate_number, type, price_10_hours, price_12_hours, price_24_hours, ext_price_1_6, ext_price_7_10, ext_price_11_12, ext_price_13_24",
    )
    .neq("status", "Maintenance")
    .order("brand", { ascending: true });

  const scopedBranch = session.role === "staff" ? session.branchId : options.branchId;
  if (scopedBranch) {
    query = query.eq("branch_id", scopedBranch);
  }

  const { data: cars, error: carError } = await query;
  if (carError || !cars || cars.length === 0) return [];

  if (!options.startDate || !options.endDate) {
    return cars as AvailableVehicleOption[];
  }

  const carIds = cars.map((c) => c.id);

  let bookingQuery = db
    .from("bookings")
    .select("id, car_id, start_date, end_date, pickup_time, return_time")
    .in("car_id", carIds)
    .in("status", OPEN_BOOKING_STATUSES);

  if (options.excludeBookingId) {
    bookingQuery = bookingQuery.neq("id", options.excludeBookingId);
  }

  const [bookingRes, schedRes] = await Promise.all([
    bookingQuery,
    db
      .from("car_schedules")
      .select("id, car_id, start_date, end_date, start_time, end_time")
      .in("car_id", carIds),
  ]);

  const reqStart = wallClockTimestamp(options.startDate, options.pickupTime ?? "00:00:00");
  const reqEnd = wallClockTimestamp(options.endDate, options.returnTime ?? "23:59:59");

  const conflictedCarIds = new Set<number>();

  for (const b of (bookingRes.data ?? []) as {
    car_id: number | null;
    start_date: string;
    end_date: string;
    pickup_time: string | null;
    return_time: string | null;
  }[]) {
    if (!b.car_id || !b.start_date || !b.end_date) continue;
    const bStart = wallClockTimestamp(b.start_date, b.pickup_time ?? "00:00:00");
    const bEnd = wallClockTimestamp(b.end_date, b.return_time ?? "23:59:59");
    if (reqStart < bEnd && reqEnd > bStart) {
      conflictedCarIds.add(b.car_id);
    }
  }

  for (const s of (schedRes.data ?? []) as {
    car_id: number | null;
    start_date: string;
    end_date: string;
    start_time?: string | null;
    end_time?: string | null;
  }[]) {
    if (!s.car_id || !s.start_date || !s.end_date) continue;
    const sStart = wallClockTimestamp(s.start_date, s.start_time ?? "00:00:00");
    const sEnd = wallClockTimestamp(s.end_date, s.end_time ?? "23:59:59");
    if (reqStart < sEnd && reqEnd > sStart) {
      conflictedCarIds.add(s.car_id);
    }
  }

  return (cars as AvailableVehicleOption[]).filter((c) => !conflictedCarIds.has(c.id));
}

/* ------------------------------------------------------------------ */
/* 5. Settlement                                                       */
/* ------------------------------------------------------------------ */

export async function savePaymentAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const home =
    session.role === "staff" ? "/staff/staff_settlements" : "/admin/settlements";

  if (!bookingId) flashRedirect(home, "error", "Invalid booking.");

  const rent = money(formData, "daily_rent");
  const wash = money(formData, "carwash");
  const ext = money(formData, "extension_fee");
  const delivery = money(formData, "delivery_fee");
  const jerDelivery = money(formData, "jer_delivery_fee");
  const pickup = money(formData, "pickup_fee");
  const jerPickup = money(formData, "jer_pickup_fee");
  const fuel = money(formData, "fuel");
  const driver = money(formData, "driver_fee");
  const damage = money(formData, "damage_fee");
  const agent = money(formData, "agent_fee");
  const others = money(formData, "others");

  const totalGross =
    rent + ext + delivery + pickup + damage + others + wash + fuel + driver;
  const totalNet = totalGross - jerDelivery - jerPickup - agent;

  const supabase = await getSupabase();

  const { data: bookingData } = await supabase
    .from("bookings")
    .select(
      `
      id, car_id, branch_id, start_date, end_date, pickup_time, return_time,
      cars!bookings_car_id_fkey (
        id, user_id,
        operator_10_hours, operator_12_hours, operator_24_hours,
        users!cars_user_id_fkey ( role )
      )
    `,
    )
    .eq("id", bookingId)
    .maybeSingle();

  const booking = bookingData as
    | {
        id: number;
        car_id: number | null;
        branch_id: number | null;
        start_date: string;
        end_date: string;
        pickup_time: string | null;
        return_time: string | null;
        cars: {
          id: number;
          user_id: number | null;
          operator_10_hours: number | null;
          operator_12_hours: number | null;
          operator_24_hours: number | null;
          users: { role: string } | { role: string }[] | null;
        } | null;
      }
    | null;

  if (!booking) flashRedirect(home, "error", "Booking not found.");

  assertBranchAccess(session, booking.branch_id, home);

  let operatorShare = 0;
  const car = booking.cars;
  const owner = Array.isArray(car?.users) ? car?.users[0] : car?.users;

  if (car && owner?.role === "operator") {
    const startTs = wallClockTimestamp(
      booking.start_date,
      booking.pickup_time ?? "00:00:00",
    );
    const endTs = wallClockTimestamp(
      booking.end_date,
      booking.return_time ?? "00:00:00",
    );

    if (endTs > startTs) {
      const hours = (endTs - startTs) / 3_600_000;
      operatorShare = computeOperatorShare(hours, {
        operator_10_hours: Number(car.operator_10_hours ?? 0),
        operator_12_hours: Number(car.operator_12_hours ?? 0),
        operator_24_hours: Number(car.operator_24_hours ?? 0),
      });
    }
  }

  operatorShare = Math.round(operatorShare * 100) / 100;

  // Re-settlement: the legacy handler deletes the previous row first.
  await supabase.from("booking_payments").delete().eq("booking_id", bookingId);

  const { error } = await supabase.from("booking_payments").insert({
    booking_id: bookingId,
    daily_rent: rent,
    carwash: wash,
    extension_fee: ext,
    delivery_fee: delivery,
    jer_delivery_fee: jerDelivery,
    pickup_fee: pickup,
    jer_pickup_fee: jerPickup,
    fuel,
    driver_fee: driver,
    damage_fee: damage,
    agent_fee: agent,
    others,
    total_gross: totalGross,
    total_net: totalNet,
    operator_share: operatorShare,
    remarks: str(formData, "remarks") || null,
    settled_by: session.userId,
    settled_at: new Date().toISOString(),
  });

  if (error) flashRedirect(home, "error", `Insert failed: ${error.message}`);

  let message = `Payment recorded successfully! Gross: ${totalGross.toFixed(2)} | Net: ${totalNet.toFixed(2)}`;
  if (operatorShare > 0) {
    message += ` | Operator owed: ${operatorShare.toFixed(2)}`;
  }

  revalidatePath("/admin/settlements");
  revalidatePath("/staff/staff_settlements");
  revalidatePath("/admin/financials");
  revalidatePath("/staff/staff_gross");
  revalidatePath("/admin/operator_revenue");
  revalidatePath("/admin/remittance");
  revalidatePath("/operator/revenue");
  revalidatePath("/shared/booking_details");

  flashRedirect(home, "success", message);
}

export async function resetSettlementAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const home =
    session.role === "staff" ? "/staff/staff_settlements" : "/admin/settlements";

  if (!bookingId) flashRedirect(home, "error", "Invalid booking ID.");

  const supabase = await getSupabase();

  if (session.role === "staff") {
    // Staff may only reset settlements inside their own branch.
    const { data } = await supabase
      .from("bookings")
      .select("id, branch_id")
      .eq("id", bookingId)
      .maybeSingle();

    const row = data as { id: number; branch_id: number | null } | null;

    if (!row || row.branch_id !== session.branchId) {
      flashRedirect(home, "error", "Booking not found or access denied.");
    }
  }

  const { error } = await supabase
    .from("booking_payments")
    .delete()
    .eq("booking_id", bookingId);

  if (error) flashRedirect(home, "error", `Reset failed: ${error.message}`);

  revalidatePath("/admin/settlements");
  revalidatePath("/staff/staff_settlements");

  flashRedirect(home, "success", "Settlement reset successfully. The booking is pending settlement again.");
}

/* ------------------------------------------------------------------ */
/* 6. Customer remarks / photos                                        */
/* ------------------------------------------------------------------ */

async function assertBookingAccess(bookingId: number) {
  const session = await getSession();
  if (!session) return false;

  const supabase = await getSupabase();
  const { data } = await supabase.rpc("user_can_access_booking", {
    p_booking_id: bookingId,
  });

  return data === true;
}

export async function addCustomerInfoAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const back = `/shared/booking_details?id=${bookingId}`;

  if (!bookingId || !(await assertBookingAccess(bookingId))) {
    flashRedirect("/shared/booking_details", "error", "Booking not found or access denied.");
  }

  const supabase = await getSupabase();
  const remark = str(formData, "new_remark");

  if (remark) {
    await supabase.from("booking_remarks").insert({
      booking_id: bookingId,
      created_by: session.userId,
      remark,
    });
  }

  const photos = formData.getAll("customer_photos").filter(
    (value): value is File => value instanceof File && value.size > 0,
  );

  for (const photo of photos) {
    const fileName = buildFileName(`customer_${bookingId}`, photo);
    const result = await uploadFile(supabase, {
      bucket: BUCKETS.bookingPhotos,
      fileName,
      file: photo,
    });

    if (result.ok) {
      await supabase.from("booking_photos").insert({
        booking_id: bookingId,
        file_name: fileName,
      });
    }
  }

  revalidatePath("/shared/booking_details");
  flashRedirect(back, "success", "Customer information saved.");
}

export async function deleteBookingItemAction(formData: FormData) {
  await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const type = str(formData, "type");
  const back = `/shared/booking_details?id=${bookingId}`;

  if (!bookingId || !(await assertBookingAccess(bookingId))) {
    flashRedirect("/shared/booking_details", "error", "Booking not found or access denied.");
  }

  const supabase = await getSupabase();

  if (type === "photo") {
    const photoId = int(formData, "photo_id");
    const fileName = str(formData, "file_name");

    await supabase
      .from("booking_photos")
      .delete()
      .eq("id", photoId)
      .eq("booking_id", bookingId);

    if (fileName) {
      await removeFile(supabase, BUCKETS.bookingPhotos, bookingPhotoKey(fileName));
    }
  }

  if (type === "remark") {
    const remarkId = int(formData, "remark_id");
    await supabase
      .from("booking_remarks")
      .delete()
      .eq("id", remarkId)
      .eq("booking_id", bookingId);
  }

  revalidatePath("/shared/booking_details");
  flashRedirect(back, "success", "Item deleted.");
}

/* ------------------------------------------------------------------ */
/* 6a-2. Hard delete booking (admin only)                             */
/* ------------------------------------------------------------------ */

export async function deleteBookingAction(formData: FormData) {
  await requireRole("admin");

  const bookingId = int(formData, "booking_id");
  const redirectTo = str(formData, "redirect_to", "/admin/bookings_online");

  if (!bookingId) {
    flashRedirect(redirectTo, "error", "Invalid booking ID.");
  }

  const supabase = getAdminClient() ?? (await getSupabase());

  // 1. Fetch booking to verify existence and check linked car
  const { data: booking, error: fetchErr } = await supabase
    .from("bookings")
    .select("id, car_id, status, booking_type, primary_id_path, secondary_id_path, proof_billing_path, proof_payment_path")
    .eq("id", bookingId)
    .maybeSingle();

  if (fetchErr || !booking) {
    flashRedirect(redirectTo, "error", "Booking not found or already deleted.");
  }

  // 2. Snapshot photo filenames before cascading delete, then hard delete row first
  const { data: photos } = await supabase
    .from("booking_photos")
    .select("file_name")
    .eq("booking_id", bookingId);

  // 3. Hard delete row from bookings table (cascades to payments, photos, remarks)
  const { error: deleteErr } = await supabase
    .from("bookings")
    .delete()
    .eq("id", bookingId);

  if (deleteErr) {
    console.error("[deleteBookingAction] Failed to delete booking:", deleteErr);
    flashRedirect(redirectTo, "error", `Failed to delete booking: ${deleteErr.message}`);
  }

  // 4. Release vehicle back to Available if no other active trip holds it
  if (booking.car_id) {
    try {
      await syncCarStatusForBookingChange(supabase, booking.car_id, "Available");
    } catch (err) {
      console.error("[deleteBookingAction] Car status check error:", err);
    }
  }

  // 5. Cleanup storage photos & verification uploads asynchronously after row deletion succeeds
  after(async () => {
    try {
      const removals: Promise<unknown>[] = [];
      if (photos && photos.length > 0) {
        for (const p of photos) {
          if (p.file_name) {
            removals.push(removeFile(supabase, BUCKETS.bookingPhotos, bookingPhotoKey(p.file_name)));
          }
        }
      }
      const docPaths = [
        booking.primary_id_path,
        booking.secondary_id_path,
        booking.proof_billing_path,
        booking.proof_payment_path,
      ].filter(Boolean) as string[];
      for (const docPath of docPaths) {
        removals.push(removeFile(supabase, BUCKETS.bookingUploads, docPath));
      }
      if (removals.length > 0) {
        await Promise.allSettled(removals);
      }
    } catch (err) {
      console.error("[deleteBookingAction] Storage cleanup error:", err);
    }
  });

  // 6. Revalidate cache
  refreshBookingViews({
    bookingType: booking.booking_type === "manual" ? "manual" : "online",
    includeAvailability: true,
    includeFinancials: true,
  });

  const destination =
    redirectTo === "/shared/booking_details" || redirectTo.startsWith("/shared/booking_details")
      ? booking.booking_type === "manual"
        ? "/admin/bookings_manual"
        : "/admin/bookings_online"
      : redirectTo;

  flashRedirect(destination, "success", `Booking #BK-${bookingId} was permanently deleted.`);
}

/* ------------------------------------------------------------------ */
/* 6b. Pay remaining balance (staff / admin)                           */
/* ------------------------------------------------------------------ */

export async function payRemainingBalanceAction(formData: FormData) {
  const session = await requireRole("admin", "staff");

  const bookingId = int(formData, "booking_id");
  const back = `/shared/booking_details?id=${bookingId}`;

  if (!bookingId) {
    flashRedirect("/shared/calendar", "error", "Invalid booking.");
  }

  const supabase = await getSupabase();
  const { data: bookingData } = await supabase
    .from("bookings")
    .select("id, branch_id, total_price, down_payment, proof_payment_path")
    .eq("id", bookingId)
    .maybeSingle();

  const booking = bookingData as {
    id: number;
    branch_id: number | null;
    total_price: number | null;
    down_payment: number | null;
    proof_payment_path: string | null;
  } | null;

  if (!booking) {
    flashRedirect(back, "error", "Booking not found.");
  }

  assertBranchAccess(session, booking.branch_id, back);

  const amount = money(formData, "amount");
  const method = str(formData, "payment_method", "Cash");
  const reference = str(formData, "reference_number");
  const notes = str(formData, "notes");

  if (amount <= 0) {
    flashRedirect(back, "error", "Payment amount must be greater than zero.");
  }

  const currentBal = Number(booking.total_price ?? 0);
  const currentPaid = Number(booking.down_payment ?? 0);

  const newBalance = Math.max(0, currentBal - amount);
  const newDownPayment = currentPaid + amount;

  // Handle optional receipt upload
  const receiptFile = file(formData, "receipt_photo");
  let newReceiptPath = booking.proof_payment_path;

  if (receiptFile) {
    const fileName = buildFileName(`payment_bal_${bookingId}`, receiptFile);
    const result = await uploadFile(supabase, {
      bucket: BUCKETS.bookingUploads,
      folder: `booking_${bookingId}`,
      fileName,
      file: receiptFile,
    });
    if (result.ok) {
      newReceiptPath = `booking_${bookingId}/${fileName}`;
    }
  }

  // Update booking balance
  const { error } = await supabase
    .from("bookings")
    .update({
      total_price: newBalance,
      down_payment: newDownPayment,
      proof_payment_path: newReceiptPath,
      last_action_by: session.userId,
      last_action_at: new Date().toISOString(),
      last_action_type: "Payment Recorded",
    })
    .eq("id", bookingId);

  if (error) {
    flashRedirect(back, "error", `Payment update failed: ${error.message}`);
  }

  // Insert remark log
  const refText = reference ? ` (Ref: ${reference})` : "";
  const notesText = notes ? ` — Notes: ${notes}` : "";
  const remarkText = `Payment received: ₱${amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} via ${method}${refText}${notesText}. Remaining balance: ₱${newBalance.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`;

  await supabase.from("booking_remarks").insert({
    booking_id: bookingId,
    created_by: session.userId,
    remark: remarkText,
  });

  const dbForAfter = getAdminClient() ?? supabase;
  const dashboardUrl = `${resolveAppUrl()}/user/mybookings`;
  after(async () => {
    try {
      const contact = await bookingContact(bookingId, dbForAfter);
      if (contact.email) {
        await queueEmail({
          type: "payment_received",
          email: contact.email,
          data: {
            name: contact.name,
            bookingId,
            amount,
            paymentMethod: method,
            referenceNumber: reference || null,
            remainingBalance: newBalance,
            notes: notes || null,
            dashboardUrl,
          },
        });
      }
    } catch (err) {
      console.error("[payRemainingBalanceAction] payment_received email error:", err);
    }
  });

  refreshBookingViews({
    bookingType: "all",
    includeAvailability: false,
    includeFinancials: true,
  });
  flashRedirect(
    back,
    "success",
    `Payment of ₱${amount.toFixed(2)} recorded successfully! Remaining balance: ₱${newBalance.toFixed(2)}.`,
  );
}

/* ------------------------------------------------------------------ */
/* 6c. Manual additional fees (staff / admin)                          */
/* ------------------------------------------------------------------ */

const ADDITIONAL_FEE_KEYS = [
  "carwash_fee",
  "delivery_fee",
  "pickup_fee",
  "fuel_charge",
  "driver_fee",
  "damage_fee",
] as const;

export async function updateBookingFeesAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "staff")) {
    return { error: "Unauthorized: Only administrators and staff can update booking fees." };
  }

  const bookingId = int(formData, "booking_id");
  if (!bookingId || bookingId <= 0) {
    return { error: "Invalid booking ID." };
  }

  const parsedFees: Record<(typeof ADDITIONAL_FEE_KEYS)[number], number> = {
    carwash_fee: 0,
    delivery_fee: 0,
    pickup_fee: 0,
    fuel_charge: 0,
    driver_fee: 0,
    damage_fee: 0,
  };

  for (const key of ADDITIONAL_FEE_KEYS) {
    const raw = str(formData, key).replace(/,/g, "");
    if (!raw) {
      parsedFees[key] = 0;
      continue;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      return { error: "All fee amounts must be valid non-negative numbers." };
    }
    if (num > 1_000_000) {
      return { error: "Fee amount cannot exceed ₱1,000,000.00." };
    }
    parsedFees[key] = Math.round(num * 100) / 100;
  }

  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const { data: bookingData, error: fetchErr } = await db
    .from("bookings")
    .select(
      "id, branch_id, total_price, carwash_fee, delivery_fee, pickup_fee, fuel_charge, driver_fee, damage_fee",
    )
    .eq("id", bookingId)
    .maybeSingle();

  if (fetchErr || !bookingData) {
    if (fetchErr) {
      const missingCol =
        fetchErr.code === "PGRST204" ||
        fetchErr.code === "42703" ||
        /could not find .* column|column .* does not exist/i.test(
          fetchErr.message ?? "",
        );
      if (missingCol) {
        return {
          error:
            "Additional fee columns are not yet in the database. Please ask an admin to apply migration 20260101002900_booking_additional_fees.sql.",
        };
      }
    }
    return {
      error: fetchErr
        ? `Failed to load booking: ${fetchErr.message}`
        : "Booking not found.",
    };
  }

  const booking = bookingData as {
    id: number;
    branch_id: number | null;
    total_price: number | null;
    carwash_fee?: number | null;
    delivery_fee?: number | null;
    pickup_fee?: number | null;
    fuel_charge?: number | null;
    driver_fee?: number | null;
    damage_fee?: number | null;
  };

  if (
    session.role === "staff" &&
    (!session.branchId || booking.branch_id !== session.branchId)
  ) {
    return { error: "Unauthorized: Booking belongs to a different branch." };
  }

  const existingTotal = Number(booking.total_price ?? 0);
  const existingAdditionalFees =
    Number(booking.carwash_fee ?? 0) +
    Number(booking.delivery_fee ?? 0) +
    Number(booking.pickup_fee ?? 0) +
    Number(booking.fuel_charge ?? 0) +
    Number(booking.driver_fee ?? 0) +
    Number(booking.damage_fee ?? 0);

  const newAdditionalFees =
    parsedFees.carwash_fee +
    parsedFees.delivery_fee +
    parsedFees.pickup_fee +
    parsedFees.fuel_charge +
    parsedFees.driver_fee +
    parsedFees.damage_fee;

  const baseWithoutFees = existingTotal - existingAdditionalFees;
  const newTotalPrice =
    Math.round(Math.max(0, baseWithoutFees + newAdditionalFees) * 100) / 100;

  const { error: updateErr } = await db
    .from("bookings")
    .update({
      carwash_fee: parsedFees.carwash_fee,
      delivery_fee: parsedFees.delivery_fee,
      pickup_fee: parsedFees.pickup_fee,
      fuel_charge: parsedFees.fuel_charge,
      driver_fee: parsedFees.driver_fee,
      damage_fee: parsedFees.damage_fee,
      total_price: newTotalPrice,
      last_action_by: session.userId,
      last_action_at: new Date().toISOString(),
      last_action_type: "Fees Updated",
    })
    .eq("id", bookingId);

  if (updateErr) {
    const missingCol =
      updateErr.code === "PGRST204" ||
      updateErr.code === "42703" ||
      /could not find .* column|column .* does not exist/i.test(
        updateErr.message ?? "",
      );

    if (missingCol) {
      return {
        error:
          "Additional fee columns are not yet in the database. Please ask an admin to apply migration 20260101002900_booking_additional_fees.sql.",
      };
    }

    return { error: `Failed to save additional fees: ${updateErr.message}` };
  }

  revalidatePath("/shared/booking_details");
  revalidatePath("/admin/bookings_online");
  revalidatePath("/admin/bookings_manual");
  revalidatePath("/staff/bookings");
  revalidatePath("/staff/bookings_manual");
  revalidatePath("/admin/settlements");
  revalidatePath("/staff/staff_settlements");
  revalidatePath("/admin/financials");
  revalidatePath("/user/mybookings");

  return { success: "Additional fees saved and payment breakdown updated." };
}

/* ------------------------------------------------------------------ */
/* 7. Online booking (customer)                                        */
/* ------------------------------------------------------------------ */

export async function createBookingAction(formData: FormData) {
  const session = await getSession();
  const supabase = await getSupabase();
  const db = getAdminClient() ?? supabase;

  const carId = parseVehicleId(formData);
  const startDate = str(formData, "start_date");
  const endDate = str(formData, "end_date");
  const pickupTime = timeValue(str(formData, "pickup_time"));
  const returnTime = timeValue(str(formData, "return_time"));

  const back = carId ? `/user/cars?car=${carId}` : "/user/cars";

  // Section 4/8: Only logged-in customers with VERIFIED / APPROVED account status can book online
  if (!session) {
    flashRedirect(
      "/login",
      "error",
      "Please sign in with a verified InstaCar account to book a vehicle.",
    );
  }

  if (!carId || !startDate || !endDate) {
    flashRedirect(back, "error", "Invalid request.");
  }

  if (formData.has("agree_terms") && str(formData, "agree_terms") !== "1") {
    flashRedirect(
      back,
      "error",
      "Please confirm the Customer Agreement and Terms & Conditions before submitting your booking.",
    );
  }

  const hours =
    (wallClockTimestamp(endDate, returnTime) -
      wallClockTimestamp(startDate, pickupTime)) /
    3_600_000;

  if (hours <= 0) {
    flashRedirect(
      back,
      "error",
      "Return date and time must be later than the pick-up date and time.",
    );
  }

  const effectiveUserId = session.userId;

  const [{ data: userStatusRow }, car, overlap] = await Promise.all([
    db
      .from("users")
      .select(
        "name, email, account_status, id_verified, primary_id_url, secondary_id_url, proof_of_billing_url",
      )
      .eq("id", session.userId)
      .maybeSingle(),
    carPricing(carId),
    hasOverlap({
      carId,
      start: startDate,
      end: endDate,
      pickupTime,
      returnTime,
    }),
  ]);

  const uStatus = userStatusRow as {
    name?: string | null;
    email?: string | null;
    account_status?: string | null;
    id_verified?: boolean | null;
    primary_id_url?: string | null;
    secondary_id_url?: string | null;
    proof_of_billing_url?: string | null;
  } | null;

  const isApprovedAccount =
    session.role !== "user" ||
    uStatus?.account_status === "APPROVED" ||
    (uStatus?.account_status !== "REJECTED" && Boolean(uStatus?.id_verified));

  if (!isApprovedAccount) {
    flashRedirect(
      "/user/profile?tab=documents",
      "error",
      uStatus?.account_status === "REJECTED"
        ? "Your account verification requires attention. Please update your documents before booking."
        : "Your account is still PENDING VERIFICATION. You cannot book a vehicle until InstaCar approves your IDs. For faster verification, contact 0991 590 7335 / 0917 554 0394.",
    );
  }

  if (!car) flashRedirect(back, "error", "Vehicle not found.");

  if (overlap) {
    flashRedirect(
      back,
      "error",
      "This vehicle is already booked or unavailable during your selected time slot.",
    );
  }

  const totalPrice = priceFor(car, hours);

  const folderName = (uStatus?.name ?? session.name ?? `user_${effectiveUserId}`)
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  const folder = `${folderName}_${effectiveUserId}`;

  const upload = async (field: string, prefix: string) => {
    const fileValue = file(formData, field);
    if (!fileValue) return "";

    const fileName = buildFileName(prefix, fileValue);
    const result = await uploadFile(db, {
      bucket: BUCKETS.bookingUploads,
      folder,
      fileName,
      file: fileValue,
    });

    return result.ok ? `${folder}/${fileName}` : "";
  };

  // Approved customers do not re-upload IDs or Proof of Billing; reuse verified profile documents.
  const [uploadedPrimary, uploadedSecondary, uploadedBilling, proofPayment] =
    await Promise.all([
      upload("primary_id", "primary"),
      upload("secondary_id", "secondary"),
      upload("proof_of_billing", "billing"),
      upload("proof_of_payment", "payment"),
    ]);

  const primaryId =
    uploadedPrimary ||
    str(formData, "existing_primary_id") ||
    uStatus?.primary_id_url ||
    "";

  const secondaryId =
    uploadedSecondary ||
    str(formData, "existing_secondary_id") ||
    uStatus?.secondary_id_url ||
    "";

  const proofBilling =
    uploadedBilling ||
    str(formData, "existing_proof_of_billing") ||
    uStatus?.proof_of_billing_url ||
    "";

  if (!proofPayment) {
    flashRedirect(
      back,
      "error",
      "Proof of Downpayment is required before submitting your booking.",
    );
  }

  const fulfillment = fulfillmentValue(str(formData, "fulfillment_type", "pickup"));
  const deliveryAddressVal =
    fulfillment === "Delivery"
      ? str(formData, "delivery_address") || null
      : str(formData, "delivery_address") || "Instacar Car Rental Services, Pandac, Pavia, Iloilo";
  const returnAddressVal =
    str(formData, "return_delivery_address") ||
    str(formData, "return_address") ||
    null;

  let insertedBooking: { id: number } | null = null;
  const releaseLock = await bookingMutex.lock(`car:${carId}`);
  try {
    const raceOverlap = await hasOverlap({
      carId,
      start: startDate,
      end: endDate,
      pickupTime,
      returnTime,
    });
    if (raceOverlap) {
      flashRedirect(
        back,
        "error",
        "This vehicle was just reserved by another customer for the selected dates. Please select another vehicle or different dates.",
      );
    }

    const { data, error } = await db
      .from("bookings")
      .insert({
        user_id: effectiveUserId,
        created_by: effectiveUserId,
        car_id: carId,
        branch_id: car.branch_id,
        start_date: startDate,
        end_date: endDate,
        pickup_time: pickupTime,
        return_time: returnTime,
        total_price: totalPrice,
        discount_price: 0,
        down_payment: 0,
        status: "Pending",
        payment_verification_status: "PENDING_VERIFICATION",
        terms_accepted: true,
        terms_accepted_at: new Date().toISOString(),
        booking_type: "online",
        fulfillment_type: fulfillment,
        delivery_address: deliveryAddressVal,
        return_delivery_address: returnAddressVal,
        primary_id_path: primaryId || null,
        secondary_id_path: secondaryId || null,
        proof_billing_path: proofBilling || null,
        proof_payment_path: proofPayment,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      const isConflict =
        error.code === "23P01" ||
        error.message?.includes("Double-booking prevented") ||
        error.message?.includes("already reserved");
      flashRedirect(
        back,
        "error",
        isConflict
          ? "This vehicle was just reserved by another customer for the selected dates."
          : `Database Error: ${error.message}`,
      );
    }
    insertedBooking = data as { id: number } | null;
  } finally {
    releaseLock();
  }

  const bookingId = (insertedBooking as { id: number } | null)?.id ?? 0;

  // Send automated "Booking Submitted (Pending Verification)" email & Admin/Operator alerts in background
  const carName = `${car.brand ?? ""} ${car.model ?? ""}`.trim() || "Vehicle";
  const customerEmail = uStatus?.email || session.email || null;
  const customerName = uStatus?.name || session.name || "Customer";
  const adminEmail = adminInbox();
  const adminUrl = `${resolveAppUrl()}/admin/bookings_online`;

  after(async () => {
    try {
      await Promise.allSettled([
        customerEmail
          ? queueEmail({
              type: "booking_pending_verification",
              email: customerEmail,
              data: {
                name: customerName,
                bookingId,
                carName,
                startDate,
                endDate,
                totalAmount: totalPrice,
              },
            })
          : Promise.resolve(),
        adminEmail
          ? queueEmail({
              type: "booking_admin_notification",
              email: adminEmail,
              data: {
                bookingId,
                customerName,
                customerEmail,
                customerPhone: null,
                carName,
                startDate,
                endDate,
                bookingType: "online",
                totalPrice,
                adminUrl,
              },
            })
          : Promise.resolve(),
        bookingId
          ? notifyCarOperatorOfBookingEvent({
              bookingId,
              carId,
              stage: "booked",
              customerName,
              pickupDate: startDate,
              pickupTime,
              returnDate: endDate,
              returnTime,
              fulfillmentType: fulfillment,
              supabase: db,
            })
          : Promise.resolve(),
      ]);
    } catch (err) {
      console.error("[createBookingAction] Failed to enqueue booking notifications:", err);
    }
  });

  refreshBookingViews({
    bookingType: "online",
    includeAvailability: true,
    includeDetails: false,
  });

  flashRedirect(
    "/user/mybookings",
    "success",
    "BOOKING SUBMITTED SUCCESSFULLY!\nYour booking and submitted requirements are currently under review. Please wait for our staff to verify your documents and payment and confirm your booking.\nFor faster confirmation, please contact us:\n0991 590 7335 / 0917 554 0394",
  );
}

/* ------------------------------------------------------------------ */
/* Guest-to-User Conversion Hook                                      */
/* ------------------------------------------------------------------ */

export async function linkGuestBookingToAccountAction(formData: FormData) {
  const bookingId = Number(formData.get("booking_id"));
  const email = str(formData, "email").toLowerCase().trim();
  const password = str(formData, "password");
  const confirmPassword = str(formData, "confirm_password");

  if (!email || !password) {
    flashRedirect("/", "error", "Email and password are required.");
  }

  if (password.length < 8) {
    flashRedirect(
      `/?guest_booking_id=${bookingId}&email=${encodeURIComponent(email)}&prompt_signup=1`,
      "error",
      "Password must be at least 8 characters long.",
    );
  }

  if (confirmPassword && password !== confirmPassword) {
    flashRedirect(
      `/?guest_booking_id=${bookingId}&email=${encodeURIComponent(email)}&prompt_signup=1`,
      "error",
      "Passwords do not match.",
    );
  }

  const db = getAdminClient() ?? (await getSupabase());
  const supabase = await getSupabase();

  // 1. Ensure this email is not already bound to an existing authenticated account
  const { data: existingProfile } = await db
    .from("users")
    .select("id, auth_id")
    .ilike("email", email)
    .maybeSingle();

  if (existingProfile?.auth_id) {
    flashRedirect(
      "/login",
      "error",
      "An account with this email already exists. Please sign in with your existing password or reset it.",
    );
  }

  // 2. Fetch booking to retrieve the documents the guest uploaded (only if owned by this guest profile)
  const { data: booking } =
    Number.isInteger(bookingId) && bookingId > 0 && existingProfile?.id
      ? await db
          .from("bookings")
          .select("id, user_id, primary_id_path, secondary_id_path, proof_billing_path")
          .eq("id", bookingId)
          .eq("user_id", existingProfile.id)
          .maybeSingle()
      : { data: null };

  // 3. Create a brand-new Supabase Auth user — never overwrite an existing user's password
  const { data: createdAuth, error: authErr } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (!createdAuth?.user) {
    const alreadyExists =
      authErr?.message?.toLowerCase().includes("already registered") ||
      authErr?.message?.toLowerCase().includes("already exists");
    if (alreadyExists) {
      flashRedirect(
        "/login",
        "error",
        "An account with this email already exists. Please sign in with your existing password or reset it.",
      );
    }
    flashRedirect(
      `/?guest_booking_id=${bookingId}&email=${encodeURIComponent(email)}&prompt_signup=1`,
      "error",
      `Could not create account: ${authErr?.message ?? "Unknown error"}`,
    );
  }

  const authUserId = createdAuth.user.id;

  // 4. Link documents ONLY to an unclaimed (auth_id IS NULL) public.users profile
  const docUpdates: Record<string, unknown> = {
    auth_id: authUserId,
  };
  if (booking?.primary_id_path) docUpdates.primary_id_url = booking.primary_id_path;
  if (booking?.secondary_id_path) docUpdates.secondary_id_url = booking.secondary_id_path;
  if (booking?.proof_billing_path) docUpdates.proof_of_billing_url = booking.proof_billing_path;

  if (existingProfile?.id) {
    await db
      .from("users")
      .update(docUpdates)
      .eq("id", existingProfile.id)
      .is("auth_id", null);
  } else {
    await db
      .from("users")
      .update(docUpdates)
      .ilike("email", email)
      .is("auth_id", null);
  }

  // 4. Sign in the new user to establish their session
  try {
    await supabase.auth.signInWithPassword({ email, password });
  } catch {}

  revalidatePath("/user/mybookings");
  revalidatePath("/user/profile");
  flashRedirect(
    "/user/mybookings",
    "success",
    "Account created! Your Driver's License and documents are saved for all future bookings.",
  );
}
