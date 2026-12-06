/**
 * User queries — the port of the SQL in
 *   car-rental/pages/admin/users.php
 *   car-rental/pages/admin/staff_manager.php
 *   car-rental/pages/staff/customers.php
 *   car-rental/pages/shared/handlers/user_actions.php
 */

import { applyBranch, branchFilter, fetchRows, fetchRowsWithCount } from "@/lib/data/scope";
import { cleanSearchQuery } from "@/lib/security";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AppSession, User, UserRole } from "@/lib/types";

export type UserWithBranch = User & {
  branches: { id: number; name: string } | null;
};

export type UserFilters = {
  role?: string | null;
  search?: string | null;
  branchId?: number | null;
  isVerified?: boolean | null;
  page?: number;
  perPage?: number;
};

const USER_SELECT = `
  *,
  branches!users_branch_id_fkey ( id, name )
`;

/**
 * Admin user directory (legacy `pages/admin/users.php`).
 * Staff and operators only ever see their own row, so the listing is
 * restricted to admins.
 */
export async function listUsers(
  session: AppSession,
  filters: UserFilters = {},
): Promise<{ rows: UserWithBranch[]; count: number }> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const page = Math.max(1, filters.page ?? 1);
  const perPage = filters.perPage ?? 25;

  let query = supabase
    .from("users")
    .select(USER_SELECT, { count: "exact" })
    .order("id", { ascending: false });

  const branch = branchFilter(session);
  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  if (filters.role && filters.role !== "all") {
    query = query.eq("role", filters.role);
  }

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.isVerified === true) {
    query = query.eq("is_verified", true);
  }

  if (filters.isVerified === false) {
    query = query.eq("is_verified", false);
  }

  if (filters.search) {
    const clean = cleanSearchQuery(filters.search);
    if (clean) {
      const term = `%${clean}%`;
      query = query.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term}`);
    }
  }

  const { rows, count } = await fetchRowsWithCount<UserWithBranch>(
    query.range((page - 1) * perPage, page * perPage - 1),
  );

  return { rows, count };
}

/** The staff members of a branch (legacy `pages/admin/staff_manager.php`). */
export async function listStaff(
  session: AppSession,
  filters: UserFilters = {},
): Promise<UserWithBranch[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  let query = supabase
    .from("users")
    .select(USER_SELECT)
    .eq("role", "staff")
    .order("name", { ascending: true });

  const branch = branchFilter(session);
  if (branch !== null) {
    query = query.eq("branch_id", branch);
  }

  if (filters.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }

  if (filters.search) {
    const clean = cleanSearchQuery(filters.search);
    if (clean) {
      const term = `%${clean}%`;
      query = query.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term}`);
    }
  }

  return fetchRows<UserWithBranch>(query);
}

/** All operators (legacy `pages/admin/operator_revenue.php`). */
export async function listOperators(): Promise<
  { id: number; name: string; email: string; branch_id: number | null }[]
> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  return fetchRows(
    supabase
      .from("users")
      .select("id, name, email, branch_id")
      .eq("role", "operator")
      .order("name", { ascending: true }),
  );
}

/** One user row by id. */
export async function getUser(userId: number): Promise<UserWithBranch | null> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  const rows = await fetchRows<UserWithBranch>(
    supabase.from("users").select(USER_SELECT).eq("id", userId).limit(1),
  );

  return rows[0] ?? null;
}

/**
 * The customer directory of the signed-in staff member.
 *
 * Uses the `customer_directory()` RPC (migration
 * `20260101000600_customer_directory.sql`) because the customer list is the
 * union of every customer that has a booking in the staff member's branch.
 */
export type CustomerDirectoryItem = {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  total_bookings: number;
  active_bookings: number;
  total_spent: number;
  last_booking: string | null;
  id_verified?: boolean | null;
  primary_id_url?: string | null;
  secondary_id_url?: string | null;
  proof_of_billing_url?: string | null;
};

