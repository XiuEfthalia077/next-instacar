"use client";

import * as React from "react";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Car,
  Clock,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/common/date-picker";
import { TimePicker } from "@/components/common/time-picker";
import { CarImage } from "@/components/marketing/car-image";
import { manilaToday, wallClockTimestamp } from "@/lib/datetime";
import { getRateName } from "@/lib/pricing";
import { carImageUrl } from "@/lib/storage";
import type { BlockedRange } from "@/components/common/availability-calendar";
import { cn } from "@/lib/utils";

export type BlockedTimeRange = BlockedRange & {
  pickupTime?: string | null;
  returnTime?: string | null;
};

export interface VehicleTypeOption {
  value: string;
  label: string;
  seatsLabel: string;
}

export interface FleetCarSummary {
  type?: string | null;
  brand?: string | null;
  model?: string | null;
  capacity?: number | null;
  image_path?: string | null;
}

const STANDARD_VEHICLE_CATEGORIES: Array<{
  value: string;
  label: string;
  defaultSeats: string;
}> = [
  { value: "Hatchback", label: "Hatchback", defaultSeats: "4–5 Seats" },
  { value: "Sedan", label: "Sedan", defaultSeats: "5 Seats" },
  { value: "MPV", label: "MPV", defaultSeats: "7 Seats" },
  { value: "SUV", label: "SUV", defaultSeats: "7 Seats" },
  { value: "Van", label: "Van", defaultSeats: "12–15 Seats" },
  { value: "Pickup", label: "Pickup", defaultSeats: "5 Seats" },
];

/**
 * Pure date helper: adds `days` calendar days to a `YYYY-MM-DD` string.
 */
export function addDays(dateStr: string, days: number): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + days);
  return new Date(utc).toISOString().slice(0, 10);
}

/**
 * Smart pre-filled default search dates (tomorrow -> day after tomorrow, 09:00 -> 09:00).
 */
export function getDefaultSearchDates(): {
  pickupDate: string;
  returnDate: string;
  pickupTime: string;
  returnTime: string;
} {
  const today = manilaToday();
  const pickupDate = addDays(today, 1);
  const returnDate = addDays(today, 2);
  return {
    pickupDate,
    returnDate,
    pickupTime: "09:00",
    returnTime: "09:00",
  };
}

/**
 * Normalizes a car's database `type` (including legacy "MPV / Van" and "Pickup Truck")
 * into discrete customer-facing categories.
 */
export function resolveCarCategory(car: FleetCarSummary): string {
  const raw = (car.type || "").trim();
  const lower = raw.toLowerCase();

  if (!lower) return "Sedan";
  if (lower.includes("pickup")) return "Pickup";
  if (lower === "mpv / van" || lower === "mpv/van") {
    const cap = Number(car.capacity ?? 0);
    const modelLower = (car.model || "").toLowerCase();
    if (
      cap >= 10 ||
      modelLower.includes("urvan") ||
      modelLower.includes("hiace") ||
      modelLower.includes("van")
    ) {
      return "Van";
    }
    return "MPV";
  }
  if (lower.includes("hatchback")) return "Hatchback";
  if (lower.includes("sedan")) return "Sedan";
  if (lower.includes("mpv")) return "MPV";
  if (lower.includes("van")) return "Van";
  if (lower.includes("suv")) return "SUV";

  return raw;
}

/**
 * Checks whether a car matches a selected category filter.
 */
export function matchesVehicleType(car: FleetCarSummary, selectedType: string): boolean {
  if (!selectedType || selectedType === "All") return true;
  const filterLower = selectedType.trim().toLowerCase();
  const resolved = resolveCarCategory(car).toLowerCase();
  if (resolved === filterLower) return true;

  const rawLower = (car.type || "").trim().toLowerCase();
  if (filterLower === "pickup" && rawLower.includes("pickup")) return true;
  return rawLower === filterLower;
}

