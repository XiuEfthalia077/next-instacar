import {
  CalendarDays,
  Mail,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
} from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { FilterBar, FilterField, filterControlClass } from "@/components/common/filter-bar";
import { Flash } from "@/components/common/flash";
import { Money } from "@/components/common/money";
import { PageHeader } from "@/components/common/page-header";
import { SectionCard } from "@/components/common/section-card";
import { StatCard } from "@/components/common/stat-card";
import { ViewCustomerDocumentsDialog } from "@/components/admin/user-dialogs";
import { getSupabase, requireRole } from "@/lib/auth";
import { customerDirectory, listUsers } from "@/lib/data/users";
import { formatDate } from "@/lib/datetime";
import { readFlash, searchParam } from "@/lib/flash";
import { BUCKETS, signedFileUrls } from "@/lib/storage";
import { getAdminClient } from "@/lib/supabase-admin";
import type { AccountVerificationStatus, UserDocumentRevision } from "@/lib/types";

export const instant = false;

export default async function StaffCustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole("staff");
  const params = await searchParams;
  const flash = readFlash(params);
  const search = searchParam(params, "search");

  // Fetch customers via customerDirectory RPC or users table fallback
  let directory = await customerDirectory(session, search);

  if (directory.length === 0 && !search) {
    const { rows } = await listUsers(session, { role: "user", perPage: 100 });
    directory = rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      total_bookings: 0,
      active_bookings: 0,
      total_spent: 0,
      last_booking: null,
      id_verified: u.id_verified,
      primary_id_url: u.primary_id_url,
      secondary_id_url: u.secondary_id_url,
      proof_of_billing_url: u.proof_of_billing_url,
    }));
  }

  const totalCustomers = directory.length;
  const activeCustomers = directory.filter((c) => c.active_bookings > 0).length;
  const returningCustomers = directory.filter((c) => c.total_bookings > 1).length;

  const accountStatusMap = new Map<
    number,
    { account_status: AccountVerificationStatus | null; account_verification_remarks: string | null }
  >();
  const revisionsByUser = new Map<number, UserDocumentRevision[]>();
  const signedUrls: Record<string, string> = {};

  if (directory.length > 0) {
    const supabase = await getSupabase();
    const db = getAdminClient() ?? supabase;
    const customerIds = directory.map((c) => c.id);

    const [{ data: statusRows }, { data: revRows }] = await Promise.all([
      db
        .from("users")
        .select("id, account_status, account_verification_remarks")
        .in("id", customerIds),
      db
        .from("user_document_revisions")
        .select("*")
        .in("user_id", customerIds)
        .order("version", { ascending: false }),
    ]);

    for (const row of (statusRows ?? []) as Array<{
      id: number;
      account_status: AccountVerificationStatus | null;
      account_verification_remarks: string | null;
    }>) {
      accountStatusMap.set(row.id, {
        account_status: row.account_status,
        account_verification_remarks: row.account_verification_remarks,
      });
    }

    const allRevs = (revRows ?? []) as UserDocumentRevision[];
    for (const rev of allRevs) {
      const list = revisionsByUser.get(rev.user_id) ?? [];
      list.push(rev);
      revisionsByUser.set(rev.user_id, list);
    }

    const rawPaths = Array.from(
      new Set(
        [
          ...directory.flatMap((c) => [c.primary_id_url, c.secondary_id_url, c.proof_of_billing_url]),
          ...allRevs.map((r) => r.file_path),
        ].filter((p): p is string => Boolean(p && p.trim())),
      ),
    );

    if (rawPaths.length > 0) {
      const resolved = await signedFileUrls(db, BUCKETS.userDocuments, rawPaths);
      rawPaths.forEach((p, idx) => {
        if (resolved[idx]) signedUrls[p] = resolved[idx];
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Customer Directory"
        subtitle="Customer Relations"
        description="View customer profiles, rental frequency, and booking activity for your branch."
      />

      <Flash {...flash} />

      {/* KPI Cards */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Customers"
          value={totalCustomers}
          hint="Registered users"
          icon={Users}
        />
        <StatCard
          label="Active Renters"
          value={activeCustomers}
          hint="Currently on trip"
          icon={UserCheck}
          tone="primary"
        />
        <StatCard
          label="Returning Renters"
          value={returningCustomers}
          hint="2+ bookings"
          icon={UserRound}
        />
      </div>

      {/* Filter Bar */}
      <FilterBar
        actions={
          <button
            type="submit"
            className="h-10 rounded-[10px] bg-[#ffcc00] px-5 text-sm font-bold text-black transition hover:bg-[#ffd633]"
          >
            Search
          </button>
        }
      >
        <FilterField label="Search Customers">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              name="search"
              defaultValue={search}
              placeholder="Search by name, email, or phone..."
              className={`${filterControlClass} pl-9`}
            />
          </div>
        </FilterField>
      </FilterBar>

      {/* Customer Directory Table */}
      <SectionCard>
        {directory.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No Customers Found"
            description="No customers matched your search query."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-3 text-left font-bold">Customer</th>
                  <th className="px-3 py-3 text-left font-bold">Contact</th>
                  <th className="px-3 py-3 text-center font-bold">ID Status</th>
                  <th className="px-3 py-3 text-center font-bold">Total Trips</th>
                  <th className="px-3 py-3 text-center font-bold">Active Trips</th>
                  <th className="px-3 py-3 text-left font-bold">Total Spent</th>
                  <th className="px-3 py-3 text-right font-bold">Last Booking</th>
                  <th className="px-3 py-3 text-right font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {directory.map((customer) => (
                  <tr
                    key={customer.id}
                    className="border-b border-border last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-3 py-3">
                      <p className="font-bold text-foreground">
                        {customer.name || "Customer"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        ID #{customer.id}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                        {customer.email ? (
                          <span className="flex items-center gap-1.5 text-foreground">
                            <Mail className="size-3 text-muted-foreground" />
                            {customer.email}
                          </span>
                        ) : null}
                        {customer.phone ? (
                          <span className="flex items-center gap-1.5">
                            <Phone className="size-3 text-muted-foreground" />
                            {customer.phone}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {(() => {
                        const statusMeta = accountStatusMap.get(customer.id);
                        const accStatus = statusMeta?.account_status;
                        if (accStatus === "APPROVED" || customer.id_verified) {
                          return (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="size-3" />
                              Verified
                            </span>
                          );
                        }
                        if (accStatus === "REJECTED") {
                          return (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                              Action Required
                            </span>
                          );
                        }
                        if (customer.primary_id_url || customer.secondary_id_url || customer.proof_of_billing_url) {
                          return (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                              Pending Review
                            </span>
                          );
                        }
                        return <span className="text-[11px] text-muted-foreground">None</span>;
                      })()}
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-foreground">
                      {customer.total_bookings}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {customer.active_bookings > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {customer.active_bookings} Active
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-semibold text-foreground">
                      <Money value={customer.total_spent} />
                    </td>
                    <td className="px-3 py-3 text-right text-xs text-muted-foreground">
                      {customer.last_booking ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3 text-muted-foreground" />
                          {formatDate(customer.last_booking)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <ViewCustomerDocumentsDialog
                        customer={{
                          id: customer.id,
                          name: customer.name || "Customer",
                          email: customer.email || "",
                          phone: customer.phone,
                          id_verified: customer.id_verified,
                          account_status: accountStatusMap.get(customer.id)?.account_status ?? null,
                          account_verification_remarks:
                            accountStatusMap.get(customer.id)?.account_verification_remarks ?? null,
                          primary_id_url: customer.primary_id_url,
                          secondary_id_url: customer.secondary_id_url,
                          proof_of_billing_url: customer.proof_of_billing_url,
                          revisions: revisionsByUser.get(customer.id) ?? [],
                          signedUrls,
                        }}
                        returnTo="/staff/customers"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </>
  );
}
