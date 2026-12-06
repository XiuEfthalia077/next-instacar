"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarRange,
  CarFront,
  CheckCircle2,
  Filter,
  MapPin,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { AvailabilityCalendar } from "@/components/common/availability-calendar";
import { CarImage } from "@/components/marketing/car-image";
import { Money } from "@/components/common/money";
import { RentCarFlowDialog } from "@/components/customer/rent-car-flow-dialog";
import {
  type BlockedTimeRange,
  NoVehiclesAvailableState,
  SearchResultsBanner,
  deriveVehicleTypeOptions,
  hasBlockedRangeConflict,
  matchesVehicleType,
} from "@/components/mobile/mobile-search-sheet";
import { carImageUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { CarWithOwner } from "@/lib/data/cars";

interface LandingAvailabilitySectionProps {
  cars: CarWithOwner[];
  blockedRangesByCar: Record<number, BlockedTimeRange[]>;
  initialCarId?: number;
  isLoggedIn?: boolean;
}

export function LandingAvailabilitySection({
  cars,
  blockedRangesByCar,
  initialCarId,
  isLoggedIn = false,
}: LandingAvailabilitySectionProps) {
  const searchParams = useSearchParams();

  // URL Search Parameters
  const paramType = searchParams?.get("type");
  const paramStart = searchParams?.get("pickup_date") || searchParams?.get("start");
  const paramEnd = searchParams?.get("return_date") || searchParams?.get("end");
  const paramPickupTime = searchParams?.get("pickup_time") || "";
  const paramReturnTime = searchParams?.get("return_time") || "";

  // Filters State (initialized deterministically for SSR/hydration; URL params sync in useEffect)
  const [selectedCategory, setSelectedCategory] = React.useState<string>("All");

  // Selected date/time range from search or user calendar clicks
  const [selectedStart, setSelectedStart] = React.useState<string | undefined>(undefined);
  const [selectedEnd, setSelectedEnd] = React.useState<string | undefined>(undefined);
  const [selectedPickupTime, setSelectedPickupTime] = React.useState<string>("");
  const [selectedReturnTime, setSelectedReturnTime] = React.useState<string>("");

  // Booking Flow Dialog state
  const [bookingDialogOpen, setBookingDialogOpen] = React.useState(false);

  // Sync state from URL search parameters after hydration
  React.useEffect(() => {
    setSelectedCategory(paramType || "All");
    setSelectedStart(paramStart || undefined);
    setSelectedEnd(paramEnd || undefined);
    setSelectedPickupTime(paramPickupTime);
    setSelectedReturnTime(paramReturnTime);
  }, [paramType, paramStart, paramEnd, paramPickupTime, paramReturnTime]);

  // Sync immediately on Hero search submit / reset events without SSR/hydration diffs
  React.useEffect(() => {
    const handleHeroSearch = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          type?: string;
          pickupDate?: string;
          returnDate?: string;
          pickupTime?: string;
          returnTime?: string;
        }>
      ).detail;
      if (!detail) return;
      setSelectedCategory(detail.type || "All");
      setSelectedStart(detail.pickupDate || undefined);
      setSelectedEnd(detail.returnDate || undefined);
      setSelectedPickupTime(detail.pickupTime || "");
      setSelectedReturnTime(detail.returnTime || "");
    };

    const handleHeroReset = () => {
      setSelectedCategory("All");
      setSelectedStart(undefined);
      setSelectedEnd(undefined);
      setSelectedPickupTime("");
      setSelectedReturnTime("");
    };

    window.addEventListener("instacar:hero-search", handleHeroSearch);
    window.addEventListener("instacar:hero-reset", handleHeroReset);
    return () => {
      window.removeEventListener("instacar:hero-search", handleHeroSearch);
      window.removeEventListener("instacar:hero-reset", handleHeroReset);
    };
  }, []);

  // Selected car for interactive calendar inspection
  const [selectedCarId, setSelectedCarId] = React.useState<number>(() => {
    if (initialCarId && cars.some((c) => c.id === initialCarId)) {
      return initialCarId;
    }
    return cars[0]?.id || 0;
  });

  // Category options with seating capacities derived from fleet
  const categoryOptions = React.useMemo(() => deriveVehicleTypeOptions(cars), [cars]);

  const hasSearchedDates = Boolean(selectedStart && selectedEnd);

  // Filter cars based on category and date/time availability
  const filteredCars = React.useMemo(() => {
    return cars.filter((car) => {
      if (!matchesVehicleType(car, selectedCategory)) {
        return false;
      }
      if (selectedStart && selectedEnd) {
        const ranges = blockedRangesByCar[car.id] || [];
        if (
          hasBlockedRangeConflict(
            ranges,
            selectedStart,
            selectedPickupTime || "00:00:00",
            selectedEnd,
            selectedReturnTime || "23:59:59",
          )
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    cars,
    selectedCategory,
    selectedStart,
    selectedEnd,
    selectedPickupTime,
    selectedReturnTime,
    blockedRangesByCar,
  ]);

  // Ensure an active selected car exists in the filtered set if possible
  React.useEffect(() => {
    if (filteredCars.length > 0 && !filteredCars.some((c) => c.id === selectedCarId)) {
      setSelectedCarId(filteredCars[0].id);
    }
  }, [filteredCars, selectedCarId]);

  const activeCar = React.useMemo(() => {
    return filteredCars.find((c) => c.id === selectedCarId) || filteredCars[0] || null;
  }, [filteredCars, selectedCarId]);

  const activeBlockedRanges = React.useMemo(() => {
    return activeCar ? blockedRangesByCar[activeCar.id] || [] : [];
  }, [activeCar, blockedRangesByCar]);

  const handleResetFilters = () => {
    setSelectedCategory("All");
    setSelectedStart(undefined);
    setSelectedEnd(undefined);
    setSelectedPickupTime("");
    setSelectedReturnTime("");
    if (typeof window !== "undefined" && (window.location.search || window.location.hash)) {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new CustomEvent("instacar:hero-reset"));
    }
  };

  const handleModifySearch = () => {
    handleResetFilters();
    const searchEl = document.getElementById("book-now-search");
    if (searchEl) {
      searchEl.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <section
      id="availability-schedule"
      className="scroll-mt-16 py-12 md:py-20 bg-muted/20 border-y border-border/80 transition-colors"
    >
      <div id="availability" className="mx-auto w-full max-w-[1320px] px-4">
        <span id="schedule-section" className="scroll-mt-20 block" />
        {/* Section Header */}
        <div className="mb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#ffcc00]/50 bg-[#ffcc00]/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-amber-800 dark:text-[#ffcc00] mb-2 shadow-xs">
              <CalendarRange className="size-3.5" />
              <span>Explore Our Fleet</span>
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-foreground">
              Inspect Schedule &amp; <span className="text-amber-800 dark:text-[#ffcc00]">Book Instantly</span>
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-xl">
              Select any vehicle to inspect its pricing tiers and live calendar, or search specific dates and times above to check availability.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground font-semibold">
              <strong className="text-foreground">{cars.length}</strong>{" "}
              {cars.length === 1 ? "Vehicle" : "Vehicles"} Available
            </span>
          </div>
        </div>

        {/* Search Results Banner (Section 7 exact copy) */}
        {hasSearchedDates && filteredCars.length > 0 && (
          <SearchResultsBanner count={filteredCars.length} className="mb-6" />
        )}

        {/* ── 1. Category Quick-Filter Row ── */}
        <div className="mb-6 rounded-2xl border border-border bg-card p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
          {/* Category Pills with seating capacity */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground mr-1 flex items-center gap-1">
              <Filter className="size-3" />
              Category:
            </span>
            {categoryOptions.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setSelectedCategory(cat.value)}
                className={cn(
                  "rounded-lg px-3 py-1 text-xs font-bold transition-all cursor-pointer",
                  selectedCategory.toLowerCase() === cat.value.toLowerCase()
                    ? "bg-[#ffcc00] text-black shadow-xs font-black"
                    : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground border border-border/60",
                )}
              >
                {cat.label} • {cat.seatsLabel}
              </button>
            ))}
          </div>

          {(selectedCategory !== "All" || selectedStart || selectedEnd) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-bold text-amber-800 dark:text-[#ffcc00] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="size-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* ── 2. Two-Column Layout ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Vehicle Cards */}
          <div className="lg:col-span-5 xl:col-span-6">
            <div className="rounded-2xl border border-border bg-card p-3 sm:p-4 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-border/70 mb-3">
                <span className="text-xs font-black uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <CarFront className="size-4 text-amber-800 dark:text-[#ffcc00]" />
                  {hasSearchedDates ? "Available Vehicles" : "Our Fleet"}
                </span>
                <span className="text-[11px] text-muted-foreground font-semibold">
                  Showing {filteredCars.length} unit{filteredCars.length === 1 ? "" : "s"}
                </span>
              </div>

              {filteredCars.length === 0 ? (
                <NoVehiclesAvailableState onModifySearch={handleModifySearch} />
              ) : (
                <div className="max-h-[640px] overflow-y-auto space-y-3.5 pr-1.5 scrollbar-thin">
                  {filteredCars.map((car) => {
                    const isSelected = activeCar?.id === car.id;
                    const photo = car.image_path ? car.image_path.split(",")[0].trim() : "";
                    const imgUrl = carImageUrl(photo || "default.png");
                    const carName = `${car.brand} ${car.model}`;

                    return (
                      <div
                        key={car.id}
                        onClick={() => setSelectedCarId(car.id)}
                        className={cn(
                          "group relative flex flex-col sm:flex-row items-start sm:items-center gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer",
                          isSelected
                            ? "border-[#ffcc00] bg-[#ffcc00]/10 shadow-md ring-1 ring-[#ffcc00]"
                            : "border-border/80 bg-muted/20 hover:border-[#ffcc00]/50 hover:bg-muted/40",
                        )}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                      >
                        {/* Vehicle Thumbnail */}
                        <div className="relative w-full sm:w-44 md:w-48 lg:w-44 xl:w-52 h-36 sm:h-28 lg:h-30 xl:h-34 shrink-0 overflow-hidden rounded-xl border border-border/70 bg-muted shadow-xs">
                          <CarImage
                            src={imgUrl}
                            alt={carName}
                            className="size-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute top-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-black uppercase text-white backdrop-blur-xs">
                            {car.type || "Sedan"}
                          </span>
                        </div>

                        {/* Vehicle Details */}
                        <div className="min-w-0 flex-1 w-full sm:w-auto">
                          <div className="flex items-center justify-between gap-1">
                            <h3 className="font-black text-sm sm:text-base text-foreground truncate group-hover:text-amber-800 dark:group-hover:text-[#ffcc00] transition-colors">
                              {carName}
                            </h3>
                          </div>

                          {/* Specs Pills: Transmission, Seating Capacity, Fuel Type */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-muted-foreground font-semibold">
                            <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground/80">
                              {car.transmission || "Automatic"}
                            </span>
                            <span>&bull;</span>
                            <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground/80">
                              {car.capacity || 5} Seats
                            </span>
                            <span>&bull;</span>
                            <span className="rounded-md bg-muted px-1.5 py-0.5 text-foreground/80">
                              {car.fuel_type || "Gasoline"}
                            </span>
                          </div>

                          {/* Other Vehicle Features */}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px] text-muted-foreground">
                            {car.color && (
                              <span className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 font-medium">
                                Color: {car.color}
                              </span>
                            )}
                            <span className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 font-medium">
                              Aircon
                            </span>
                            <span className="rounded-md border border-border/60 bg-background/60 px-1.5 py-0.5 font-medium">
                              Unlimited Miles
                            </span>
                          </div>

                          <p className="text-[11px] text-muted-foreground mt-1.5 truncate flex items-center gap-1">
                            <MapPin className="size-3 text-muted-foreground shrink-0" />
                            <span>{car.branches?.name || "Main Branch"}</span>
                          </p>

                          {/* 10H / 12H / 24H Transparent Rates */}
                          <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-border/40 pt-2 text-center">
                            <div className="rounded-lg bg-muted/50 px-1.5 py-1">
                              <span className="block text-[9px] font-bold uppercase text-muted-foreground">
                                10H
                              </span>
                              <span className="text-[11px] font-black text-foreground">
                                <Money value={car.price_10_hours ?? 0} />
                              </span>
                            </div>
                            <div className="rounded-lg bg-muted/50 px-1.5 py-1">
                              <span className="block text-[9px] font-bold uppercase text-muted-foreground">
                                12H
                              </span>
                              <span className="text-[11px] font-black text-foreground">
                                <Money value={car.price_12_hours ?? 0} />
                              </span>
                            </div>
                            <div className="rounded-lg bg-[#ffcc00]/15 border border-[#ffcc00]/30 px-1.5 py-1">
                              <span className="block text-[9px] font-bold uppercase text-amber-800 dark:text-[#ffcc00]">
                                24H
                              </span>
                              <span className="text-[11px] font-black text-amber-800 dark:text-[#ffcc00]">
                                <Money value={car.price_24_hours ?? 0} />
                              </span>
                            </div>
                          </div>

                          {/* Direct 1-Tap Select Vehicle / Reserve Now CTA */}
                          <div className="mt-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCarId(car.id);
                                setBookingDialogOpen(true);
                              }}
                              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ffcc00] px-3 py-2 text-xs font-black text-black shadow-sm transition-all hover:bg-[#ffd633] active:scale-[0.98] cursor-pointer"
                            >
                              <CheckCircle2 className="size-3.5 stroke-[2.5]" />
                              <span>{hasSearchedDates ? "Select Vehicle" : "Reserve Now"}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Calendar & Instant Booking */}
          <div className="lg:col-span-7 xl:col-span-6">
            {activeCar ? (
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-6 shadow-sm space-y-4">
                {/* Active Car Header Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border/80">
                  <div className="flex items-center gap-3">
                    <div className="relative size-12 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                      <CarImage
                        src={carImageUrl(
                          activeCar.image_path?.split(",")[0].trim() || "default.png",
                        )}
                        alt={`${activeCar.brand} ${activeCar.model}`}
                        className="size-full object-cover"
                      />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-foreground">
                        {activeCar.brand} {activeCar.model}
                      </h3>
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <span>{activeCar.type}</span> &bull;
                        <span>{activeCar.transmission || "Automatic"}</span> &bull;
                        <span>{activeCar.capacity || 5} Seats</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                        Base 24h Tariff
                      </span>
                      <span className="text-base font-black text-amber-800 dark:text-[#ffcc00]">
                        <Money value={activeCar.price_24_hours ?? 0} />
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBookingDialogOpen(true)}
                      className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-[#ffcc00] px-4 py-2.5 text-xs font-black text-black shadow-sm hover:bg-[#ffd700] hover:scale-105 active:scale-95 transition-all cursor-pointer"
                    >
                      <Sparkles className="size-3.5" />
                      <span>Book Car</span>
                    </button>
                  </div>
                </div>

                {/* Calendar Legend */}
                <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-emerald-500 shadow-xs" />
                    <span className="font-bold text-foreground">Available</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-rose-500 shadow-xs" />
                    <span className="font-bold text-foreground">Booked / Reserved</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-[#ffcc00] shadow-xs" />
                    <span className="font-bold text-foreground">Selected Range</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="size-3 rounded-full bg-muted-foreground/40" />
                    <span className="font-semibold text-muted-foreground">Past Dates</span>
                  </div>
                </div>

                {/* Interactive Availability Calendar */}
                <div className="pt-2">
                  <AvailabilityCalendar
                    startDate={selectedStart}
                    endDate={selectedEnd}
                    onSelectRange={(start, end) => {
                      setSelectedStart(start);
                      setSelectedEnd(end);
                    }}
                    blockedRanges={activeBlockedRanges}
                    title={`${activeCar.brand} ${activeCar.model} Availability`}
                  />
                </div>

                {/* Instant Booking Modal Dialog */}
                <RentCarFlowDialog
                  car={activeCar}
                  blockedRanges={activeBlockedRanges}
                  open={bookingDialogOpen}
                  onOpenChange={setBookingDialogOpen}
                  isLoggedIn={isLoggedIn}
                  initialStartDate={selectedStart}
                  initialEndDate={selectedEnd}
                  initialPickupTime={selectedPickupTime || undefined}
                  initialReturnTime={selectedReturnTime || undefined}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
                Select a vehicle to inspect its live booking schedule.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
