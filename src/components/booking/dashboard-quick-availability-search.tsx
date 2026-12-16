"use client";

import { useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  CalendarDays,
  Car,
  CheckCircle2,
  Clock,
  Fuel,
  Loader2,
  MapPin,
  RotateCcw,
  Search,
  Settings2,
  Users,
} from "lucide-react";

import { DatePicker } from "@/components/common/date-picker";
import { TimePicker, format12Hour } from "@/components/common/time-picker";
import { CarImage } from "@/components/marketing/car-image";
import type {
  ManualCarOption,
  ManualCustomerOption,
} from "@/components/admin/manual-booking-dialog";
import { formatPeso } from "@/lib/constants";
import { formatDate } from "@/lib/datetime";
import {
  addDays,
  calculateRentalDuration,
  type RentalDurationSummary,
} from "@/lib/fleet-filters";
import { calculatePriceByHours } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const ManualBookingDialog = dynamic(
  () =>
    import("@/components/admin/manual-booking-dialog").then(
      (m) => m.ManualBookingDialog,
    ),
  { ssr: false },
);

const VEHICLE_TYPE_OPTIONS = [
  { value: "All", label: "All Types" },
  { value: "Hatchback", label: "Hatchback" },
  { value: "Sedan", label: "Sedan" },
  { value: "MPV", label: "MPV" },
  { value: "SUV", label: "SUV" },
  { value: "Van", label: "Van" },
  { value: "Pickup", label: "Pickup" },
] as const;

const LABEL_CLASS =
  "mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground";

const SELECT_CLASS =
  "min-h-11 h-11 w-full rounded-2xl border border-border bg-card px-3 text-xs sm:text-sm font-semibold text-foreground outline-none transition-all duration-200 hover:border-[#ffcc00]/70 focus:border-[#ffcc00] focus:ring-1 focus:ring-[#ffcc00]/50 dark:bg-[#121417]";

const TIME_PICKER_CLASS =
  "[&_[data-timepicker-trigger='true']]:min-h-11 [&_[data-timepicker-trigger='true']]:h-11 [&_[data-timepicker-trigger='true']]:rounded-2xl [&_[data-timepicker-trigger='true']]:border-border [&_[data-timepicker-trigger='true']]:bg-card [&_[data-timepicker-trigger='true']]:dark:bg-[#121417]";

type AvailableCarItem = {
  id: number;
  name: string;
  brand: string | null;
  model: string | null;
  plate_number?: string | null;
  type: string | null;
  transmission: string | null;
  capacity: number | null;
  fuel_type: string | null;
  branch_id?: number | null;
  branch_name?: string | null;
  branch?: string | null;
  photo_url?: string | null;
  image_url?: string | null;
  price_10_hours: number;
  price_12_hours: number;
  price_24_hours: number;
  ext_price_1_6?: number | null;
  ext_price_7_10?: number | null;
  ext_price_11_12?: number | null;
  ext_price_13_24?: number | null;
};

type AvailableCarsResponse = {
  success?: boolean;
  error?: string;
  available_count?: number;
  total_available?: number;
  cars?: AvailableCarItem[];
  available_cars?: AvailableCarItem[];
};

type QueriedWindow = {
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  vehicleType: string;
  duration: RentalDurationSummary;
};

export interface DashboardQuickAvailabilitySearchProps {
  branchId: number | null;
  branchLabel?: string | null;
  customers: ManualCustomerOption[];
  cars: ManualCarOption[];
  defaultStartDate: string;
  defaultEndDate: string;
  defaultPickupTime?: string;
  defaultReturnTime?: string;
}

/**
 * Staff & Admin dashboard quick inquiry search widget.
 * Checks live fleet availability for a requested date/time window without
 * requiring customer info, and opens `ManualBookingDialog` pre-filled on click.
 */
