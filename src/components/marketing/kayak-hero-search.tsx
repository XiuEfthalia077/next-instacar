"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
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
  const pathname = usePathname();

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
    return {
      pickupDate: "",
      returnDate: "",
      pickupTime: "09:00",
      returnTime: "09:00",
    };
  }, [defaultDate]);

  const [selectedType, setSelectedType] = React.useState("All");
  const [pickupDate, setPickupDate] = React.useState(smartDefaults.pickupDate);
  const [pickupTime, setPickupTime] = React.useState(smartDefaults.pickupTime);
  const [returnDate, setReturnDate] = React.useState(smartDefaults.returnDate);
  const [returnTime, setReturnTime] = React.useState(smartDefaults.returnTime);

  // Read client URL search params (and fallback defaults when defaultDate isn't provided) post-hydration
  React.useEffect(() => {
    const syncFromUrl = () => {
      const defaults =
        defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate)
          ? smartDefaults
          : getDefaultSearchDates();
      const params = new URLSearchParams(window.location.search);
      const urlType = params.get("type");
      const urlPickup = params.get("pickup_date") || params.get("start");
      const urlReturn = params.get("return_date") || params.get("end");
      const urlPickupTime = params.get("pickup_time");
      const urlReturnTime = params.get("return_time");

      setSelectedType(urlType || "All");
      setPickupDate(urlPickup || defaults.pickupDate);
      setReturnDate(urlReturn || defaults.returnDate);
      setPickupTime(urlPickupTime || defaults.pickupTime);
      setReturnTime(urlReturnTime || defaults.returnTime);
    };

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    window.addEventListener("instacar:hero-reset", syncFromUrl);
    return () => {
      window.removeEventListener("popstate", syncFromUrl);
      window.removeEventListener("instacar:hero-reset", syncFromUrl);
    };
  }, [defaultDate, smartDefaults]);

  const duration = React.useMemo(
    () => calculateRentalDuration(pickupDate, pickupTime, returnDate, returnTime),
    [pickupDate, pickupTime, returnDate, returnTime],
  );

  const handleReset = () => {
    const defaults =
      defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate)
        ? smartDefaults
        : getDefaultSearchDates();
    setSelectedType("All");
    setPickupDate(defaults.pickupDate);
    setReturnDate(defaults.returnDate);
    setPickupTime(defaults.pickupTime);
    setReturnTime(defaults.returnTime);
    if (pathname === "/" && typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new CustomEvent("instacar:hero-reset"));
    }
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
    const targetUrl = qs ? `/?${qs}#availability-schedule` : "/#availability-schedule";
    if (pathname === "/") {
      window.history.pushState(null, "", targetUrl);
      window.dispatchEvent(
        new CustomEvent("instacar:hero-search", {
          detail: {
            type: selectedType || "All",
            pickupDate,
            returnDate,
            pickupTime,
            returnTime,
          },
        }),
      );
    } else {
      router.push(targetUrl, { scroll: false });
    }

    const scheduleEl =
      document.getElementById("availability-schedule") ||
      document.getElementById("availability");
    if (scheduleEl) {
      scheduleEl.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div id="book-now-search" className={cn("w-full mx-auto text-left", className)}>
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-3xl border border-border bg-card/95 backdrop-blur-xl p-4 sm:p-5 lg:p-6 shadow-2xl shadow-black/20 space-y-4"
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
        </div>

        {/* STEP 1 – SELECT VEHICLE TYPE */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
            <Car className="size-3.5 text-[#ffcc00]" />
            <span>STEP 1 – SELECT VEHICLE TYPE</span>
          </div>

          <div className="w-full sm:max-w-xs">
            <label
              htmlFor="hero-vehicle-type"
              className="mb-1.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground"
            >
              <Car className="size-3.5 text-[#ffcc00]" />
              <span>Filter by Type</span>
            </label>
            <select
              id="hero-vehicle-type"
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

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label
                  htmlFor="hero-pickup-date"
                  className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground"
                >
                  Pick-Up Date
                </label>
                <DatePicker
                  id="hero-pickup-date"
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
                <label
                  htmlFor="hero-pickup-time"
                  className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground"
                >
                  Pick-Up Time
                </label>
                <TimePicker
                  id="hero-pickup-time"
                  value={pickupTime}
                  onChange={setPickupTime}
                  placeholder="Select pickup time"
                />
              </div>

              <div>
                <label
                  htmlFor="hero-return-date"
                  className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground"
                >
                  Return Date
                </label>
                <DatePicker
                  id="hero-return-date"
                  value={returnDate}
                  onChange={setReturnDate}
                  minDate={pickupDate}
                  placeholder="Select return date"
                />
              </div>

              <div>
                <label
                  htmlFor="hero-return-time"
                  className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground"
                >
                  Return Time
                </label>
                <TimePicker
                  id="hero-return-time"
                  value={returnTime}
                  onChange={setReturnTime}
                  placeholder="Select return time"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={Boolean(duration && !duration.valid)}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#ffcc00] px-6 text-xs sm:text-sm font-black text-black shadow-md transition-all hover:bg-[#ffd633] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Search className="size-4 shrink-0 stroke-[2.5]" />
                <span>Search Available Vehicles</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="flex min-h-12 sm:w-48 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-6 text-xs sm:text-sm font-semibold text-muted-foreground transition hover:border-[#ffcc00] hover:text-foreground hover:bg-muted/40 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span>Reset Filters</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
