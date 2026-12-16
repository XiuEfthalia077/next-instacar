import { NextRequest, NextResponse } from "next/server";

import { manilaToday, wallClockTimestamp } from "@/lib/datetime";
import { ACTIVE_CAR_STATUSES, OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { getAdminClient } from "@/lib/supabase-admin";
import { carImageUrl } from "@/lib/storage";
import { createClient } from "@supabase/supabase-js";

function getClient() {
  const admin = getAdminClient();
  if (admin) return admin;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (url && anonKey) {
    return createClient(url, anonKey, {
      auth: { persistSession: false },
    });
  }
  return null;
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function normalizeTimeParam(raw: string | null, fallback: string) {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return { value: fallback, provided: false, valid: true };
  }
  if (!TIME_REGEX.test(trimmed)) {
    return { value: trimmed, provided: true, valid: false };
  }
  const normalized = trimmed.length === 5 ? `${trimmed}:00` : trimmed;
  return { value: normalized, provided: true, valid: true };
}

function matchesCategory(
  car: { type?: string | null; capacity?: number | null; model?: string | null },
  typeFilter: string,
): boolean {
  const filterLower = typeFilter.trim().toLowerCase();
  if (!filterLower || filterLower === "all" || filterLower === "all types") return true;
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

function formatCurrency(amount: number | null | undefined): string {
  const val = Number(amount ?? 0);
  return `₱${val.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
    },
  });
}

/**
 * Public backend API route to check car availability by date range.
 *
 * Parameters (query string):
 *   - start / start_date / startDate:       YYYY-MM-DD (defaults to today in Manila time)
 *   - end / end_date / endDate:           YYYY-MM-DD (defaults to start date)
 *   - pickup_time / pickupTime:           HH:mm or HH:mm:ss (defaults to 00:00:00)
 *   - return_time / returnTime:           HH:mm or HH:mm:ss (defaults to 23:59:59)
 *   - type:                               Car type (e.g. "Sedan", "SUV", "MPV", "Van") (optional)
 *   - branch_id / branchId:               Branch ID number (optional)
 *
 * Live URL:
 *   GET https://www.instacarbookings.com/api/cars/available?start=2026-11-10&end=2026-11-12
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const rawStart =
    searchParams.get("start") ||
    searchParams.get("start_date") ||
    searchParams.get("startDate");

  const rawEnd =
    searchParams.get("end") ||
    searchParams.get("end_date") ||
    searchParams.get("endDate");

  const pickupTimeInfo = normalizeTimeParam(
    searchParams.get("pickup_time") || searchParams.get("pickupTime"),
    "00:00:00",
  );
  const returnTimeInfo = normalizeTimeParam(
    searchParams.get("return_time") || searchParams.get("returnTime"),
    "23:59:59",
  );

  const type = (searchParams.get("type") || "").trim();
  const branchParam = searchParams.get("branch_id") || searchParams.get("branchId");
  const branchId = branchParam ? Number(branchParam) : null;

  const today = manilaToday();
  const startDate = rawStart ? rawStart.trim() : today;
  const endDate = rawEnd ? rawEnd.trim() : startDate;

  // Validate date format YYYY-MM-DD
  if (!DATE_REGEX.test(startDate)) {
    return NextResponse.json(
      {
        success: false,
        error: `Invalid start date: "${startDate}". Must be in YYYY-MM-DD format (e.g. 2026-11-10).`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (!DATE_REGEX.test(endDate)) {
    return NextResponse.json(
      {
        success: false,
        error: `Invalid end date: "${endDate}". Must be in YYYY-MM-DD format (e.g. 2026-11-12).`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (startDate > endDate) {
    return NextResponse.json(
      {
        success: false,
        error: `Start date (${startDate}) cannot be after end date (${endDate}).`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (!pickupTimeInfo.valid) {
    return NextResponse.json(
      {
        success: false,
        error: `Invalid pickup_time: "${pickupTimeInfo.value}". Must be in HH:mm or HH:mm:ss format.`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (!returnTimeInfo.valid) {
    return NextResponse.json(
      {
        success: false,
        error: `Invalid return_time: "${returnTimeInfo.value}". Must be in HH:mm or HH:mm:ss format.`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  const reqStartTs = wallClockTimestamp(startDate, pickupTimeInfo.value);
  const reqEndTs = wallClockTimestamp(endDate, returnTimeInfo.value);
  if (reqEndTs <= reqStartTs) {
    return NextResponse.json(
      {
        success: false,
        error: `Return date/time (${endDate} ${returnTimeInfo.value}) must be after pickup date/time (${startDate} ${pickupTimeInfo.value}).`,
      },
      { status: 400, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  const supabase = getClient();
  if (!supabase) {
    return NextResponse.json(
      {
        success: false,
        error: "Database connection not available on server.",
      },
      { status: 500, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }

  try {
    // 1. Fetch all rentable cars in the active fleet
    let carQuery = supabase
      .from("cars")
      .select(
        `
        id,
        brand,
        model,
        plate_number,
        type,
        transmission,
        capacity,
        fuel_type,
        color,
        price_24_hours,
        price_12_hours,
        price_10_hours,
        ext_price_1_6,
        ext_price_7_10,
        ext_price_11_12,
        ext_price_13_24,
        image_path,
        status,
        branch_id,
        branches!cars_branch_id_fkey ( id, name )
      `,
      )
      .in("status", ACTIVE_CAR_STATUSES);

    if (branchId && Number.isInteger(branchId)) {
      carQuery = carQuery.eq("branch_id", branchId);
    }

    const { data: rawCars, error: carError } = await carQuery.order("id", { ascending: true });

    if (carError) {
      console.error("[api/cars/available] Error querying cars:", carError);
      return NextResponse.json(
        { success: false, error: carError.message },
        { status: 500, headers: { "Access-Control-Allow-Origin": "*" } },
      );
    }

    const cars = (rawCars ?? []).filter((car) => matchesCategory(car, type));

    const queryMeta = {
      start_date: startDate,
      end_date: endDate,
      pickup_time: pickupTimeInfo.provided ? pickupTimeInfo.value : null,
      return_time: returnTimeInfo.provided ? returnTimeInfo.value : null,
      type: type || "all",
      branch_id: branchId,
    };

    if (cars.length === 0) {
      return NextResponse.json(
        {
          success: true,
          query: queryMeta,
          total_available: 0,
          available_cars: [],
        },
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store, max-age=0",
          },
        },
      );
    }

    const carIds = cars.map((c) => c.id);

    // 2. Fetch conflicting bookings and maintenance schedules for the date window
    // Date-range prefilter in SQL, followed by exact wallClockTimestamp boundary check.
    const [bookingsRes, schedulesRes] = await Promise.all([
      supabase
        .from("bookings")
        .select("car_id, start_date, end_date, pickup_time, return_time")
        .in("car_id", carIds)
        .in("status", OPEN_BOOKING_STATUSES)
        .lte("start_date", endDate)
        .gte("end_date", startDate),
      supabase
        .from("car_schedules")
        .select("car_id, start_date, end_date, start_time, end_time")
        .in("car_id", carIds)
        .lte("start_date", endDate)
        .gte("end_date", startDate),
    ]);

    if (bookingsRes.error) {
      console.error("[api/cars/available] Error querying bookings:", bookingsRes.error);
      return NextResponse.json(
        { success: false, error: bookingsRes.error.message },
        { status: 500, headers: { "Access-Control-Allow-Origin": "*" } },
      );
    }

    if (schedulesRes.error) {
      console.error("[api/cars/available] Error querying car_schedules:", schedulesRes.error);
      return NextResponse.json(
        { success: false, error: schedulesRes.error.message },
        { status: 500, headers: { "Access-Control-Allow-Origin": "*" } },
      );
    }

    const busyIds = new Set<number>();

    for (const b of bookingsRes.data ?? []) {
      if (!b.car_id || !b.start_date || !b.end_date) continue;
      const bStart = wallClockTimestamp(b.start_date, b.pickup_time || "00:00:00");
      const bEnd = wallClockTimestamp(b.end_date, b.return_time || "23:59:59");
      if (reqStartTs < bEnd && reqEndTs > bStart) {
        busyIds.add(b.car_id);
      }
    }

    for (const s of schedulesRes.data ?? []) {
      if (!s.car_id || !s.start_date || !s.end_date) continue;
      const sStart = wallClockTimestamp(s.start_date, s.start_time || "00:00:00");
      const sEnd = wallClockTimestamp(s.end_date, s.end_time || "23:59:59");
      if (reqStartTs < sEnd && reqEndTs > sStart) {
        busyIds.add(s.car_id);
      }
    }

    // 3. Filter out busy vehicles
    const available = cars.filter((car) => !busyIds.has(car.id));

    // 4. Format available units for frontend / bots / Messenger
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.NEXT_PUBLIC_SITE_URL ??
      "https://instacarbookings.com";

    const formattedCars = available.map((car) => {
      const brand = car.brand || "Vehicle";
      const model = car.model || "";
      const name = `${brand} ${model}`.trim();
      const primaryPhoto = car.image_path ? car.image_path.split(",")[0].trim() : "default.png";
      const photoUrl = carImageUrl(primaryPhoto || "default.png");
      const rawBranch = Array.isArray(car.branches) ? car.branches[0] : car.branches;
      const branchInfo = rawBranch as { id?: number; name?: string } | null | undefined;
      const branchName = branchInfo?.name ?? "Iloilo Main";
      const timeParams =
        (pickupTimeInfo.provided ? `&pickup_time=${encodeURIComponent(pickupTimeInfo.value.slice(0, 5))}` : "") +
        (returnTimeInfo.provided ? `&return_time=${encodeURIComponent(returnTimeInfo.value.slice(0, 5))}` : "");
      const userBookingPath = `/user/cars?search=${encodeURIComponent(name)}&car_id=${car.id}&start=${startDate}&end=${endDate}${timeParams}`;
      const directBookingUrl = `${appOrigin}/login?next=${encodeURIComponent(userBookingPath)}`;

      return {
        id: car.id,
        name,
        brand: car.brand,
        model: car.model,
        plate_number: car.plate_number ?? null,
        type: car.type || "Sedan",
        transmission: car.transmission || "Automatic",
        capacity: car.capacity ?? 5,
        fuel_type: car.fuel_type || "Gasoline",
        color: car.color || null,
        branch_id: car.branch_id ?? branchInfo?.id ?? null,
        branch_name: branchName,
        branch: branchName,
        photo_url: photoUrl,
        image_url: photoUrl,
        rate_per_day: `${formatCurrency(car.price_24_hours)}/day`,
        price_10_hours: car.price_10_hours ?? 0,
        price_12_hours: car.price_12_hours ?? 0,
        price_24_hours: car.price_24_hours ?? 0,
        ext_price_1_6: car.ext_price_1_6 ?? 0,
        ext_price_7_10: car.ext_price_7_10 ?? 0,
        ext_price_11_12: car.ext_price_11_12 ?? 0,
        ext_price_13_24: car.ext_price_13_24 ?? 0,
        booking_url: directBookingUrl,
      };
    });

    return NextResponse.json(
      {
        success: true,
        query: queryMeta,
        total_available: formattedCars.length,
        available_cars: formattedCars,
      },
      {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (err: unknown) {
    console.error("[api/cars/available] Unexpected error:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500, headers: { "Access-Control-Allow-Origin": "*" } },
    );
  }
}
