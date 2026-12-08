import { Flash } from "@/components/common/flash";
import { TablePagination } from "@/components/common/data-table";
import { UserCarCard } from "@/components/customer/user-car-card";
import { UserCarsFilter } from "@/components/customer/user-cars-filter";
import {
  type BlockedTimeRange,
  NoVehiclesAvailableState,
  SearchResultsBanner,
} from "@/components/mobile/mobile-search-sheet";
import { requireRole } from "@/lib/auth";
import { listCars, type CarWithOwner } from "@/lib/data/cars";
import { ACTIVE_CAR_STATUSES, OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { siteContent } from "@/lib/data/misc";
import { manilaToday, wallClockTimestamp } from "@/lib/datetime";
import { readFlash, searchParam } from "@/lib/flash";
import { getAdminClient } from "@/lib/supabase-admin";

export const instant = false;
export const maxDuration = 60;

function matchesCategory(car: CarWithOwner, typeFilter: string): boolean {
  if (!typeFilter || typeFilter === "All") return true;
  const filterLower = typeFilter.trim().toLowerCase();
  const rawLower = (car.type || "").trim().toLowerCase();

  if (rawLower === "mpv / van" || rawLower === "mpv/van") {
    const cap = Number(car.capacity ?? 0);
    const modelLower = (car.model || "").toLowerCase();
    const isVan =
      cap >= 10 ||
      modelLower.includes("urvan") ||
      modelLower.includes("hiace") ||
      modelLower.includes("van");
    if (filterLower === "van") return isVan;
    if (filterLower === "mpv") return !isVan;
  }

  if (filterLower === "pickup") return rawLower.includes("pickup");
  if (filterLower === "mpv") return rawLower.includes("mpv");
  if (filterLower === "van") return rawLower.includes("van");
  return rawLower === filterLower;
}

export default async function UserCarsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole("user", "admin", "staff");
  const params = await searchParams;
  const flash = readFlash(params);

  // Read filter parameters
  const typeFilter = searchParam(params, "type") || "All";
  const perPageRaw = searchParam(params, "per_page") || "all";
  const perPageParsed = Number.parseInt(perPageRaw, 10);
  const perPage: number | "all" =
    perPageRaw !== "all" && Number.isFinite(perPageParsed) && perPageParsed > 0
      ? perPageParsed
      : "all";
  const pageParam = Number.parseInt(searchParam(params, "page") || "1", 10);
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
  const pickupDate = searchParam(params, "pickup_date") || "";
  const returnDate = searchParam(params, "return_date") || "";
  const pickupTime = searchParam(params, "pickup_time") || "";
  const returnTime = searchParam(params, "return_time") || "";

  const supabase = await import("@/lib/auth").then((m) => m.getSupabase());
  const availabilityClient = getAdminClient() ?? supabase;
  const todayStr = manilaToday();

  // Fetch full active fleet, site content, bookings (with boundary times), and car_schedules
  const [fleetRes, content, activeBookingsRes, activeSchedulesRes] =
    await Promise.all([
      listCars(session, {
        perPage: 500,
      }),
      siteContent(),
      availabilityClient
        .from("bookings")
        .select("car_id, start_date, end_date, pickup_time, return_time, status")
        .in("status", OPEN_BOOKING_STATUSES)
        .gte("end_date", todayStr),
      availabilityClient
        .from("car_schedules")
        .select("car_id, start_date, end_date, start_time, end_time, reason")
        .gte("end_date", todayStr),
    ]);

  const allFleet = fleetRes.rows.filter((c) =>
    ACTIVE_CAR_STATUSES.includes(c.status),
  );

  const activeBookings = (activeBookingsRes.data || []) as Array<{
    car_id: number;
    start_date: string | null;
    end_date: string | null;
    pickup_time: string | null;
    return_time: string | null;
    status: string;
  }>;

  const activeSchedules = (activeSchedulesRes.data || []) as Array<{
    car_id: number;
    start_date: string;
    end_date: string;
    start_time?: string | null;
    end_time?: string | null;
    reason: string;
  }>;

  // Build blocked date & time ranges lookup per car
  const blockedDatesByCar: Record<number, BlockedTimeRange[]> = {};

  for (const b of activeBookings) {
    if (!b.start_date || !b.end_date) continue;
    if (!blockedDatesByCar[b.car_id]) blockedDatesByCar[b.car_id] = [];
    blockedDatesByCar[b.car_id].push({
      start: b.start_date,
      end: b.end_date,
      reason: "Booked",
      pickupTime: b.pickup_time,
      returnTime: b.return_time,
    });
  }

  for (const s of activeSchedules) {
    if (!blockedDatesByCar[s.car_id]) blockedDatesByCar[s.car_id] = [];
    blockedDatesByCar[s.car_id].push({
      start: s.start_date,
      end: s.end_date,
      reason: s.reason || "Maintenance",
      pickupTime: s.start_time,
      returnTime: s.end_time,
    });
  }

  const targetDateStart = pickupDate || returnDate;
  const targetDateEnd = returnDate || pickupDate;
  const hasSearchedDates = Boolean(targetDateStart && targetDateEnd);

  const reqStartTs = hasSearchedDates
    ? wallClockTimestamp(targetDateStart, pickupTime || "00:00:00")
    : 0;
  const reqEndTs = hasSearchedDates
    ? wallClockTimestamp(targetDateEnd, returnTime || "23:59:59")
    : 0;

  const filteredCars = allFleet.filter((car) => {
    if (!matchesCategory(car, typeFilter)) {
      return false;
    }

    if (hasSearchedDates) {
      const carBlocked = blockedDatesByCar[car.id] || [];
      const hasConflict = carBlocked.some((range) => {
        const bStart = wallClockTimestamp(range.start, range.pickupTime || "00:00:00");
        const bEnd = wallClockTimestamp(range.end, range.returnTime || "23:59:59");
        return reqStartTs < bEnd && reqEndTs > bStart;
      });
      if (hasConflict) {
        return false;
      }
    }

    return true;
  });

  // Display ALL fleet units by default unless user explicitly selects a smaller page size
  const matchingCount = filteredCars.length;
  const effectivePerPage = perPage === "all" ? Math.max(1, matchingCount) : perPage;
  const totalPages =
    perPage === "all" ? 1 : Math.max(1, Math.ceil(matchingCount / effectivePerPage));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * effectivePerPage;
  const paginatedCars =
    perPage === "all"
      ? filteredCars
      : filteredCars.slice(startIndex, startIndex + effectivePerPage);

  const paginationQuery = (p: number) => {
    const q = new URLSearchParams();
    if (typeFilter !== "All") q.set("type", typeFilter);
    if (perPage !== "all") q.set("per_page", String(perPage));
    if (pickupDate) q.set("pickup_date", pickupDate);
    if (returnDate) q.set("return_date", returnDate);
    if (pickupTime) q.set("pickup_time", pickupTime);
    if (returnTime) q.set("return_time", returnTime);
    if (p > 1) q.set("page", String(p));
    const str = q.toString();
    return `/user/cars${str ? `?${str}` : ""}`;
  };

  return (
    <div className="space-y-6 pb-28 md:pb-6 overflow-x-hidden">
      <Flash {...flash} />

      <UserCarsFilter
        fleetCars={allFleet}
        totalFleetCount={allFleet.length}
        matchingCount={matchingCount}
        displayedCount={paginatedCars.length}
        typeFilter={typeFilter}
        perPage={perPage}
        pickupDate={pickupDate}
        returnDate={returnDate}
        pickupTime={pickupTime}
        returnTime={returnTime}
        hasSearchedDates={hasSearchedDates}
      />

      {/* Exact Search Results Heading & Subheading (Section 7) */}
      {hasSearchedDates && paginatedCars.length > 0 && (
        <SearchResultsBanner count={matchingCount} />
      )}

      {/* Vehicle Gallery Grid */}
      {paginatedCars.length === 0 ? (
        <NoVehiclesAvailableState modifyHref="/user/cars" />
      ) : (
        <div className="grid grid-cols-1 gap-4 px-1 sm:px-0 md:grid-cols-2 lg:grid-cols-3">
          {paginatedCars.map((car) => (
            <UserCarCard
              key={car.id}
              car={car}
              agreementHtml={content.rental_agreement_html ?? ""}
              blockedRanges={blockedDatesByCar[car.id] || []}
              hasSearchedDates={hasSearchedDates}
              initialStartDate={pickupDate || undefined}
              initialEndDate={returnDate || undefined}
              initialPickupTime={pickupTime || undefined}
              initialReturnTime={returnTime || undefined}
            />
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && perPage !== "all" && (
        <div className="pt-4">
          <TablePagination
            page={safePage}
            pageSize={effectivePerPage}
            total={matchingCount}
            buildHref={paginationQuery}
          />
        </div>
      )}
    </div>
  );
}
