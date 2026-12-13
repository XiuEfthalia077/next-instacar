/**
 * Car queries — the port of the SQL in
 *   car-rental/pages/shared/cars.php
 *   car-rental/pages/shared/handlers/car_actions.php
 *   car-rental/pages/shared/handlers/schedule_actions.php
 *   car-rental/pages/admin/process/get_available_cars.php
 *   car-rental/pages/user/cars.php
 */

import {
  applyBranch,
  branchFilter,
  fetchCount,
  fetchRows,
  fetchRowsWithCount,
} from "@/lib/data/scope";
import { ACTIVE_CAR_STATUSES, carStatuses } from "@/lib/data/legacy-status";
import { cleanSearchQuery } from "@/lib/security";
import type { AppSession, Car, CarStatus } from "@/lib/types";

export type CarWithOwner = Car & {
  users: { id: number; name: string | null; email: string | null; role?: string | null } | null;
  branches: { id: number; name: string } | null;
};

const CAR_SELECT = `
  id, user_id, branch_id, brand, model, type, fuel_type, plate_number, image_path,
  price_24_hours, status, transmission, capacity, created_at, operator_24_hours,
  ext_price_1_6, color, price_10_hours, operator_10_hours, price_12_hours,
  operator_12_hours, ext_price_7_10, ext_price_11_12, ext_price_13_24,
  users!cars_user_id_fkey ( id, name, email, role ),
  branches!cars_branch_id_fkey ( id, name )
`;

export type CarFilters = {
  status?: string | null;
  type?: string | null;
  search?: string | null;
  branchId?: number | null;
  /** Only the cars of the signed-in operator. */
  ownerId?: number | null;
  page?: number;
  perPage?: number;
};

/** Lists the fleet with the legacy filters. */
export async function listCars(
  session: AppSession,
  filters: CarFilters = {},
): Promise<{ rows: CarWithOwner[]; count: number }> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const page = Math.max(1, filters.page ?? 1);
  const perPage = filters.perPage ?? 25;

  let query = supabase
    .from("cars")
    .select(CAR_SELECT, { count: "exact" })
    .order("id", { ascending: false });

  const branch = session.role === "user" ? null : branchFilter(session);
  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.ownerId) {
    query = query.eq("user_id", filters.ownerId);
  }

  if (filters.status && filters.status !== "all") {
    query = query.in("status", carStatuses([filters.status]));
  }

  if (filters.type && filters.type !== "all") {
    query = query.eq("type", filters.type);
  }

  if (filters.search) {
    const clean = cleanSearchQuery(filters.search);
    if (clean) {
      const term = `%${clean}%`;
      query = query.or(
        `brand.ilike.${term},model.ilike.${term},plate_number.ilike.${term}`,
      );
    }
  }

  const [{ rows, count }, amortizations] = await Promise.all([
    fetchRowsWithCount<CarWithOwner>(
      query.range((page - 1) * perPage, page * perPage - 1),
    ),
    import("@/lib/data/amortization").then((m) => m.getCarAmortizations()),
  ]);

  const enrichedRows = rows.map((car) => ({
    ...car,
    monthly_amortization: car.monthly_amortization ?? amortizations[car.id] ?? 0,
  }));

  return { rows: enrichedRows, count };
}

/** One car with its owner and branch. */
export async function getCar(carId: number): Promise<CarWithOwner | null> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  const [rows, amortizations] = await Promise.all([
    fetchRows<CarWithOwner>(
      supabase.from("cars").select(CAR_SELECT).eq("id", carId).limit(1),
    ),
    import("@/lib/data/amortization").then((m) => m.getCarAmortizations()),
  ]);

  if (!rows[0]) return null;
  return {
    ...rows[0],
    monthly_amortization: rows[0].monthly_amortization ?? amortizations[rows[0].id] ?? 0,
  };
}

