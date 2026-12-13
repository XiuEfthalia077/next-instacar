/**
 * Booking queries — the port of the SQL in
 *   car-rental/pages/staff/bookings.php
 *   car-rental/pages/admin/bookings_online.php
 *   car-rental/pages/admin/bookings_manual.php
 *   car-rental/pages/operator/bookings.php
 *   car-rental/pages/shared/booking_details.php
 *   car-rental/pages/shared/handlers/fetch_bookings.php
 */

import {
  applyBranch,
  branchFilter,
  fetchCount,
  fetchRows,
  fetchRowsWithCount,
  today,
} from "@/lib/data/scope";
import { bookingStatuses, OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { addDays, manilaToday } from "@/lib/datetime";
import { getBookingAttentionAlert, type BookingAttentionAlert } from "@/lib/alerts";
import { cleanSearchQuery } from "@/lib/security";
import type { AppSession, Booking, BookingStatus } from "@/lib/types";

export type BookingCar = {
  id: number;
  brand: string | null;
  model: string | null;
  plate_number: string | null;
  branch_id: number | null;
  user_id: number | null;
  status: string | null;
  type: string | null;
  image_path?: string | null;
  price_24_hours?: number | null;
  operator_10_hours?: number | null;
  operator_12_hours?: number | null;
  operator_24_hours?: number | null;
  users?: { id: number; name: string | null; role?: string | null } | null;
};

export type BookingCustomer = {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  id_verified?: boolean | null;
  primary_id_url?: string | null;
  secondary_id_url?: string | null;
  proof_of_billing_url?: string | null;
};

export type BookingBranch = {
  id: number;
  name: string;
};

export type BookingPaymentRow = {
  id: number;
  booking_id: number;
  daily_rent: number;
  carwash: number;
  extension_fee: number;
  delivery_fee: number;
  jer_delivery_fee: number;
  pickup_fee: number;
  jer_pickup_fee: number;
  fuel: number;
  driver_fee: number;
  damage_fee: number;
  agent_fee: number;
  others: number;
  total_gross: number;
  discount_amount: number;
  total_net: number;
  settled_by: number | null;
  settled_at: string | null;
  operator_share: number;
  remitted_amount: number;
  remittance_date: string | null;
  owner_balance: number;
  remarks: string | null;
  created_at: string | null;
};

/** A booking with the car, the customer and the branch attached. */
export type BookingRow = Booking & {
  cars: BookingCar | null;
  users: BookingCustomer | null;
  branches: BookingBranch | null;
};

const BOOKING_COLUMNS = `
  id, user_id, created_by, last_action_by, last_action_at, last_action_type,
  branch_id, guest_name, phone_number, gmail, primary_id_path, secondary_id_path,
  car_id, start_date, end_date, pickup_time, return_time, total_price, status,
  booking_type, fulfillment_type, delivery_address, return_delivery_address,
  created_at, discount_price, down_payment, extension_price, extension_hours,
  proof_billing_path, proof_payment_path, remarks, delivery_fee, pickup_fee,
  carwash_fee, fuel_charge, driver_fee, damage_fee
`;

const BOOKING_SELECT: string = `
  ${BOOKING_COLUMNS},
  cars!bookings_car_id_fkey (
    id, brand, model, plate_number, branch_id, user_id, status, type
  ),
  users!bookings_user_id_fkey ( id, name, email, phone, id_verified, primary_id_url, secondary_id_url, proof_of_billing_url ),
  branches!bookings_branch_id_fkey ( id, name )
`;

const DETAIL_BOOKING_SELECT: string = `
  ${BOOKING_COLUMNS},
  cars!bookings_car_id_fkey (
    id, brand, model, plate_number, branch_id, user_id, status, type,
    image_path, price_24_hours, operator_10_hours, operator_12_hours, operator_24_hours,
    users!cars_user_id_fkey ( id, name, role )
  ),
  users!bookings_user_id_fkey ( id, name, email, phone, id_verified, primary_id_url, secondary_id_url, proof_of_billing_url ),
  branches!bookings_branch_id_fkey ( id, name )
`;

const ATTENTION_BOOKING_SELECT: string = `
  id, booking_type, guest_name, phone_number, status, start_date, end_date, pickup_time, return_time,
  cars!bookings_car_id_fkey ( id, brand, model, plate_number ),
  users!bookings_user_id_fkey ( id, name, phone )
`;

export type BookingFilters = {
  status?: string | null;
  bookingType?: string | null;
  /** Free text over plate number, customer name and guest name. */
  search?: string | null;
  branchId?: number | null;
  carId?: number | null;
  /** Only bookings whose car belongs to this operator (operator pages). */
  carOwnerId?: number | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  perPage?: number;
};

function applyBranchScope<T extends { eq: (column: string, value: never) => T }>(
  query: T,
  session: AppSession,
  column = "branch_id",
): T {
  return applyBranch(query, branchFilter(session), column);
}

/**
 * Mirrors the legacy "auto-cancel cleaner" that ran at the top of
 * `pages/admin/bookings_online.php` and `pages/staff/bookings.php`:
 * every stale Pending online booking becomes Cancelled with the fixed ₱500
 * cancellation fee. Branch-scoped for staff, all branches for admin.
 *
 * Idempotent and safe to call on every render of the online list.
 */
export async function autoCancelStaleBookings(session: AppSession): Promise<number> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  const { data, error } = await supabase.rpc("auto_cancel_stale_bookings", {
    // The legacy admin cleaner was global; the staff cleaner was branch-scoped.
    p_branch_id: session.role === "admin" ? null : branchFilter(session),
  });

  if (error) return 0;
  return typeof data === "number" ? data : 0;
}

