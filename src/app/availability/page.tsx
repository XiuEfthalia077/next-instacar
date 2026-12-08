import type { Metadata } from "next";
import { connection } from "next/server";

import { SiteNavbar } from "@/components/marketing/site-navbar";
import { SiteFooter } from "@/components/marketing/site-footer";
import { PublicAvailabilityView } from "@/components/marketing/public-availability-view";
import type { BlockedTimeRange } from "@/components/mobile/mobile-search-sheet";
import { ACTIVE_CAR_STATUSES, OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import type { CarWithOwner } from "@/lib/data/cars";
import { manilaToday } from "@/lib/datetime";
import { getAdminClient } from "@/lib/supabase-admin";
import { getSupabase } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Check Car Availability & Fleet Schedule",
  description:
    "Check real-time car rental availability, browse our fleet, and view vehicle calendar schedules before booking.",
};

export const instant = false;

function firstParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? "" : val ?? "";
}

export default async function PublicAvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const initialCarParam = params.car || params.car_id;
  const initialCarId = initialCarParam ? Number(initialCarParam) : undefined;
  const initialType = firstParam(params.type) || "All";
  const initialPickupDate = firstParam(params.pickup_date);
  const initialReturnDate = firstParam(params.return_date);
  const initialPickupTime = firstParam(params.pickup_time);
  const initialReturnTime = firstParam(params.return_time);

  const todayStr = manilaToday();
  const client = getAdminClient() ?? (await getSupabase());

  // 1. Fetch active fleet, bookings (with boundary times), and car_schedules
  const [carsRes, bookingsRes, schedulesRes] = await Promise.all([
    client
      .from("cars")
      .select(`
        *,
        branches!cars_branch_id_fkey ( id, name )
      `)
      .in("status", ACTIVE_CAR_STATUSES)
      .order("price_24_hours", { ascending: true }),
    client
      .from("bookings")
      .select("car_id, start_date, end_date, pickup_time, return_time, status")
      .in("status", OPEN_BOOKING_STATUSES)
      .gte("end_date", todayStr),
    client
      .from("car_schedules")
      .select("car_id, start_date, end_date, start_time, end_time, reason")
      .gte("end_date", todayStr),
  ]);

  const cars = (carsRes.data || []) as CarWithOwner[];
  const activeBookings = (bookingsRes.data || []) as Array<{
    car_id: number;
    start_date: string | null;
    end_date: string | null;
    pickup_time: string | null;
    return_time: string | null;
    status: string;
  }>;
  const activeSchedules = (schedulesRes.data || []) as Array<{
    car_id: number;
    start_date: string;
    end_date: string;
    start_time?: string | null;
    end_time?: string | null;
    reason: string;
  }>;

  // Build blocked date & time ranges per car
  const blockedRangesByCar: Record<number, BlockedTimeRange[]> = {};

  for (const b of activeBookings) {
    if (!b.start_date || !b.end_date) continue;
    if (!blockedRangesByCar[b.car_id]) {
      blockedRangesByCar[b.car_id] = [];
    }
    blockedRangesByCar[b.car_id].push({
      start: b.start_date,
      end: b.end_date,
      reason: "Booked",
      pickupTime: b.pickup_time,
      returnTime: b.return_time,
    });
  }

  for (const s of activeSchedules) {
    if (!s.start_date || !s.end_date) continue;
    if (!blockedRangesByCar[s.car_id]) {
      blockedRangesByCar[s.car_id] = [];
    }
    blockedRangesByCar[s.car_id].push({
      start: s.start_date,
      end: s.end_date,
      reason: s.reason || "Maintenance",
      pickupTime: s.start_time,
      returnTime: s.end_time,
    });
  }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground transition-colors selection:bg-[#ffcc00] selection:text-black">
      <SiteNavbar />
      <main className="overflow-x-hidden pb-28 md:pb-16">
        <PublicAvailabilityView
          cars={cars}
          blockedRangesByCar={blockedRangesByCar}
          initialCarId={initialCarId}
          initialType={initialType}
          initialPickupDate={initialPickupDate}
          initialReturnDate={initialReturnDate}
          initialPickupTime={initialPickupTime}
          initialReturnTime={initialReturnTime}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
