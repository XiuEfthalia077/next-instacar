"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Car,
  Clock,
  RotateCcw,
  Search,
} from "lucide-react";
import { DatePicker } from "@/components/common/date-picker";
import { TimePicker } from "@/components/common/time-picker";
import {
  addDays,
  calculateRentalDuration,
  deriveVehicleTypeOptions,
  getDefaultSearchDates,
  type VehicleTypeOption,
} from "@/components/mobile/mobile-search-sheet";
import { cn } from "@/lib/utils";

interface KayakHeroSearchProps {
  className?: string;
  defaultDate?: string;
  vehicleTypes?: VehicleTypeOption[];
}

/**
 * Two-Step "Search & Book Fleet" Widget (Section 5 & Screen #8)
 * Step 1: Select Vehicle Type (compact quick-tap pills with seating capacities)
 * Step 2: Select Rental Date & Time (smart pre-filled defaults + live duration calculation)
 */
export function KayakHeroSearch({
  className,
  defaultDate,
  vehicleTypes,
}: KayakHeroSearchProps) {
  const router = useRouter();

  const categoryOptions = React.useMemo(
    () => (vehicleTypes && vehicleTypes.length > 0 ? vehicleTypes : deriveVehicleTypeOptions()),
    [vehicleTypes],
  );

  const smartDefaults = React.useMemo(() => {
    if (defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate)) {
      const pickupDate = addDays(defaultDate, 1);
      const returnDate = addDays(defaultDate, 2);
      return {
        pickupDate,
        returnDate,
        pickupTime: "09:00",
        returnTime: "09:00",
      };
    }
    return getDefaultSearchDates();
  }, [defaultDate]);

  const [selectedType, setSelectedType] = React.useState("All");
  const [pickupDate, setPickupDate] = React.useState(smartDefaults.pickupDate);
  const [pickupTime, setPickupTime] = React.useState(smartDefaults.pickupTime);
  const [returnDate, setReturnDate] = React.useState(smartDefaults.returnDate);
  const [returnTime, setReturnTime] = React.useState(smartDefaults.returnTime);

  const duration = React.useMemo(
    () => calculateRentalDuration(pickupDate, pickupTime, returnDate, returnTime),
    [pickupDate, pickupTime, returnDate, returnTime],
  );

  const handleReset = () => {
    setSelectedType("All");
    setPickupDate(smartDefaults.pickupDate);
    setReturnDate(smartDefaults.returnDate);
    setPickupTime(smartDefaults.pickupTime);
    setReturnTime(smartDefaults.returnTime);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (duration && !duration.valid) return;

    const params = new URLSearchParams();
    if (selectedType && selectedType !== "All") {
      params.set("type", selectedType);
    }
    if (pickupDate) params.set("pickup_date", pickupDate);
    if (returnDate) params.set("return_date", returnDate);
    if (pickupDate && pickupTime) params.set("pickup_time", pickupTime);
    if (returnDate && returnTime) params.set("return_time", returnTime);

    const qs = params.toString();
    router.push(qs ? `/?${qs}#availability-schedule` : "/#availability-schedule", {
      scroll: false,
    });

    const scheduleEl =
      document.getElementById("availability-schedule") ||
      document.getElementById("availability");
    if (scheduleEl) {
      scheduleEl.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div id="book-now-search" className={cn("w-full max-w-5xl mx-auto text-left", className)}>
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-3xl border border-border bg-card/95 backdrop-blur-xl p-5 lg:p-6 shadow-2xl shadow-black/20 space-y-4"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
          <div>
            <h2 className="text-base sm:text-lg font-black tracking-tight text-foreground flex items-center gap-2">
              <Search className="size-4 text-[#ffcc00]" />
              <span>Search &amp; Book Fleet</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Find available vehicles by type, dates, and time.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background/60 px-3 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground hover:border-[#ffcc00]/60 transition cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {/* STEP 1 – SELECT VEHICLE TYPE (Compact Quick-Tap Pills) */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
            <Car className="size-3.5 text-[#ffcc00]" />
            <span>STEP 1 – SELECT VEHICLE TYPE</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {categoryOptions.map((cat) => {
              const isSelected = selectedType.toLowerCase() === cat.value.toLowerCase();
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setSelectedType(cat.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs transition-all cursor-pointer",
                    isSelected
                      ? "bg-[#ffcc00] text-black font-black border-[#ffcc00] shadow-xs"
                      : "border-border bg-background/70 text-foreground font-semibold hover:border-[#ffcc00]/60",
                  )}
                >
                  <span>
                    {cat.value === "All" ? cat.label : `${cat.label} • ${cat.seatsLabel}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 2 – SELECT RENTAL DATE & TIME */}
        <div className="space-y-3 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
              <CalendarDays className="size-3.5 text-[#ffcc00]" />
              <span>STEP 2 – SELECT RENTAL DATE &amp; TIME</span>
            </div>

            {duration && (
              <div
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold",
                  duration.valid
                    ? "border-[#ffcc00]/50 bg-[#ffcc00]/15 text-foreground"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-500",
                )}
              >
                <Clock className="size-3.5 text-[#ffcc00] shrink-0" />
                <span>
                  {duration.valid
                    ? `Total Duration: ${duration.label}`
                    : duration.error}
                </span>
                {duration.valid && duration.tierLabel && (
                  <span className="rounded-full bg-[#ffcc00] px-2 py-0.5 text-[10px] font-black text-black">
                    {duration.tierLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                Pick-Up Date
              </label>
              <DatePicker
                value={pickupDate}
                onChange={(d) => {
                  setPickupDate(d);
                  if (d && (!returnDate || returnDate <= d)) {
                    setReturnDate(addDays(d, 1));
                  }
                }}
                placeholder="Select pickup date"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                Pick-Up Time
              </label>
              <TimePicker
                value={pickupTime}
                onChange={setPickupTime}
                placeholder="Select pickup time"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                Return Date
              </label>
              <DatePicker
                value={returnDate}
                onChange={setReturnDate}
                minDate={pickupDate}
                placeholder="Select return date"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                Return Time
              </label>
              <TimePicker
                value={returnTime}
                onChange={setReturnTime}
                placeholder="Select return time"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={Boolean(duration && !duration.valid)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#ffcc00] px-4 text-xs font-black text-black shadow-md transition-all hover:bg-[#ffd633] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                <Search className="size-4 stroke-[2.5]" />
                <span>Search Available Vehicles</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