/**
 * Derives Step 1 category options with seating capacity labels from the active fleet.
 */
export function deriveVehicleTypeOptions(cars?: FleetCarSummary[]): VehicleTypeOption[] {
  if (!cars || cars.length === 0) {
    return [
      { value: "All", label: "All Cars", seatsLabel: "4–15 Seats" },
      ...STANDARD_VEHICLE_CATEGORIES.map((c) => ({
        value: c.value,
        label: c.label,
        seatsLabel: c.defaultSeats,
      })),
    ];
  }

  const capacitiesByType = new Map<string, number[]>();
  const allCapacities: number[] = [];

  for (const car of cars) {
    const cap = Number(car.capacity ?? 0);
    if (cap > 0) allCapacities.push(cap);
    const cat = resolveCarCategory(car);
    const existing = capacitiesByType.get(cat) ?? [];
    if (cap > 0) existing.push(cap);
    capacitiesByType.set(cat, existing);
  }

  const formatSeats = (caps: number[], fallback: string): string => {
    if (caps.length === 0) return fallback;
    const min = Math.min(...caps);
    const max = Math.max(...caps);
    return min === max ? `${min} Seats` : `${min}–${max} Seats`;
  };

  const options: VehicleTypeOption[] = [
    {
      value: "All",
      label: "All Cars",
      seatsLabel: formatSeats(allCapacities, "All Capacities"),
    },
  ];

  const seen = new Set<string>(["All"]);
  for (const std of STANDARD_VEHICLE_CATEGORIES) {
    const caps = capacitiesByType.get(std.value);
    if (caps !== undefined) {
      seen.add(std.value);
      options.push({
        value: std.value,
        label: std.label,
        seatsLabel: formatSeats(caps, std.defaultSeats),
      });
    }
  }

  for (const [cat, caps] of capacitiesByType.entries()) {
    if (seen.has(cat)) continue;
    seen.add(cat);
    options.push({
      value: cat,
      label: cat,
      seatsLabel: formatSeats(caps, "5 Seats"),
    });
  }

  return options;
}

/**
 * Always returns `All Cars` + the 6 core quick-category tiles for the Screen 1 "Our Fleet" strip
 * using fleet-derived seat ranges when available.
 */
export function deriveHeroFleetTiles(
  cars?: FleetCarSummary[],
  includeAll = true,
): VehicleTypeOption[] {
  const derived = deriveVehicleTypeOptions(cars);
  const byValue = new Map(derived.map((o) => [o.value.toLowerCase(), o]));
  const allOption = byValue.get("all") ?? {
    value: "All",
    label: "All Cars",
    seatsLabel: "4–15 Seats",
  };

  const sixCategories = STANDARD_VEHICLE_CATEGORIES.map((std) => {
    const match = byValue.get(std.value.toLowerCase());
    return {
      value: std.value,
      label: std.label,
      seatsLabel: match ? match.seatsLabel : std.defaultSeats,
    };
  });

  return includeAll ? [allOption, ...sixCategories] : sixCategories;
}

export interface RentalDurationSummary {
  valid: boolean;
  totalHours: number;
  label: string;
  tierLabel: string;
  error?: string;
}

/**
 * Calculates total rental duration from pick-up and return date + time.
 */
