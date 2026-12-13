import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";

import { ContactSection } from "@/components/marketing/contact-section";
import { Features } from "@/components/marketing/features";
import { FeaturedCarsCarousel } from "@/components/marketing/featured-cars-carousel";
import { Hero } from "@/components/marketing/hero";
import { LandingAvailabilitySection } from "@/components/marketing/landing-availability-section";
import { ReviewsSection, type ReviewItem } from "@/components/marketing/reviews-section";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteNavbar } from "@/components/marketing/site-navbar";
import { GuestConversionModal } from "@/components/customer/guest-conversion-modal";
import { getSiteStats } from "@/lib/public-stats";
import { getSupabase, getSession } from "@/lib/auth";
import { getAdminClient } from "@/lib/supabase-admin";
import type { CarWithOwner } from "@/lib/data/cars";
import { ACTIVE_CAR_STATUSES, OPEN_BOOKING_STATUSES } from "@/lib/data/legacy-status";
import { manilaToday } from "@/lib/datetime";
import type { BlockedTimeRange } from "@/components/mobile/mobile-search-sheet";

export const metadata: Metadata = {
  title: {
    absolute: "InstaCar | Reliable Local Car Rentals — Simple, Fast, Transparent",
  },
  description:
    "Book a car online with InstaCar. Clear daily rates, inspected vehicles, and straightforward handoffs across Iloilo and Panay.",
};

export default async function HomePage() {
  await connection();
  const todayStr = manilaToday();
  const client = getAdminClient() ?? (await getSupabase());

  const [stats, carsRes, bookingsRes, schedulesRes, session] = await Promise.all([
    getSiteStats(),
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
    getSession().catch(() => null),
  ]);

  const isLoggedIn = !!session?.userId;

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

  // Build blocked date ranges per car for the interactive calendar & time-boundary checks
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

  // Fetch approved customer reviews
  let initialReviews: ReviewItem[] = [];
  try {
    const { data } = await client
      .from("reviews")
      .select(`
        id,
        rating,
        review_title,
        review_text,
        image_url,
        created_at,
        users!reviews_user_id_fkey ( name ),
        bookings!reviews_booking_id_fkey (
          car_id,
          cars!bookings_car_id_fkey ( id, brand, model )
        )
      `)
      .in("status", ["approved", "replied"])
      .order("created_at", { ascending: false })
      .limit(50);

    if (data && data.length > 0) {
      initialReviews = (data as unknown as Array<{
        id: number;
        rating: number | null;
        review_title: string | null;
        review_text: string | null;
        image_url: string | null;
        created_at: string | null;
        users: { name: string | null } | null;
        bookings: {
          car_id: number | null;
          cars: { id: number | null; brand: string | null; model: string | null } | null;
        } | null;
      }>).map((r) => {
        const carName =
          [r.bookings?.cars?.brand, r.bookings?.cars?.model].filter(Boolean).join(" ") ||
          "Rental Vehicle";
        const dateStr = r.created_at
          ? new Date(r.created_at).toLocaleDateString("en-US", {
              month: "short",
              year: "numeric",
            })
          : "Recent Trip";

        return {
          id: r.id,
          carId: r.bookings?.cars?.id || r.bookings?.car_id || null,
          authorName: r.users?.name || "Verified Customer",
          rating: r.rating || 5,
          date: dateStr,
          carName,
          title: r.review_title || "Verified Rental Experience",
          text: r.review_text || "",
          verified: true,
          photoUrl: r.image_url,
        };
      });
    }
  } catch {
    initialReviews = [];
  }

  const popularCarIds = new Set(stats.popular_cars.map((car) => car.id));
  const carouselCars = [
    ...stats.popular_cars,
    ...cars
      .filter((car) => !popularCarIds.has(car.id))
      .map((car) => ({
        id: car.id,
        brand: car.brand,
        model: car.model,
        type: car.type,
        fuel_type: car.fuel_type,
        transmission: car.transmission,
        capacity: car.capacity,
        image_path: car.image_path,
        price_24_hours: car.price_24_hours,
        price_12_hours: car.price_12_hours,
        price_10_hours: car.price_10_hours,
        plate_number: car.plate_number,
        status: car.status,
        total_bookings: 0,
      })),
  ];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-background font-sans text-foreground transition-colors selection:bg-[#ffcc00] selection:text-black">
      <SiteNavbar session={session} />

      <main className="w-full max-w-full overflow-x-hidden pb-24 md:pb-0">
        {/* 1. Hero & Search Widget */}
        <Hero todayStr={todayStr} totalFleetCount={cars.length} cars={cars} />

        {/* 2. Inspect Schedule & Book Instantly (Moved UP directly under Hero) */}
        <Suspense fallback={<div className="h-96 w-full animate-pulse bg-muted/20" />}>
          <LandingAvailabilitySection
            cars={cars}
            blockedRangesByCar={blockedRangesByCar}
            isLoggedIn={isLoggedIn}
          />
        </Suspense>

        {/* 3. Featured Cars Carousel (Moved DOWN after schedule) */}
        <FeaturedCarsCarousel cars={carouselCars} reviews={initialReviews} />

        {/* Features Showcase */}
        <Features />

        {/* Verified Customer Reviews */}
        <ReviewsSection initialReviews={initialReviews} />

        {/* Direct Contact & Inquiries */}
        <ContactSection />

        {/* Part 3: Guest-to-User Conversion Hook Modal */}
        <Suspense fallback={null}>
          <GuestConversionModal />
        </Suspense>
      </main>

      <SiteFooter />
    </div>
  );
}