/** Fleet counters for the fleet manager header. */
export async function fleetCounters(session: AppSession) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session);
  const isOperator = session.role === "operator";

  let totalQuery = supabase
    .from("cars")
    .select("id", { count: "exact", head: true });

  let availableQuery = supabase
    .from("cars")
    .select("id", { count: "exact", head: true })
    .eq("status", "Available");

  // The legacy code counted `status IN ('Active','Rented')`; "Rented" does
  // not exist in the enum, "Active" is the rented status.
  let rentedQuery = supabase
    .from("cars")
    .select("id", { count: "exact", head: true })
    .eq("status", "Active");

  let maintenanceQuery = supabase
    .from("cars")
    .select("id", { count: "exact", head: true })
    .eq("status", "Maintenance");

  let statusQuery = supabase.from("cars").select("status");

  // If Operator, restrict counters strictly to cars they own/operate
  if (isOperator) {
    totalQuery = totalQuery.eq("user_id", session.userId);
    availableQuery = availableQuery.eq("user_id", session.userId);
    rentedQuery = rentedQuery.eq("user_id", session.userId);
    maintenanceQuery = maintenanceQuery.eq("user_id", session.userId);
    statusQuery = statusQuery.eq("user_id", session.userId);
  } else if (branch !== null) {
    totalQuery = applyBranch(totalQuery, branch);
    availableQuery = applyBranch(availableQuery, branch);
    rentedQuery = applyBranch(rentedQuery, branch);
    maintenanceQuery = applyBranch(maintenanceQuery, branch);
    statusQuery = statusQuery.eq("branch_id", branch);
  }

  const [total, available, rented, maintenance, statusRows] = await Promise.all([
    fetchCount(totalQuery),
    fetchCount(availableQuery),
    fetchCount(rentedQuery),
    fetchCount(maintenanceQuery),
    fetchRows<{ status: CarStatus }>(statusQuery),
  ]);

  const cars = statusRows.map((row) => row.status);

  return { total, available, rented, maintenance, cars };
}

/** The distinct car types (legacy `SELECT DISTINCT type FROM cars ...`). */
export async function carTypes(session: AppSession, branchId?: number): Promise<string[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const branch = branchFilter(session) ?? (branchId !== undefined ? branchId : null);

  let query = supabase.from("cars").select("type").in("status", ACTIVE_CAR_STATUSES);

  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  const rows = await fetchRows<{ type: string | null }>(query);

  return [...new Set(rows.map((row) => row.type).filter((value): value is string => !!value))].sort();
}

/**
 * Cars that can be booked for a date range (legacy
 * `pages/admin/process/get_available_cars.php`).
 */
export async function availableCars(
  branchId: number | null,
  startDate: string,
  endDate: string,
): Promise<CarWithOwner[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  let query = supabase
    .from("cars")
    .select(CAR_SELECT)
    .in("status", ACTIVE_CAR_STATUSES);

  if (branchId) {
    query = query.eq("branch_id", branchId);
  }

  const [cars, busy] = await Promise.all([
    fetchRows<CarWithOwner>(query),
    fetchRows<{ car_id: number }>(
      supabase
        .from("bookings")
        .select("car_id")
        .in("status", ["Pending", "Confirmed", "Released"])
        .lte("start_date", endDate)
        .gte("end_date", startDate),
    ),
  ]);

  if (cars.length === 0) return cars;

  const busyIds = new Set(busy.map((row) => row.car_id));

  return cars.filter((car) => !busyIds.has(car.id));
}

/** Cars of the signed-in operator (legacy `pages/operator/view_car.php`). */
export async function operatorCars(session: AppSession): Promise<CarWithOwner[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  return fetchRows<CarWithOwner>(
    supabase
      .from("cars")
      .select(CAR_SELECT)
      .eq("user_id", session.userId)
      .order("id", { ascending: false }),
  );
}

export type CachedBranch = {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
};

let cachedBranches: { rows: CachedBranch[]; timestamp: number; activeOnly: boolean } | null = null;

/** All branches (cached in-process with a 60-second TTL to accelerate dashboard navigation). */
export async function listBranches(activeOnly = false): Promise<CachedBranch[]> {
  const now = Date.now();
  if (
    cachedBranches &&
    cachedBranches.activeOnly === activeOnly &&
    now - cachedBranches.timestamp < 60_000
  ) {
    return cachedBranches.rows;
  }

  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  let query = supabase
    .from("branches")
    .select("id, name, address, phone, is_active, created_at")
    .order("name", { ascending: true });

  if (activeOnly) {
    query = query.eq("is_active", true);
  }

  const rows = await fetchRows<CachedBranch>(query);
  cachedBranches = { rows, timestamp: now, activeOnly };
  return rows;
}

/** Blocked periods of a car (legacy `car_schedules`). */
export async function carSchedules(carId: number) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  return fetchRows<{
    id: number;
    car_id: number;
    created_by: number | null;
    start_date: string;
    end_date: string;
    reason: string;
    notes: string | null;
    created_at: string;
    updated_at: string;
  }>(
    supabase
      .from("car_schedules")
      .select("id, car_id, created_by, start_date, end_date, reason, notes, created_at, updated_at")
      .eq("car_id", carId)
      .order("start_date", { ascending: false }),
  );
}

/** Bookings of a single car (legacy `pages/user/process/get_car_bookings.php`). */
export async function carBookings(carId: number) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  return fetchRows<{
    id: number;
    start_date: string | null;
    end_date: string | null;
    status: string;
  }>(
    supabase
      .from("bookings")
      .select("id, start_date, end_date, status")
      .eq("car_id", carId)
      .order("start_date", { ascending: false }),
  );
}