/**
 * Lists bookings with the same filters the legacy listing pages used.
 * The branch scope is always applied — an admin that is looking at a single
 * branch only sees that branch.
 */
export async function listBookings(
  session: AppSession,
  filters: BookingFilters = {},
): Promise<{ rows: BookingRow[]; count: number }> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const page = Math.max(1, filters.page ?? 1);
  const perPage = filters.perPage ?? 25;

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT, { count: "exact" })
    .order("id", { ascending: false });

  query = applyBranchScope(query, session);

  if (filters.status && filters.status !== "all") {
    const wanted = bookingStatuses([filters.status]);
    query = query.in("status", wanted);
  }

  if (filters.bookingType && filters.bookingType !== "all") {
    query = query.eq("booking_type", filters.bookingType);
  }

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.carId) {
    query = query.eq("car_id", filters.carId);
  }

  if (filters.from) {
    query = query.gte("start_date", filters.from);
  }

  if (filters.to) {
    query = query.lte("end_date", filters.to);
  }

  if (filters.search) {
    const clean = cleanSearchQuery(filters.search);
    if (clean) {
      const term = `%${clean}%`;
      const idNum = clean.replace(/^(?:bk-?|#)?(\d+)$/i, "$1");
      const isNumericId = /^\d+$/.test(idNum);

      const [{ data: matchedUsers }, { data: matchedCars }] = await Promise.all([
        supabase
          .from("users")
          .select("id")
          .or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term}`),
        supabase
          .from("cars")
          .select("id")
          .or(`brand.ilike.${term},model.ilike.${term},plate_number.ilike.${term}`),
      ]);
      const userIds = matchedUsers?.map((u) => u.id) ?? [];
      const carIds = matchedCars?.map((c) => c.id) ?? [];

      const orClauses: string[] = [
        `guest_name.ilike.${term}`,
        `gmail.ilike.${term}`,
        `phone_number.ilike.${term}`,
      ];

      if (isNumericId) {
        orClauses.push(`id.eq.${idNum}`);
      }
      if (userIds.length > 0) {
        orClauses.push(`user_id.in.(${userIds.join(",")})`);
      }
      if (carIds.length > 0) {
        orClauses.push(`car_id.in.(${carIds.join(",")})`);
      }

      query = query.or(orClauses.join(","));
    }
  }

  const { rows, count } = await fetchRowsWithCount<BookingRow>(
    query.range((page - 1) * perPage, page * perPage - 1),
  );

  return { rows, count };
}

/** One booking with every detail the detail page shows. */
export async function getBooking(
  session: AppSession,
  bookingId: number,
): Promise<{
  booking: BookingRow | null;
  payment: BookingPaymentRow | null;
  photos: { id: number; file_name: string; uploaded_at: string | null }[];
  remarks: { id: number; remark: string; created_at: string | null; created_by: number | null }[];
  reviews: { id: number; rating: number | null; review_text: string | null; review_title: string | null; status: string; admin_reply: string | null; created_at: string | null }[];
}> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const isOperator = session.role === "operator";

  // Strict RBAC: When an operator queries booking details, strip customer PII,
  // gross pricing, uploaded document paths, and internal admin/booking remarks
  // at the database query level so they never enter the payload.
  const OPERATOR_DETAIL_SELECT: string = `
    id, user_id, created_by, last_action_by, last_action_at, last_action_type,
    car_id, branch_id, start_date, end_date, pickup_time, return_time,
    status, booking_type, fulfillment_type, extension_hours, created_at,
    cars!bookings_car_id_fkey (
      id, brand, model, plate_number, branch_id, user_id, status, type,
      image_path, price_24_hours, operator_10_hours, operator_12_hours, operator_24_hours,
      users!cars_user_id_fkey ( id, name, role )
    ),
    users!bookings_user_id_fkey ( id, id_verified ),
    branches!bookings_branch_id_fkey ( id, name )
  `;

  const [bookings, payment, photos, remarks, reviews] = await Promise.all([
    fetchRows<BookingRow>(
      supabase
        .from("bookings")
        .select(isOperator ? OPERATOR_DETAIL_SELECT : DETAIL_BOOKING_SELECT)
        .eq("id", bookingId)
        .limit(1),
    ),
    fetchRows<BookingPaymentRow>(
      supabase
        .from("booking_payments")
        .select(
          isOperator
            ? "id, booking_id, operator_share, remitted_amount, remittance_date, owner_balance, created_at"
            : "id, booking_id, daily_rent, carwash, extension_fee, delivery_fee, jer_delivery_fee, pickup_fee, jer_pickup_fee, fuel, driver_fee, damage_fee, agent_fee, others, total_gross, discount_amount, total_net, settled_by, settled_at, operator_share, remitted_amount, remittance_date, owner_balance, remarks, created_at",
        )
        .eq("booking_id", bookingId)
        .limit(1),
    ),
    isOperator
      ? Promise.resolve<{ id: number; file_name: string; uploaded_at: string | null }[]>([])
      : fetchRows<{ id: number; file_name: string; uploaded_at: string | null }>(
          supabase
            .from("booking_photos")
            .select("id, file_name, uploaded_at")
            .eq("booking_id", bookingId)
            .order("id", { ascending: true }),
        ),
    isOperator
      ? Promise.resolve<{ id: number; remark: string; created_at: string | null; created_by: number | null }[]>([])
      : fetchRows<{
          id: number;
          remark: string;
          created_at: string | null;
          created_by: number | null;
        }>(
          supabase
            .from("booking_remarks")
            .select("id, remark, created_at, created_by")
            .eq("booking_id", bookingId)
            .order("id", { ascending: true }),
        ),
    fetchRows<{
      id: number;
      rating: number | null;
      review_text: string | null;
      review_title: string | null;
      status: string;
      admin_reply: string | null;
      created_at: string | null;
    }>(
      supabase
        .from("reviews")
        .select("id, rating, review_text, review_title, status, admin_reply, created_at")
        .eq("booking_id", bookingId)
        .order("id", { ascending: true }),
    ),
  ]);

  const rawBooking = bookings[0] ?? null;
  if (!rawBooking) {
    return { booking: null, payment: null, photos: [], remarks: [], reviews: [] };
  }

  // Explicitly redact any omitted/sensitive fields for operator responses
  const booking: BookingRow = isOperator
    ? {
        ...rawBooking,
        guest_name: null,
        phone_number: null,
        gmail: null,
        delivery_address: null,
        return_delivery_address: null,
        primary_id_path: null,
        secondary_id_path: null,
        proof_billing_path: null,
        proof_payment_path: null,
        total_price: 0,
        discount_price: 0,
        down_payment: 0,
        extension_price: 0,
        delivery_fee: 0,
        pickup_fee: 0,
        remarks: null,
        users: rawBooking.users
          ? {
              id: rawBooking.users.id,
              name: null,
              email: null,
              phone: null,
              id_verified: rawBooking.users.id_verified ?? false,
            }
          : null,
      }
    : rawBooking;

  return {
    booking,
    payment: payment[0] ?? null,
    photos,
    remarks,
    reviews,
  };
}

/** Dashboard counters (legacy staff/operator/admin dashboard queries). */
export async function bookingCounters(session: AppSession) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);
  const day = today();

  const scopedBase = branch === null
    ? supabase.from("bookings").select("id", { count: "exact", head: true })
    : supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("branch_id", branch);

  const [pickupsToday, returnsToday, pending, activeRentals, total, completed] =
    await Promise.all([
      fetchCount(
        scopedBase
          .eq("start_date", day)
          .in("status", OPEN_BOOKING_STATUSES),
      ),
      fetchCount(
        scopedBase.eq("end_date", day).in("status", OPEN_BOOKING_STATUSES),
      ),
      fetchCount(scopedBase.eq("status", "Pending")),
      // The legacy code counted `status = 'Active'`, a value that does not
      // exist in the enum. "Released" is the status that means the car is
      // currently with the customer.
      fetchCount(scopedBase.eq("status", "Released")),
      fetchCount(scopedBase),
      fetchCount(scopedBase.eq("status", "Completed")),
    ]);

  return {
    pickupsToday,
    returnsToday,
    pending,
    activeRentals,
    total,
    completed,
  };
}

/** Today's pickups + returns (legacy "Today's Schedule" block). */
export async function todaySchedule(
  session: AppSession,
  limit = 50,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);
  const day = today();

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .neq("status", "Cancelled")
    .or(`start_date.eq.${day},end_date.eq.${day}`)
    .order("start_date", { ascending: true })
    .limit(limit);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  return fetchRows<BookingRow>(query);
}

/** Today's pickups + returns specifically for manual/walk-in bookings */
export async function todayManualSchedule(
  session: AppSession,
  limit = 50,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);
  const day = today();

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("booking_type", "manual")
    .neq("status", "Cancelled")
    .or(`start_date.eq.${day},end_date.eq.${day}`)
    .order("start_date", { ascending: true })
    .limit(limit);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  return fetchRows<BookingRow>(query);
}

export type ActionCheckItem = {
  id: number;
  booking_type: string | null;
  customer_name: string;
  phone_number?: string | null;
  car_name: string;
  plate_number: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  pickup_time: string | null;
  return_time: string | null;
  urgency: "urgent" | "warning"; // "urgent" = Today or Overdue; "warning" = Tomorrow
  timing: "overdue" | "today" | "tomorrow";
  actionType: "release" | "return";
  actionLabel: string;
  message: string;
  daysDiff: number; // negative for overdue, 0 for today, 1 for tomorrow
  badgeLabel: string;
  badgeTone: "danger" | "urgent" | "warning";
};

/** Action Check list — queries urgent actions for today/overdue and warnings for tomorrow. */
export async function actionCheckList(
  session: AppSession,
  bookingType: "all" | "manual" | "online" = "all",
  limit = 50,
): Promise<ActionCheckItem[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);
  const todayStr = manilaToday();
  const tomorrowStr = addDays(todayStr, 1);

  let query = supabase
    .from("bookings")
    .select(ATTENTION_BOOKING_SELECT)
    .in("status", ["Pending", "Confirmed", "Released"])
    .or(`start_date.lte.${tomorrowStr},end_date.lte.${tomorrowStr}`)
    .order("start_date", { ascending: true })
    .limit(limit);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  if (bookingType !== "all") {
    query = query.eq("booking_type", bookingType);
  }

  const rows = await fetchRows<BookingRow>(query);
  const items: ActionCheckItem[] = [];

  for (const row of rows) {
    const alert = getBookingAttentionAlert(row);
    if (!alert) continue;

    const customer = row.users?.name ?? row.guest_name ?? "Valued Customer";
    const phone = row.users?.phone ?? row.phone_number;
    const carName = [row.cars?.brand, row.cars?.model].filter(Boolean).join(" ") || "Vehicle";
    const plate = row.cars?.plate_number ?? "—";

    const badgeTone: "danger" | "urgent" | "warning" =
      alert.timing === "overdue"
        ? "danger"
        : alert.timing === "today"
          ? "urgent"
          : "warning";

    const badgeLabel =
      alert.timing === "overdue"
        ? alert.daysDiff === -1
          ? `${alert.label} (1d)`
          : `${alert.label} (${Math.abs(alert.daysDiff)}d)`
        : alert.label;

    items.push({
      id: row.id,
      booking_type: row.booking_type ?? "online",
      customer_name: customer,
      phone_number: phone,
      car_name: carName,
      plate_number: plate,
      status: row.status ?? "Confirmed",
      start_date: row.start_date,
      end_date: row.end_date,
      pickup_time: row.pickup_time,
      return_time: row.return_time,
      urgency: alert.severity,
      timing: alert.timing,
      actionType: alert.type,
      actionLabel: alert.label,
      message: alert.message,
      daysDiff: alert.daysDiff,
      badgeLabel,
      badgeTone,
    });
  }

  // Sort: Overdue (-X) first, then Today (0), then Tomorrow (1)
  items.sort((a, b) => {
    if (a.daysDiff !== b.daysDiff) {
      return a.daysDiff - b.daysDiff;
    }
    return a.id - b.id;
  });

  return items;
}

/** Action Check list specifically for walk-in / manual bookings */
export async function actionCheckManualList(
  session: AppSession,
  limit = 50,
): Promise<ActionCheckItem[]> {
  return actionCheckList(session, "manual", limit);
}

/** Action Check list specifically for online bookings */
export async function actionCheckOnlineList(
  session: AppSession,
  limit = 50,
): Promise<ActionCheckItem[]> {
  return actionCheckList(session, "online", limit);
}

/** The most recent bookings (legacy "Recent Bookings" block). */
export async function recentBookings(
  session: AppSession,
  limit = 5,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .order("id", { ascending: false })
    .limit(limit);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  return fetchRows<BookingRow>(query);
}

/** Bookings of a single customer (legacy `pages/user/mybookings.php`). */
export async function customerBookings(
  session: AppSession,
  userId: number,
  status?: string | null,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("user_id", userId)
    .order("start_date", { ascending: false });

  if (status && status !== "all") {
    query = query.in("status", bookingStatuses([status]));
  }

  return fetchRows<BookingRow>(query);
}

/** Bookings that overlap a car/date range (legacy overlap check). */
export async function overlappingBookings(
  carId: number,
  startDate: string,
  endDate: string,
  ignoreBookingId?: number,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  let query = supabase
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("car_id", carId)
    .in("status", OPEN_BOOKING_STATUSES)
    .lte("start_date", endDate)
    .gte("end_date", startDate);

  if (ignoreBookingId) {
    query = query.neq("id", ignoreBookingId);
  }

  return fetchRows<BookingRow>(query);
}

/** Calendar events between two dates (legacy `fetch_bookings.php`). */
export async function calendarBookings(
  session: AppSession,
  from: string,
  to: string,
): Promise<BookingRow[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const isOperator = session.role === "operator";
  const branch = isOperator ? null : branchFilter(session);

  // For operators, explicitly resolve their fleet car IDs so Admin/User bookings
  // for their cars are ALWAYS synced regardless of branch_id.
  let operatorCarIds: number[] = [];
  if (isOperator) {
    const { data: opCars } = await supabase
      .from("cars")
      .select("id")
      .eq("user_id", session.userId);
    operatorCarIds = ((opCars ?? []) as { id: number }[]).map((c) => c.id);
    if (operatorCarIds.length === 0) {
      return [];
    }
  }

  // Operators must NOT receive client PII, gross pricing, or internal remarks in the payload
  const OPERATOR_BOOKING_SELECT: string = `
    id, user_id, created_by, last_action_by, last_action_at, last_action_type,
    car_id, branch_id, start_date, end_date, pickup_time, return_time,
    status, booking_type, fulfillment_type, created_at,
    cars!bookings_car_id_fkey (
      id, brand, model, plate_number, branch_id, user_id, status, type
    ),
    branches!bookings_branch_id_fkey ( id, name )
  `;

  let bookingQuery = supabase
    .from("bookings")
    .select(isOperator ? OPERATOR_BOOKING_SELECT : BOOKING_SELECT)
    .lte("start_date", to)
    .gte("end_date", from)
    .order("start_date", { ascending: true });

  if (isOperator) {
    bookingQuery = bookingQuery.in("car_id", operatorCarIds);
  } else if (branch !== null) {
    bookingQuery = bookingQuery.eq("branch_id", branch);
  }

  // Also query manual blocks / maintenance schedules from car_schedules
  // Never select attachment_urls for the calendar payload
  let schedQuery = supabase
    .from("car_schedules")
    .select(
      `
      id, car_id, start_date, end_date, start_time, end_time, reason, notes, created_at,
      cars!car_schedules_car_id_fkey ( id, brand, model, plate_number, type, user_id, branch_id )
    `,
    )
    .lte("start_date", to)
    .gte("end_date", from)
    .order("start_date", { ascending: true });

  if (isOperator) {
    schedQuery = schedQuery.in("car_id", operatorCarIds);
  }

  const [bookingRows, schedRows] = await Promise.all([
    fetchRows<BookingRow>(bookingQuery),
    fetchRows<{
      id: number;
      car_id: number;
      start_date: string;
      end_date: string;
      start_time: string | null;
      end_time: string | null;
      reason: string;
      notes: string | null;
      created_at: string;
      cars: {
        id: number;
        brand: string;
        model: string;
        plate_number: string;
        type: string;
        user_id?: number | null;
        branch_id?: number | null;
      } | null;
    }>(schedQuery),
  ]);

  const scheduleEvents: BookingRow[] = [];
  for (const s of schedRows) {
    if (isOperator && s.cars?.user_id !== session.userId) {
      continue;
    }
    if (!isOperator && branch !== null && s.cars?.branch_id !== branch) {
      continue;
    }

    // Accurate status mapping: do NOT default "Booking" to "Maintenance"
    const mappedStatus: BookingStatus =
      s.reason === "Booking"
        ? "Booking"
        : s.reason === "Maintenance"
          ? "Maintenance"
          : "Blocked";

    // Strict Privacy: strip private remarks/notes when Admin/Staff views an Operator's block
    const isOperatorOwnedCar = Boolean(
      s.cars?.user_id && s.cars.user_id !== session.userId,
    );
    const maskPrivateDetails =
      !isOperator && (s.reason === "Booking" || isOperatorOwnedCar);

    const safeRemarks = maskPrivateDetails ? null : (s.notes || s.reason);
    const safeLabel = maskPrivateDetails
      ? s.reason === "Booking"
        ? "Private Booking — Hidden due to privacy"
        : "Blocked — Hidden due to privacy"
      : s.notes
        ? `${s.reason}: ${s.notes}`
        : s.reason;

    scheduleEvents.push({
      id: -s.id,
      user_id: null,
      created_by: null,
      last_action_by: null,
      last_action_at: null,
      last_action_type: null,
      car_id: s.car_id,
      branch_id: s.cars?.branch_id ?? null,
      start_date: s.start_date,
      end_date: s.end_date,
      pickup_time: s.start_time || "08:00:00",
      return_time: s.end_time || "18:00:00",
      status: mappedStatus,
      booking_type: "manual",
      fulfillment_type: "Pickup",
      delivery_address: null,
      return_delivery_address: null,
      total_price: 0,
      discount_price: 0,
      down_payment: 0,
      extension_price: 0,
      extension_hours: 0,
      delivery_fee: 0,
      pickup_fee: 0,
      proof_billing_path: null,
      proof_payment_path: null,
      remarks: safeRemarks,
      guest_name: safeLabel,
      gmail: null,
      phone_number: null,
      primary_id_path: null,
      secondary_id_path: null,
      created_at: s.created_at,
      cars: s.cars
        ? {
            id: s.cars.id,
            brand: s.cars.brand,
            model: s.cars.model,
            plate_number: s.cars.plate_number,
            branch_id: s.cars.branch_id ?? null,
            user_id: s.cars.user_id ?? null,
            status: mappedStatus,
            type: s.cars.type,
          }
        : null,
      users: null,
      branches: null,
    });
  }

  // Redact any residual PII fields on platform bookings returned to Operators
  const visibleBookings: BookingRow[] = isOperator
    ? bookingRows.map((b) => ({
        ...b,
        guest_name: "Instacar Customer",
        gmail: null,
        phone_number: null,
        delivery_address: null,
        return_delivery_address: null,
        primary_id_path: null,
        secondary_id_path: null,
        proof_billing_path: null,
        proof_payment_path: null,
        total_price: 0,
        discount_price: 0,
        down_payment: 0,
        extension_price: 0,
        delivery_fee: 0,
        pickup_fee: 0,
        remarks: null,
        users: null,
      }))
    : bookingRows;

  return [...visibleBookings, ...scheduleEvents];
}

/** Status distribution used by the charts of the dashboards. */
export async function statusBreakdown(session: AppSession) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);

  let query = supabase.from("bookings").select("status");

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  const rows = await fetchRows<{ status: BookingStatus }>(query);

  const counts = new Map<BookingStatus, number>();
  for (const row of rows) {
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
  }

  return counts;
}

export { getBookingAttentionAlert, type BookingAttentionAlert };

export type BookingAttentionItem = {
  id: number;
  booking_type: string | null;
  customer_name: string;
  car_name: string;
  plate_number: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  pickup_time: string | null;
  return_time: string | null;
  alert: BookingAttentionAlert;
};

/** Fetches active bookings that require immediate staff / admin action (overdue release or return). */
export async function bookingsNeedingAttention(
  session: AppSession,
  limit = 20,
): Promise<BookingAttentionItem[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);

  let query = supabase
    .from("bookings")
    .select(ATTENTION_BOOKING_SELECT)
    .in("status", ["Pending", "Confirmed", "Released"])
    .order("start_date", { ascending: true })
    .limit(limit);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  const rows = await fetchRows<BookingRow>(query);

  const attentionItems: BookingAttentionItem[] = [];
  for (const row of rows) {
    const alert = getBookingAttentionAlert(row);
    if (!alert) continue;

    const customerName =
      row.users?.name || row.guest_name || "Valued Customer";
    const carName =
      [row.cars?.brand, row.cars?.model].filter(Boolean).join(" ") || "Vehicle";
    const plateNumber = row.cars?.plate_number || "No plate";

    attentionItems.push({
      id: row.id,
      booking_type: row.booking_type ?? "online",
      customer_name: customerName,
      car_name: carName,
      plate_number: plateNumber,
      status: row.status ?? "Confirmed",
      start_date: row.start_date,
      end_date: row.end_date,
      pickup_time: row.pickup_time,
      return_time: row.return_time,
      alert,
    });
  }

  return attentionItems;
}
