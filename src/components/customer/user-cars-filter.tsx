"use client";

import { useState, useTransition, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Car,
  Clock,
  Info,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  ExploreHeroBanner,
  MobileSearchSheet,
  OurFleetCategoryStrip,
  addDays,
  calculateRentalDuration,
  deriveHeroFleetTiles,
  deriveVehicleTypeOptions,
  getDefaultSearchDates,
  type FleetCarSummary,
} from "@/components/mobile/mobile-search-sheet";
import { DatePicker } from "@/components/common/date-picker";
import { TimePicker } from "@/components/common/time-picker";
import { cn } from "@/lib/utils";

interface UserCarsFilterProps {
  fleetCars?: FleetCarSummary[];
  availableTypes?: string[];
  totalFleetCount: number;
  matchingCount: number;
  displayedCount: number;
  typeFilter?: string;
  perPage?: number | "all";
  pickupDate?: string;
  returnDate?: string;
  pickupTime?: string;
  returnTime?: string;
  hasSearchedDates?: boolean;
}

const CONTROL_CLASS =
  "h-11 w-full rounded-2xl border border-border bg-card px-3 text-xs font-semibold text-foreground outline-none transition-all duration-200 focus:border-[#ffcc00] focus:ring-1 focus:ring-[#ffcc00]/50 dark:bg-[#121417]";

const LABEL_CLASS =
  "mb-1.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground";