export function DashboardQuickAvailabilitySearch({
  branchId,
  branchLabel,
  customers,
  cars,
  defaultStartDate,
  defaultEndDate,
  defaultPickupTime = "09:00",
  defaultReturnTime = "09:00",
}: DashboardQuickAvailabilitySearchProps) {
  const [vehicleType, setVehicleType] = useState<string>("All");
  const [pickupDate, setPickupDate] = useState<string>(defaultStartDate);
  const [pickupTime, setPickupTime] = useState<string>(defaultPickupTime);
  const [returnDate, setReturnDate] = useState<string>(defaultEndDate);
  const [returnTime, setReturnTime] = useState<string>(defaultReturnTime);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<AvailableCarItem[]>([]);
  const [availableCount, setAvailableCount] = useState<number>(0);
  const [queriedWindow, setQueriedWindow] = useState<QueriedWindow | null>(null);

  const [dialogMounted, setDialogMounted] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedCarId, setSelectedCarId] = useState<number | undefined>(undefined);

  const duration = useMemo(
    () => calculateRentalDuration(pickupDate, pickupTime, returnDate, returnTime),
    [pickupDate, pickupTime, returnDate, returnTime],
  );

  const mergedDialogCars = useMemo<ManualCarOption[]>(() => {
    const byId = new Map<number, ManualCarOption>();
    for (const car of cars) {
      byId.set(car.id, car);
    }
    for (const item of results) {
      if (!byId.has(item.id)) {
        byId.set(item.id, {
          id: item.id,
          brand: item.brand,
          model: item.model,
          plate_number: item.plate_number ?? null,
          type: item.type,
          price_10_hours: item.price_10_hours ?? null,
          price_12_hours: item.price_12_hours ?? null,
          price_24_hours: item.price_24_hours ?? null,
          ext_price_1_6: item.ext_price_1_6 ?? null,
          ext_price_7_10: item.ext_price_7_10 ?? null,
          ext_price_11_12: item.ext_price_11_12 ?? null,
          ext_price_13_24: item.ext_price_13_24 ?? null,
          busySlots: [],
        });
      }
    }
    return Array.from(byId.values());
  }, [cars, results]);

  const runSearch = useCallback(
    async (override?: Partial<QueriedWindow>) => {
      const targetPickupDate = override?.pickupDate ?? pickupDate;
      const targetPickupTime = override?.pickupTime ?? pickupTime;
      const targetReturnDate = override?.returnDate ?? returnDate;
      const targetReturnTime = override?.returnTime ?? returnTime;
      const targetType = override?.vehicleType ?? vehicleType;

      const checkDuration = calculateRentalDuration(
        targetPickupDate,
        targetPickupTime,
        targetReturnDate,
        targetReturnTime,
      );

      if (!targetPickupDate || !targetReturnDate || !checkDuration?.valid) {
        setError(
          checkDuration?.error ??
            "Please select valid pick-up and return dates and times.",
        );
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          start: targetPickupDate,
          end: targetReturnDate,
          pickup_time: targetPickupTime,
          return_time: targetReturnTime,
        });
        if (targetType && targetType !== "All") {
          params.set("type", targetType);
        }
        if (branchId !== null) {
          params.set("branch_id", String(branchId));
        }

        const res = await fetch(`/api/cars/available?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = (await res.json()) as AvailableCarsResponse;

        if (!res.ok || payload.success === false) {
          throw new Error(payload.error || "Unable to check availability right now.");
        }

        const list = Array.isArray(payload.cars)
          ? payload.cars
          : Array.isArray(payload.available_cars)
            ? payload.available_cars
            : [];
        const count =
          typeof payload.available_count === "number"
            ? payload.available_count
            : typeof payload.total_available === "number"
              ? payload.total_available
              : list.length;

        setResults(list);
        setAvailableCount(count);
        setQueriedWindow({
          pickupDate: targetPickupDate,
          pickupTime: targetPickupTime,
          returnDate: targetReturnDate,
          returnTime: targetReturnTime,
          vehicleType: targetType,
          duration: checkDuration,
        });
        setHasSearched(true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to fetch available vehicles.",
        );
      } finally {
        setLoading(false);
      }
    },
    [branchId, pickupDate, pickupTime, returnDate, returnTime, vehicleType],
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void runSearch();
  };

  const handleReset = () => {
    setVehicleType("All");
    setPickupDate(defaultStartDate);
    setPickupTime(defaultPickupTime);
    setReturnDate(defaultEndDate);
    setReturnTime(defaultReturnTime);
    setResults([]);
    setAvailableCount(0);
    setQueriedWindow(null);
    setHasSearched(false);
    setError(null);
  };

  const handleBookNow = (carId: number) => {
    setSelectedCarId(carId);
    setDialogMounted(true);
    setBookingOpen(true);
  };

  const bookingStartDate = queriedWindow?.pickupDate ?? pickupDate;
  const bookingPickupTime = queriedWindow?.pickupTime ?? pickupTime;
  const bookingReturnDate = queriedWindow?.returnDate ?? returnDate;
  const bookingReturnTime = queriedWindow?.returnTime ?? returnTime;

  return (
    <section
      aria-labelledby="dash-quick-avail-heading"
      className="mb-4 sm:mb-6 rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-xs"
    >
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-[#ffcc00]/20 text-amber-800 dark:text-[#ffcc00]">
              <Search className="size-4" />
            </span>
            <h2
              id="dash-quick-avail-heading"
              className="text-base sm:text-lg font-bold text-foreground"
            >
              Quick Availability Search
            </h2>
            {branchLabel ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                <MapPin className="size-3 text-amber-800 dark:text-[#ffcc00]" />
                {branchLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Check live vehicle availability for walk-in or phone inquiries without entering customer details first.
          </p>
        </div>

        {duration ? (
          <div
            className={cn(
              "inline-flex flex-wrap items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold",
              duration.valid
                ? "border-[#ffcc00]/50 bg-[#ffcc00]/15 text-foreground"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
            )}
          >
            <Clock className="size-3.5 shrink-0 text-amber-800 dark:text-[#ffcc00]" />
            <span>{duration.valid ? duration.label : duration.error}</span>
            {duration.valid && duration.tierLabel ? (
              <span className="rounded-full bg-[#ffcc00] px-2 py-0.5 text-[11px] font-black text-black">
                {duration.tierLabel}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Controls Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-2">
            <label htmlFor="dash-quick-type" className={LABEL_CLASS}>
              <Car className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Vehicle Type</span>
            </label>
            <select
              id="dash-quick-type"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              className={SELECT_CLASS}
            >
              {VEHICLE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="dash-quick-pickup-date" className={LABEL_CLASS}>
              <CalendarDays className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Pick-Up Date</span>
            </label>
            <DatePicker
              id="dash-quick-pickup-date"
              value={pickupDate}
              onChange={(val) => {
                setPickupDate(val);
                if (val && (!returnDate || returnDate < val)) {
                  setReturnDate(addDays(val, 1));
                }
              }}
              placeholder="Pick-up date"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="dash-quick-pickup-time" className={LABEL_CLASS}>
              <Clock className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Pick-Up Time</span>
            </label>
            <TimePicker
              id="dash-quick-pickup-time"
              value={pickupTime}
              onChange={setPickupTime}
              className={TIME_PICKER_CLASS}
              placeholder="Pick-up time"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="dash-quick-return-date" className={LABEL_CLASS}>
              <CalendarDays className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Return Date</span>
            </label>
            <DatePicker
              id="dash-quick-return-date"
              value={returnDate}
              onChange={setReturnDate}
              minDate={pickupDate}
              placeholder="Return date"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="dash-quick-return-time" className={LABEL_CLASS}>
              <Clock className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Return Time</span>
            </label>
            <TimePicker
              id="dash-quick-return-time"
              value={returnTime}
              onChange={setReturnTime}
              className={TIME_PICKER_CLASS}
              placeholder="Return time"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-2">
            <button
              type="submit"
              disabled={loading || Boolean(duration && !duration.valid)}
              className="inline-flex min-h-11 h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#ffcc00] px-4 text-xs sm:text-sm font-black text-black shadow-xs transition hover:bg-[#ffd633] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Search className="size-4 stroke-[2.5]" />
              )}
              <span>{loading ? "Checking..." : "Check Availability"}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="inline-flex min-h-11 h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-border bg-background px-3.5 text-xs sm:text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </form>

      {/* Validation / Fetch Error */}
      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      ) : null}

      {/* Loading State */}
      {loading && !hasSearched ? (
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-2xl border border-border bg-muted/40"
            />
          ))}
        </div>
      ) : null}

      {/* Results Banner & Grid */}
      {hasSearched && queriedWindow ? (
        <div className="mt-4 space-y-3.5 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-muted/40 px-4 py-2.5">
            <p className="text-xs sm:text-sm font-bold text-foreground">
              <span className="text-amber-800 dark:text-[#ffcc00]">
                {availableCount} {availableCount === 1 ? "Unit" : "Units"} Available
              </span>{" "}
              for {formatDate(queriedWindow.pickupDate, "short")},{" "}
              {format12Hour(queriedWindow.pickupTime)} –{" "}
              {formatDate(queriedWindow.returnDate, "short")},{" "}
              {format12Hour(queriedWindow.returnTime)}{" "}
              <span className="text-muted-foreground font-semibold">
                ({queriedWindow.duration.tierLabel})
              </span>
            </p>
            {queriedWindow.vehicleType !== "All" ? (
              <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                Type: {queriedWindow.vehicleType}
              </span>
            ) : null}
          </div>

          {results.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center">
              <Car className="mx-auto mb-2 size-8 text-muted-foreground/70" />
              <p className="text-sm font-bold text-foreground">
                No vehicles available for this window
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try adjusting the pick-up/return schedule or switching Vehicle Type to All Types.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map((car) => {
                const title =
                  [car.brand, car.model].filter(Boolean).join(" ") ||
                  car.name ||
                  "Vehicle";
                const photoSrc = car.photo_url || car.image_url || "";
                const branchName = car.branch_name || car.branch || "Main Branch";
                const windowRate = calculatePriceByHours(
                  queriedWindow.duration.totalHours,
                  Number(car.price_10_hours ?? 0),
                  Number(car.price_12_hours ?? 0),
                  Number(car.price_24_hours ?? 0),
                  Number(car.ext_price_1_6 ?? 0),
                  Number(car.ext_price_7_10 ?? 0),
                  Number(car.ext_price_11_12 ?? 0),
                  Number(car.ext_price_13_24 ?? 0),
                );

                return (
                  <article
                    key={car.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition hover:border-[#ffcc00]/60"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
                      <CarImage
                        src={photoSrc}
                        alt={title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                        className="object-cover"
                      />
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-black/80 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
                        {car.type || "Vehicle"}
                      </span>
                      <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
                        <CheckCircle2 className="size-3" />
                        Available
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold text-foreground leading-snug">
                            {title}
                          </h3>
                          {car.plate_number ? (
                            <code className="shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
                              {car.plate_number}
                            </code>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Settings2 className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
                            {car.transmission || "Automatic"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
                            {car.capacity ?? 5} Seats
                          </span>
                          {car.fuel_type ? (
                            <span className="inline-flex items-center gap-1">
                              <Fuel className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
                              {car.fuel_type}
                            </span>
                          ) : null}
                        </div>

                        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <MapPin className="size-3.5 shrink-0 text-amber-800 dark:text-[#ffcc00]" />
                          <span className="truncate">{branchName}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Est. Rate
                          </p>
                          <p className="text-base font-black text-foreground">
                            {formatPeso(windowRate)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBookNow(car.id)}
                          className="inline-flex min-h-11 h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#ffcc00] px-4 text-xs sm:text-sm font-black text-black shadow-xs transition hover:bg-[#ffd633] cursor-pointer"
                        >
                          Book Now
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Lazy-loaded Walk-in Booking Dialog */}
      {dialogMounted ? (
        <ManualBookingDialog
          customers={customers}
          cars={mergedDialogCars}
          open={bookingOpen}
          onOpenChange={setBookingOpen}
          hideTrigger={true}
          initialCarId={selectedCarId}
          initialPickupDate={bookingStartDate}
          initialPickupTime={bookingPickupTime}
          initialReturnDate={bookingReturnDate}
          initialReturnTime={bookingReturnTime}
          onBookingSaved={() => void runSearch()}
        />
      ) : null}
    </section>
  );
}
