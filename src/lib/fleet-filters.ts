import { manilaToday, wallClockTimestamp } from "@/lib/datetime";
import { getRateName } from "@/lib/pricing";

export type BlockedTimeRange = {
  start: string;
  end: string;
  reason?: string;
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