export function UserCarsFilter({
  fleetCars,
  totalFleetCount,
  matchingCount,
  displayedCount,
  typeFilter = "All",
  perPage = "all",
  pickupDate = "",
  returnDate = "",
  pickupTime = "",
  returnTime = "",
}: UserCarsFilterProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [searchSheetOpen, setSearchSheetOpen] = useState(false);

  const categoryOptions = useMemo(
    () => deriveVehicleTypeOptions(fleetCars),
    [fleetCars],
  );
  const fleetTiles = useMemo(
    () => deriveHeroFleetTiles(fleetCars, true),
    [fleetCars],
  );
  const featuredCar = fleetCars && fleetCars.length > 0 ? fleetCars[0] : null;

  const smartDefaults = useMemo(() => getDefaultSearchDates(), []);

  const [selectedType, setSelectedType] = useState(typeFilter || "All");
  const [currentPerPage, setCurrentPerPage] = useState(String(perPage));
  const [currentPickupDate, setCurrentPickupDate] = useState(
    pickupDate || smartDefaults.pickupDate,
  );
  const [currentReturnDate, setCurrentReturnDate] = useState(
    returnDate || smartDefaults.returnDate,
  );
  const [currentPickupTime, setCurrentPickupTime] = useState(
    pickupTime || smartDefaults.pickupTime,
  );
  const [currentReturnTime, setCurrentReturnTime] = useState(
    returnTime || smartDefaults.returnTime,
  );

  useEffect(() => {
    setSelectedType(typeFilter || "All");
    setCurrentPerPage(String(perPage));
    setCurrentPickupDate(pickupDate || smartDefaults.pickupDate);
    setCurrentReturnDate(returnDate || smartDefaults.returnDate);
    setCurrentPickupTime(pickupTime || smartDefaults.pickupTime);
    setCurrentReturnTime(returnTime || smartDefaults.returnTime);
  }, [
    typeFilter,
    perPage,
    pickupDate,
    returnDate,
    pickupTime,
    returnTime,
    smartDefaults.pickupDate,
    smartDefaults.returnDate,
    smartDefaults.pickupTime,
    smartDefaults.returnTime,
  ]);

  const duration = useMemo(
    () =>
      calculateRentalDuration(
        currentPickupDate,
        currentPickupTime,
        currentReturnDate,
        currentReturnTime,
      ),
    [currentPickupDate, currentPickupTime, currentReturnDate, currentReturnTime],
  );

  const pushParams = (overrides: Record<string, string>) => {
    const params = new URLSearchParams();
    const hasExplicitDates =
      Object.prototype.hasOwnProperty.call(overrides, "pickup_date") ||
      Object.prototype.hasOwnProperty.call(overrides, "return_date") ||
      Boolean(pickupDate && returnDate);

    const next = {
      type: selectedType,
      per_page: currentPerPage,
      pickup_date: hasExplicitDates ? currentPickupDate : "",
      return_date: hasExplicitDates ? currentReturnDate : "",
      pickup_time: hasExplicitDates && currentPickupDate ? currentPickupTime : "",
      return_time: hasExplicitDates && currentReturnDate ? currentReturnTime : "",
      ...overrides,
    };

    if (next.type && next.type !== "All") params.set("type", next.type);
    if (next.per_page && next.per_page !== "all") params.set("per_page", next.per_page);
    if (next.pickup_date) params.set("pickup_date", next.pickup_date);
    if (next.return_date) params.set("return_date", next.return_date);
    if (next.pickup_date && next.pickup_time) params.set("pickup_time", next.pickup_time);
    if (next.return_date && next.return_time) params.set("return_time", next.return_time);

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/user/cars?${qs}` : "/user/cars", { scroll: false });
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (duration && !duration.valid) return;
    pushParams({
      pickup_date: currentPickupDate,
      return_date: currentReturnDate,
      pickup_time: currentPickupTime,
      return_time: currentReturnTime,
    });
  };

  const hasActiveFilters = Boolean(typeFilter !== "All" || pickupDate || returnDate);

  return (
    <div className="mb-6 space-y-5">
      {/* 1. SCREEN 1 HERO BANNER CARD + 3-BADGE TRUST STRIP (Mobile & Desktop) */}
      <ExploreHeroBanner
        totalFleetCount={totalFleetCount}
        featuredCar={featuredCar}
        onOpenMobileSearch={() => setSearchSheetOpen(true)}
        desktopSearchTargetId="book-now-search"
      />

      {/* 2. OUR FLEET HORIZONTAL CATEGORY STRIP (All Cars, Hatchback, Sedan, MPV, SUV, Van, Pickup) */}
      <OurFleetCategoryStrip
        categories={fleetTiles}
        selectedType={typeFilter}
        onSelectCategory={(val) => {
          setSelectedType(val);
          pushParams({ type: val });
        }}
        viewAllHref="/user/cars"
      />

      {/* 3. DESKTOP TWO-STEP "SEARCH & BOOK FLEET" FORM */}
      <form
        id="book-now-search"
        onSubmit={handleSearchSubmit}
        className={cn(
          "hidden md:block rounded-3xl border border-border bg-card/95 p-5 shadow-xs space-y-4 transition-opacity duration-200",
          isPending && "opacity-60 pointer-events-none",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-3">
          <div>
            <h2 className="text-base font-black text-foreground flex items-center gap-2">
              <Search className="size-4 text-[#ffcc00]" />
              <span>Search &amp; Book Fleet</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Find available vehicles by type, dates, and time.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Link
                href="/user/cars"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-bold text-muted-foreground hover:text-foreground hover:border-[#ffcc00]"
              >
                <RotateCcw className="size-3.5" />
                <span>Reset</span>
              </Link>
            )}
          </div>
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
                  onClick={() => {
                    setSelectedType(cat.value);
                    pushParams({ type: cat.value });
                  }}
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
        <div className="space-y-3 border-t border-border/60 pt-3">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end">
            <div>
              <label className={LABEL_CLASS}>
                <CalendarDays className="size-3.5 text-[#ffcc00]" />
                <span>Pick-Up Date</span>
              </label>
              <DatePicker
                value={currentPickupDate}
                onChange={(val) => {
                  setCurrentPickupDate(val);
                  if (val && (!currentReturnDate || currentReturnDate <= val)) {
                    setCurrentReturnDate(addDays(val, 1));
                  }
                }}
                placeholder="Select pickup date"
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>
                <Clock className="size-3.5 text-[#ffcc00]" />
                <span>Pick-Up Time</span>
              </label>
              <TimePicker
                value={currentPickupTime}
                onChange={setCurrentPickupTime}
                placeholder="Select pickup time"
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>
                <CalendarDays className="size-3.5 text-[#ffcc00]" />
                <span>Return Date</span>
              </label>
              <DatePicker
                value={currentReturnDate}
                onChange={setCurrentReturnDate}
                minDate={currentPickupDate}
                placeholder="Select return date"
              />
            </div>

            <div>
              <label className={LABEL_CLASS}>
                <Clock className="size-3.5 text-[#ffcc00]" />
                <span>Return Time</span>
              </label>
              <TimePicker
                value={currentReturnTime}
                onChange={setCurrentReturnTime}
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

        {/* Display Units Option */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div className="w-full sm:w-56">
            <label className={LABEL_CLASS}>
              <SlidersHorizontal className="size-3.5 text-[#ffcc00]" />
              <span>Display Units</span>
            </label>
            <select
              value={currentPerPage}
              onChange={(e) => {
                setCurrentPerPage(e.target.value);
                pushParams({ per_page: e.target.value });
              }}
              className={CONTROL_CLASS}
            >
              <option value="all">All Vehicles ({totalFleetCount})</option>
              <option value="12">12 per page</option>
              <option value="24">24 per page</option>
              <option value="48">48 per page</option>
            </select>
          </div>
        </div>

        {/* Footer Count Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <Car className="size-3.5 text-[#ffcc00]" />
              Showing {displayedCount} of {matchingCount} matching vehicles
            </span>
            <span className="flex items-center gap-1.5">
              <Info className="size-3.5 text-muted-foreground" />
              Total fleet: {totalFleetCount} vehicles
            </span>
          </div>

          {hasActiveFilters && (
            <span className="text-[11px] text-[#ffcc00] font-semibold">
              Filters active
            </span>
          )}
        </div>
      </form>

      {/* Mobile Search Bottom Sheet */}
      <MobileSearchSheet
        open={searchSheetOpen}
        onOpenChange={setSearchSheetOpen}
        initialType={typeFilter}
        initialPickupDate={pickupDate}
        initialReturnDate={returnDate}
        initialPickupTime={pickupTime}
        initialReturnTime={returnTime}
        vehicleTypes={categoryOptions}
        targetPath="/user/cars"
      />
    </div>
  );
}