export function calculateRentalDuration(
  pickupDate?: string,
  pickupTime?: string,
  returnDate?: string,
  returnTime?: string,
): RentalDurationSummary | null {
  if (!pickupDate || !returnDate) return null;

  const startMs = wallClockTimestamp(pickupDate, pickupTime || "09:00");
  const endMs = wallClockTimestamp(returnDate, returnTime || "09:00");
  const diffMs = endMs - startMs;

  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      valid: false,
      totalHours: 0,
      label: "Invalid duration",
      tierLabel: "",
      error: "Return date & time must be after pick-up date & time.",
    };
  }

  const totalMinutes = Math.round(diffMs / 60_000);
  const totalHours = Math.round((totalMinutes / 60) * 100) / 100;
  const days = Math.floor(totalMinutes / (24 * 60));
  const remainingMinutesAfterDays = totalMinutes % (24 * 60);
  const hours = Math.floor(remainingMinutesAfterDays / 60);
  const minutes = remainingMinutesAfterDays % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? "Day" : "Days"}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "Hour" : "Hours"}`);
  if (minutes > 0 && days === 0) parts.push(`${minutes} Min${minutes === 1 ? "" : "s"}`);

  const hoursSummary =
    totalMinutes % 60 === 0
      ? `${Math.round(totalHours)} ${Math.round(totalHours) === 1 ? "Hour" : "Hours"}`
      : `${totalHours.toFixed(1)} Hours`;

  const label =
    days > 0 ? `${parts.join(" ")} (${hoursSummary})` : parts.join(" ") || hoursSummary;

  return {
    valid: true,
    totalHours,
    label,
    tierLabel: getRateName(totalHours),
  };
}

/**
 * Checks if a requested pick-up/return window overlaps any blocked booking or schedule,
 * respecting pickup & return times on boundary dates.
 */
export function hasBlockedRangeConflict(
  ranges: BlockedTimeRange[],
  pickupDate: string,
  pickupTime?: string | null,
  returnDate?: string,
  returnTime?: string | null,
): boolean {
  if (!pickupDate || !returnDate || ranges.length === 0) return false;

  const reqStart = wallClockTimestamp(pickupDate, pickupTime || "00:00:00");
  const reqEnd = wallClockTimestamp(returnDate, returnTime || "23:59:59");

  return ranges.some((r) => {
    const bStart = wallClockTimestamp(r.start, r.pickupTime || "00:00:00");
    const bEnd = wallClockTimestamp(r.end, r.returnTime || "23:59:59");
    return reqStart < bEnd && reqEnd > bStart;
  });
}

/**
 * Screen 1 Hero Banner Card + 3-Badge Trust Strip (shared across /, /availability, /user/cars).
 */
export function ExploreHeroBanner({
  totalFleetCount,
  featuredCar,
  onOpenMobileSearch,
  desktopSearchTargetId = "book-now-search",
  secondaryHref,
  secondaryLabel,
  className,
}: {
  totalFleetCount: number;
  featuredCar?: FleetCarSummary | null;
  onOpenMobileSearch: () => void;
  desktopSearchTargetId?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  className?: string;
}) {
  const firstPhoto = featuredCar?.image_path
    ? featuredCar.image_path.split(",")[0]?.trim()
    : "";
  const heroImageUrl = carImageUrl(firstPhoto || "default.png");
  const featuredLabel = featuredCar
    ? [featuredCar.brand, featuredCar.model].filter(Boolean).join(" ") || "InstaCar Fleet"
    : "InstaCar Fleet";

  const handleBookNowClick = () => {
    const el = document.getElementById(desktopSearchTargetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    onOpenMobileSearch();
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Screen 1 Hero Banner Card */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-lg">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              "radial-gradient(circle at 80% 35%, rgba(255,204,0,0.16), transparent 60%)",
          }}
        />

        <div className="relative grid grid-cols-1 md:grid-cols-12 items-center gap-6 p-5 sm:p-7 lg:p-9">
          {/* Left Copy & Book Now Pill CTA */}
          <div className="md:col-span-7 text-left space-y-3.5">
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-foreground leading-[1.1]">
              <span className="text-amber-500 dark:text-[#ffcc00]">Book Now</span>
              <br />
              Rent a Car for Your Next Trip
            </h1>

            <p className="max-w-xl text-xs sm:text-sm md:text-base text-muted-foreground leading-relaxed">
              Transparent 10H, 12H &amp; 24H rates across Iloilo &amp; Panay — thoroughly pre-inspected for self-drive or with-driver delivery.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {/* Book Now scrolls smoothly to inline filter bar when present, falling back to MobileSearchSheet */}
              <button
                type="button"
                onClick={handleBookNowClick}
                className="inline-flex items-center gap-2 rounded-full bg-[#ffcc00] px-6 sm:px-7 py-3 text-sm font-black text-black shadow-lg transition-all hover:bg-[#ffd633] hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Search className="size-4 stroke-[2.5]" />
                <span>Book Now</span>
              </button>

              {secondaryHref && secondaryLabel && (
                <Link
                  href={secondaryHref}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-5 py-3 text-xs sm:text-sm font-bold text-foreground transition-all hover:bg-muted hover:border-[#ffcc00]/60"
                >
                  <span>{secondaryLabel}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Right Clean Vehicle Visual (hidden on very small phones so text is never blocked) */}
          <div className="hidden sm:block md:col-span-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border/80 bg-black/50 shadow-md">
              <CarImage
                src={heroImageUrl}
                alt={featuredLabel}
                className="size-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white">
                <span className="truncate">{featuredLabel}</span>
                <span className="rounded-full bg-[#ffcc00] px-2.5 py-0.5 text-[10px] font-black text-black shrink-0">
                  10H • 12H • 24H
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Badge Trust Strip (Visible on Mobile & Desktop) */}
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ffcc00]/50 bg-[#ffcc00]/15 px-3.5 py-1.5 text-[11px] sm:text-xs font-black text-amber-700 dark:text-[#ffcc00] shadow-xs">
          <Sparkles className="size-3.5 shrink-0" />
          <span>
            {totalFleetCount > 0
              ? `${totalFleetCount} Vehicles Available`
              : "Full Fleet Available"}
          </span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-foreground shadow-xs">
          <ShieldCheck className="size-3.5 shrink-0 text-[#ffcc00]" />
          <span>LTFRB/LTO Compliant</span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-foreground shadow-xs">
          <Users className="size-3.5 shrink-0 text-[#ffcc00]" />
          <span>Self-Drive &amp; With Driver</span>
        </span>
      </div>
    </div>
  );
}

/**
 * Screen 1 "Our Fleet" Horizontal Quick-Category Strip.
 */
export function OurFleetCategoryStrip({
  categories,
  selectedType = "All",
  onSelectCategory,
  getHref,
  viewAllHref,
  onViewAllClick,
  className,
}: {
  categories: VehicleTypeOption[];
  selectedType?: string;
  onSelectCategory?: (value: string) => void;
  getHref?: (value: string) => string;
  viewAllHref?: string;
  onViewAllClick?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card/80 p-3.5 sm:p-4 text-left shadow-xs",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-foreground flex items-center gap-1.5">
          <Car className="size-4 text-[#ffcc00]" />
          <span>Our Fleet</span>
        </h2>

        {viewAllHref ? (
          <Link
            href={viewAllHref}
            onClick={onViewAllClick}
            className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-[#ffcc00] hover:underline"
          >
            <span>View All</span>
            <ArrowRight className="size-3.5" />
          </Link>
        ) : onViewAllClick ? (
          <button
            type="button"
            onClick={onViewAllClick}
            className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-[#ffcc00] hover:underline cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-1">
        {categories.map((cat) => {
          const isSelected = selectedType.toLowerCase() === cat.value.toLowerCase();
          const tileClass = cn(
            "group flex shrink-0 min-w-[104px] sm:min-w-[118px] flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all active:scale-[0.98] cursor-pointer",
            isSelected
              ? "border-[#ffcc00] bg-[#ffcc00]/15 ring-1 ring-[#ffcc00]"
              : "border-border/80 bg-background/70 hover:border-[#ffcc00] hover:bg-[#ffcc00]/10",
          );

          const inner = (
            <>
              <div
                className={cn(
                  "mb-1 flex size-8 items-center justify-center rounded-lg transition-colors",
                  isSelected
                    ? "bg-[#ffcc00] text-black"
                    : "bg-[#ffcc00]/15 text-amber-600 dark:text-[#ffcc00] group-hover:bg-[#ffcc00] group-hover:text-black",
                )}
              >
                <Car className="size-4" />
              </div>
              <span className="text-xs font-black text-foreground whitespace-nowrap">
                {cat.label}
              </span>
              <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                {cat.seatsLabel}
              </span>
            </>
          );

          if (getHref) {
            return (
              <Link key={cat.value} href={getHref(cat.value)} className={tileClass}>
                {inner}
              </Link>
            );
          }

          return (
            <button
              key={cat.value}
              type="button"
              onClick={() => onSelectCategory?.(cat.value)}
              className={tileClass}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Exact search results heading & subheading required by Section 7.
 */
export function SearchResultsBanner({
  count,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#ffcc00]/40 bg-[#ffcc00]/10 px-4 py-3 sm:px-5 sm:py-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-black tracking-tight text-foreground">
            Available Vehicles for Your Selected Dates
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-muted-foreground">
            Here are the vehicles available for your selected rental dates.
          </p>
        </div>
        {typeof count === "number" && (
          <span className="inline-flex items-center rounded-full bg-[#ffcc00] px-3 py-1 text-xs font-black text-black shadow-xs">
            {count} {count === 1 ? "Vehicle" : "Vehicles"} Available
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Exact empty state required by Section 7 when no vehicles are available for the searched dates.
 */
export function NoVehiclesAvailableState({
  onModifySearch,
  modifyHref,
  className,
}: {
  onModifySearch?: () => void;
  modifyHref?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-dashed border-border bg-card px-5 py-10 text-center space-y-4 shadow-xs",
        className,
      )}
    >
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#ffcc00]/15 text-amber-600 dark:text-[#ffcc00]">
        <Car className="size-6" />
      </div>

      <div className="mx-auto max-w-lg space-y-1.5">
        <h3 className="text-base sm:text-lg font-black text-foreground">
          No Vehicles Available
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          Sorry, no vehicles are available for your selected dates. Please try adjusting your
          rental dates or contact us for assistance.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {onModifySearch ? (
          <Button
            type="button"
            onClick={onModifySearch}
            className="h-10 rounded-xl bg-[#ffcc00] px-5 text-xs font-black text-black shadow-sm hover:bg-[#ffd633] cursor-pointer"
          >
            <RotateCcw className="size-3.5 mr-1.5" />
            Modify Search
          </Button>
        ) : modifyHref ? (
          <a
            href={modifyHref}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ffcc00] px-5 text-xs font-black text-black shadow-sm hover:bg-[#ffd633]"
          >
            <RotateCcw className="size-3.5" />
            <span>Modify Search</span>
          </a>
        ) : null}

        <a
          href="tel:09915907335"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-4 text-xs font-bold text-foreground hover:border-[#ffcc00] hover:bg-muted transition-colors"
        >
          <Phone className="size-3.5 text-[#ffcc00]" />
          <span>Call 0991 590 7335</span>
        </a>

        <a
          href="tel:09175540394"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-4 text-xs font-bold text-foreground hover:border-[#ffcc00] hover:bg-muted transition-colors"
        >
          <Phone className="size-3.5 text-[#ffcc00]" />
          <span>Call 0917 554 0394</span>
        </a>
      </div>
    </div>
  );
}

/**
 * Compact, Zero-Scroll, Pre-Filled Mobile Bottom Sheet Two-Step Search Modal (Screen #8).
 */
export function MobileSearchSheet({
  open,
  onOpenChange,
  initialType = "All",
  initialPickupDate = "",
  initialReturnDate = "",
  initialPickupTime = "",
  initialReturnTime = "",
  vehicleTypes,
  targetPath = "/user/cars",
  hashTarget,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType?: string;
  initialPickupDate?: string;
  initialReturnDate?: string;
  initialPickupTime?: string;
  initialReturnTime?: string;
  vehicleTypes?: VehicleTypeOption[];
  targetPath?: string;
  hashTarget?: string;
}) {
  const router = useRouter();

  const categoryOptions = useMemo(
    () => (vehicleTypes && vehicleTypes.length > 0 ? vehicleTypes : deriveVehicleTypeOptions()),
    [vehicleTypes],
  );

  const smartDefaults = useMemo(() => getDefaultSearchDates(), []);

  const [selectedType, setSelectedType] = useState(initialType || "All");
  const [pickupDate, setPickupDate] = useState(
    initialPickupDate || smartDefaults.pickupDate,
  );
  const [returnDate, setReturnDate] = useState(
    initialReturnDate || smartDefaults.returnDate,
  );
  const [pickupTime, setPickupTime] = useState(
    initialPickupTime || smartDefaults.pickupTime,
  );
  const [returnTime, setReturnTime] = useState(
    initialReturnTime || smartDefaults.returnTime,
  );

  useEffect(() => {
    setSelectedType(initialType || "All");
  }, [initialType]);

  useEffect(() => {
    setPickupDate(initialPickupDate || smartDefaults.pickupDate);
  }, [initialPickupDate, smartDefaults.pickupDate]);

  useEffect(() => {
    setReturnDate(initialReturnDate || smartDefaults.returnDate);
  }, [initialReturnDate, smartDefaults.returnDate]);

  useEffect(() => {
    setPickupTime(initialPickupTime || smartDefaults.pickupTime);
  }, [initialPickupTime, smartDefaults.pickupTime]);

  useEffect(() => {
    setReturnTime(initialReturnTime || smartDefaults.returnTime);
  }, [initialReturnTime, smartDefaults.returnTime]);

  const duration = useMemo(
    () => calculateRentalDuration(pickupDate, pickupTime, returnDate, returnTime),
    [pickupDate, pickupTime, returnDate, returnTime],
  );

  const handleApply = () => {
    if (duration && !duration.valid) return;

    const params = new URLSearchParams();
    if (selectedType && selectedType !== "All") params.set("type", selectedType);
    if (pickupDate) params.set("pickup_date", pickupDate);
    if (returnDate) params.set("return_date", returnDate);
    if (pickupDate && pickupTime) params.set("pickup_time", pickupTime);
    if (returnDate && returnTime) params.set("return_time", returnTime);

    onOpenChange(false);
    const qs = params.toString();
    const hash = hashTarget ? `#${hashTarget}` : "";
    const url = `${targetPath}${qs ? `?${qs}` : ""}${hash}`;
    router.push(url);

    if (hashTarget) {
      setTimeout(() => {
        document.getElementById(hashTarget)?.scrollIntoView({ behavior: "smooth" });
      }, 150);
    }
  };

  const handleReset = () => {
    setSelectedType("All");
    setPickupDate(smartDefaults.pickupDate);
    setReturnDate(smartDefaults.returnDate);
    setPickupTime(smartDefaults.pickupTime);
    setReturnTime(smartDefaults.returnTime);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-[90vh] rounded-t-3xl border-t border-border bg-card p-0 sm:max-w-xl sm:mx-auto flex flex-col overflow-hidden"
      >
        {/* Handle */}
        <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-muted-foreground/30 shrink-0" />

        {/* Compact Header */}
        <SheetHeader className="px-4 pt-2.5 pb-2.5 border-b border-border text-left shrink-0">
          <div className="flex items-center justify-between pr-8">
            <div>
              <SheetTitle className="text-base font-black tracking-tight text-foreground flex items-center gap-2">
                <Search className="size-4 text-[#ffcc00]" />
                <span>Search &amp; Book Fleet</span>
              </SheetTitle>
              <SheetDescription className="text-[11px] text-muted-foreground mt-0.5">
                Find available vehicles by type, dates, and time.
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-xs text-muted-foreground hover:text-foreground font-semibold"
              onClick={handleReset}
            >
              Reset
            </Button>
          </div>
        </SheetHeader>

        {/* Compact Zero-Scroll Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* STEP 1 – SELECT VEHICLE TYPE */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Car className="size-3.5 text-[#ffcc00]" />
              <span>STEP 1 – SELECT VEHICLE TYPE</span>
            </label>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                <Car className="size-3.5 text-[#ffcc00]" />
                <span>Filter by Type</span>
              </label>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-xs font-semibold text-foreground outline-none transition-all duration-200 focus:border-[#ffcc00] focus:ring-1 focus:ring-[#ffcc00]/50 dark:bg-[#121417]"
              >
                <option value="All">All Types</option>
                {categoryOptions
                  .filter((c) => c.value !== "All")
                  .map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label} ({cat.seatsLabel})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* STEP 2 – SELECT RENTAL DATE & TIME (2-Column Grid) */}
          <div className="space-y-2.5 border-t border-border/60 pt-3">
            <label className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Calendar className="size-3.5 text-[#ffcc00]" />
              <span>STEP 2 – SELECT RENTAL DATE &amp; TIME</span>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Pick-Up Date
                </span>
                <DatePicker
                  value={pickupDate}
                  onChange={(d) => {
                    setPickupDate(d);
                    if (d && (!returnDate || returnDate <= d)) {
                      setReturnDate(addDays(d, 1));
                    }
                  }}
                  placeholder="Select pickup"
                />
              </div>

              <div>
                <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Pick-Up Time
                </span>
                <TimePicker
                  value={pickupTime}
                  onChange={setPickupTime}
                  placeholder="Pickup time"
                />
              </div>

              <div>
                <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Return Date
                </span>
                <DatePicker
                  value={returnDate}
                  onChange={setReturnDate}
                  minDate={pickupDate}
                  placeholder="Select return"
                />
              </div>

              <div>
                <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Return Time
                </span>
                <TimePicker
                  value={returnTime}
                  onChange={setReturnTime}
                  placeholder="Return time"
                />
              </div>
            </div>

            {/* Automatic Total Rental Duration Display */}
            {duration && (
              <div
                className={cn(
                  "rounded-2xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2",
                  duration.valid
                    ? "border-[#ffcc00]/40 bg-[#ffcc00]/10 text-foreground"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-500",
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="size-4 shrink-0 text-[#ffcc00]" />
                  <div className="min-w-0">
                    <span className="block text-[9px] font-black uppercase tracking-wider text-muted-foreground">
                      Total Rental Duration
                    </span>
                    <span className="font-black text-xs truncate block">
                      {duration.valid ? duration.label : duration.error}
                    </span>
                  </div>
                </div>
                {duration.valid && duration.tierLabel && (
                  <span className="shrink-0 rounded-full bg-[#ffcc00] px-2.5 py-0.5 text-[10px] font-black text-black">
                    {duration.tierLabel}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Action Footer */}
        <div className="border-t border-border bg-card/95 p-3.5 backdrop-blur-md pb-[calc(0.875rem+env(safe-area-inset-bottom))] shrink-0">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="col-span-1 flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-3 text-xs font-semibold text-muted-foreground transition hover:border-[#ffcc00] hover:text-foreground hover:bg-muted/40 cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              <span>Reset Filters</span>
            </button>
            <Button
              type="button"
              disabled={Boolean(duration && !duration.valid)}
              onClick={handleApply}
              className="col-span-2 h-11 w-full rounded-2xl bg-[#ffcc00] text-sm font-black text-black shadow-lg hover:bg-[#ffd633] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Search className="size-4 stroke-[2.5]" />
              <span>Search Available Vehicles</span>
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