export async function customerDirectory(
  session: AppSession,
  search?: string | null,
): Promise<CustomerDirectoryItem[]> {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const db = getAdminClient() ?? supabase;
  const scopedBranchId =
    session.role === "admin" ? branchFilter(session) : session.branchId;

  let userQuery = db
    .from("users")
    .select(
      "id, name, email, phone, created_at, id_verified, primary_id_url, secondary_id_url, proof_of_billing_url",
    )
    .eq("role", "user")
    .order("created_at", { ascending: false });

  if (search) {
    const clean = cleanSearchQuery(search);
    if (clean) {
      const term = `%${clean}%`;
      userQuery = userQuery.or(`name.ilike.${term},email.ilike.${term},phone.ilike.${term}`);
    }
  }

  const users = await fetchRows<{
    id: number;
    name: string | null;
    email: string | null;
    phone: string | null;
    created_at: string | null;
    id_verified: boolean | null;
    primary_id_url: string | null;
    secondary_id_url: string | null;
    proof_of_billing_url: string | null;
  }>(userQuery);

  if (users.length === 0) return [];

  const userIds = users.map((u) => u.id);
  let bookingsQuery = db
    .from("bookings")
    .select("user_id, status, total_price, down_payment, start_date, created_at, branch_id")
    .in("user_id", userIds);

  if (scopedBranchId !== null) {
    bookingsQuery = bookingsQuery.eq("branch_id", scopedBranchId);
  }

  const bookings = await fetchRows<{
    user_id: number | null;
    status: string | null;
    total_price: number | null;
    down_payment: number | null;
    start_date: string | null;
    created_at: string | null;
    branch_id: number | null;
  }>(bookingsQuery);

  const statsByUser = new Map<
    number,
    {
      total_bookings: number;
      active_bookings: number;
      total_spent: number;
      last_booking: string | null;
      last_created_at: string | null;
    }
  >();

  for (const b of bookings) {
    if (!b.user_id) continue;
    const entry = statsByUser.get(b.user_id) ?? {
      total_bookings: 0,
      active_bookings: 0,
      total_spent: 0,
      last_booking: null,
      last_created_at: null,
    };

    entry.total_bookings += 1;
    if (b.status === "Pending" || b.status === "Confirmed" || b.status === "Released") {
      entry.active_bookings += 1;
    }
    if (b.status === "Confirmed" || b.status === "Released" || b.status === "Completed") {
      entry.total_spent += Number(b.total_price ?? 0) + Number(b.down_payment ?? 0);
    }

    const bookingDate = b.start_date ?? (b.created_at ? b.created_at.slice(0, 10) : null);
    if (bookingDate && (!entry.last_booking || bookingDate > entry.last_booking)) {
      entry.last_booking = bookingDate;
    }
    if (b.created_at && (!entry.last_created_at || b.created_at > entry.last_created_at)) {
      entry.last_created_at = b.created_at;
    }

    statsByUser.set(b.user_id, entry);
  }

  const sortKeyByUser = new Map(
    users.map((u) => [u.id, statsByUser.get(u.id)?.last_created_at ?? u.created_at ?? ""]),
  );

  return users
    .map((u) => {
      const stats = statsByUser.get(u.id);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        total_bookings: stats?.total_bookings ?? 0,
        active_bookings: stats?.active_bookings ?? 0,
        total_spent: stats?.total_spent ?? 0,
        last_booking: stats?.last_booking ?? null,
        id_verified: u.id_verified,
        primary_id_url: u.primary_id_url,
        secondary_id_url: u.secondary_id_url,
        proof_of_billing_url: u.proof_of_billing_url,
      };
    })
    .sort((a, b) => (sortKeyByUser.get(b.id) ?? "").localeCompare(sortKeyByUser.get(a.id) ?? ""));
}

/** Counts of the users by role — used by the admin dashboard. */
export async function userCounters(session: AppSession) {
  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());

  const branch = branchFilter(session);

  const customersQuery = supabase.from("users").select("id").eq("role", "user");
  const staffQuery = supabase.from("users").select("id").eq("role", "staff");
  const operatorsQuery = supabase.from("users").select("id").eq("role", "operator");

  const [customers, staff, operators] = await Promise.all([
    fetchRows<{ id: number }>(applyBranch(customersQuery, branch)),
    fetchRows<{ id: number }>(applyBranch(staffQuery, branch)),
    fetchRows<{ id: number }>(applyBranch(operatorsQuery, branch)),
  ]);

  return {
    customers: customers.length,
    staff: staff.length,
    operators: operators.length,
  };
}

/** The role of a user as a plain enum (helper for the staff manager). */
export function isStaffRole(role: UserRole) {
  return role === "staff";
}
