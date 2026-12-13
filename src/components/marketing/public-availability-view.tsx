"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Fuel,
  Gauge,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  XCircle,
  Car,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Money } from "@/components/common/money";
import { AvailabilityCalendar } from "@/components/common/availability-calendar";
import { DatePicker } from "@/components/common/date-picker";
import { TimePicker } from "@/components/common/time-picker";

const CarGalleryModal = dynamic(
  () =>
    import("@/components/customer/car-gallery-modal").then(
      (mod) => mod.CarGalleryModal,
    ),
  { ssr: false },
);

const RentCarFlowDialog = dynamic(
  () =>
    import("@/components/customer/rent-car-flow-dialog").then(
      (mod) => mod.RentCarFlowDialog,
    ),
  { ssr: false },
);
import {
  type BlockedTimeRange,
  ExploreHeroBanner,
  MobileSearchSheet,
  NoVehiclesAvailableState,
  OurFleetCategoryStrip,
  SearchResultsBanner,
  addDays,
  calculateRentalDuration,
  deriveHeroFleetTiles,
  deriveVehicleTypeOptions,
  getDefaultSearchDates,
  hasBlockedRangeConflict,
  matchesVehicleType,
} from "@/components/mobile/mobile-search-sheet";
import type { CarWithOwner } from "@/lib/data/cars";
import { carImageUrls } from "@/lib/storage";
import { cn } from "@/lib/utils";

interface PublicAvailabilityViewProps {
  cars: CarWithOwner[];
  blockedRangesByCar: Record<number, BlockedTimeRange[]>;
  initialCarId?: number;
  initialType?: string;
  initialPickupDate?: string;
  initialReturnDate?: string;
  initialPickupTime?: string;
  initialReturnTime?: string;
}

interface PublicAvailabilityCarCardProps {
  car: CarWithOwner;
  isSelected: boolean;
  isFirstImage: boolean;
  hasSearchedDates: boolean;
  onSelectCar: (carId: number) => void;
  onOpenGallery: (car: CarWithOwner) => void;
  onReserveCar: (carId: number) => void;
}

const PublicAvailabilityCarCard = React.memo(function PublicAvailabilityCarCard({
  car,
  isSelected,
  isFirstImage,
  hasSearchedDates,
  onSelectCar,
  onOpenGallery,
  onReserveCar,
}: PublicAvailabilityCarCardProps) {
  const carName = `${car.brand} ${car.model}`.trim();
  const photos = React.useMemo(() => carImageUrls(car.image_path), [car.image_path]);
  const coverPhoto = photos[0]?.url || "/images/cars/default.png";

  return (
    <div
      onClick={() => onSelectCar(car.id)}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs transition-all duration-200 cursor-pointer hover:shadow-md",
        isSelected
          ? "border-[#ffcc00] ring-2 ring-[#ffcc00]/40 shadow-lg -translate-y-0.5"
          : "border-border hover:border-[#ffcc00]/40",
      )}
    >
      {/* Selected Indicator Pill */}
      {isSelected && (
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-full bg-[#ffcc00] px-2.5 py-1 text-[10px] font-black text-black shadow-md border border-[#ffcc00]/50 shrink-0">
          <CheckCircle2 className="size-3 text-black shrink-0" />
          <span>Viewing Schedule</span>
        </div>
      )}

      {/* Vehicle Photo Container */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverPhoto}
          alt={carName}
          width={640}
          height={400}
          loading={isFirstImage ? "eager" : "lazy"}
          fetchPriority={isFirstImage ? "high" : "low"}
          decoding="async"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />

        {/* Top Left: Type & Branch Badges */}
        <div className="absolute left-3 top-3 z-10 flex flex-col items-start gap-1 max-w-[55%] sm:max-w-[60%]">
          <span className="rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white border border-white/10 backdrop-blur shrink-0">
            {car.type || "Car"}
          </span>
          {car.branches?.name && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-bold text-amber-400 border border-amber-400/30 backdrop-blur truncate max-w-full">
              <MapPin className="size-2.5 shrink-0" />
              <span className="truncate">{car.branches.name}</span>
            </span>
          )}
        </div>

        {/* Photo Gallery Trigger Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenGallery(car);
          }}
          className="absolute right-3 bottom-3 z-10 flex items-center gap-1.5 rounded-full bg-black/85 px-2.5 py-1 text-[11px] font-bold text-white border border-white/20 backdrop-blur hover:bg-[#ffcc00] hover:text-black hover:border-[#ffcc00] transition-all shadow-md group/btn cursor-pointer"
          title={`View all ${photos.length} photos of ${carName}`}
        >
          <Camera className="size-3.5 text-[#ffcc00] group-hover/btn:text-black transition-colors" />
          <span>View Photos ({photos.length})</span>
        </button>
      </div>

      {/* Card Content */}
      <div className="flex flex-1 flex-col p-4">
        {/* Title & Price Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-foreground truncate group-hover:text-amber-800 dark:group-hover:text-[#ffcc00] transition-colors">
              {carName}
            </h3>
            <p className="text-[11px] font-semibold text-muted-foreground">
              {car.type || "Vehicle"} &bull; {car.transmission || "Automatic"}
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="flex items-baseline justify-end gap-1">
              <span className="text-base font-black text-amber-800 dark:text-[#ffcc00]">
                <Money value={car.price_24_hours} />
              </span>
              <span className="text-[10px] text-muted-foreground font-semibold">
                /24h
              </span>
            </div>
          </div>
        </div>

        {/* Specs Row */}
        <div className="my-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 font-semibold">
            <Users className="size-3 text-amber-800 dark:text-[#ffcc00]" />
            {car.capacity || 5} Seats
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 font-semibold">
            <Fuel className="size-3 text-amber-800 dark:text-[#ffcc00]" />
            {car.fuel_type || "Gasoline"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 font-semibold">
            <Gauge className="size-3 text-amber-800 dark:text-[#ffcc00]" />
            {car.transmission || "Auto"}
          </span>
        </div>

        {/* Other Vehicle Features */}
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
          {car.color && (
            <span className="rounded-md border border-border/60 bg-background/60 px-2 py-0.5 font-medium">
              Color: {car.color}
            </span>
          )}
          <span className="rounded-md border border-border/60 bg-background/60 px-2 py-0.5 font-medium">
            Aircon
          </span>
          <span className="rounded-md border border-border/60 bg-background/60 px-2 py-0.5 font-medium">
            Unlimited Miles
          </span>
        </div>

        {/* 10H / 12H / 24H Rates */}
        <div className="mb-3 grid grid-cols-3 gap-1.5 rounded-xl bg-muted/30 p-2 text-center text-[10px]">
          <div>
            <span className="block font-bold uppercase text-muted-foreground">10H</span>
            <span className="font-black text-foreground">
              <Money value={car.price_10_hours} />
            </span>
          </div>
          <div className="border-x border-border/60">
            <span className="block font-bold uppercase text-muted-foreground">12H</span>
            <span className="font-black text-foreground">
              <Money value={car.price_12_hours} />
            </span>
          </div>
          <div>
            <span className="block font-bold uppercase text-amber-800 dark:text-[#ffcc00]">
              24H
            </span>
            <span className="font-black text-amber-800 dark:text-[#ffcc00]">
              <Money value={car.price_24_hours} />
            </span>
          </div>
        </div>

        {/* Direct 1-Tap Select Vehicle / Reserve Now + Schedule Button */}
        <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCar(car.id);
            }}
            className="flex h-10 items-center justify-center gap-1 rounded-xl border border-border bg-secondary/80 px-2.5 text-xs font-bold text-foreground hover:border-[#ffcc00]/60 transition-all cursor-pointer"
          >
            <Calendar className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
            <span>Schedule</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReserveCar(car.id);
            }}
            className="flex h-10 items-center justify-center gap-1 rounded-xl bg-[#ffcc00] px-2.5 text-xs font-black text-black shadow-sm hover:bg-[#ffd633] active:scale-[0.98] transition-all cursor-pointer"
          >
            <CheckCircle2 className="size-3.5 stroke-[2.5]" />
            <span>{hasSearchedDates ? "Select Vehicle" : "Reserve Now"}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

export function PublicAvailabilityView({
  cars,
  blockedRangesByCar,
  initialCarId,
  initialType = "All",
  initialPickupDate = "",
  initialReturnDate = "",
  initialPickupTime = "",
  initialReturnTime = "",
}: PublicAvailabilityViewProps) {
  const router = useRouter();

  // Selected car state
  const [selectedCarId, setSelectedCarId] = React.useState<number>(() => {
    if (initialCarId && cars.some((c) => c.id === initialCarId)) {
      return initialCarId;
    }
    return cars[0]?.id || 0;
  });

  // Modals state
  const [mobileSheetOpen, setMobileSheetOpen] = React.useState(false);
  const [bookingMounted, setBookingMounted] = React.useState(false);
  const [bookingDialogOpen, setBookingDialogOpen] = React.useState(false);
  const [galleryCar, setGalleryCar] = React.useState<CarWithOwner | null>(null);
  const [galleryOpen, setGalleryOpen] = React.useState(false);

  const [smartDefaults, setSmartDefaults] = React.useState<{
    pickupDate: string;
    returnDate: string;
    pickupTime: string;
    returnTime: string;
  }>({
    pickupDate: "",
    returnDate: "",
    pickupTime: "09:00",
    returnTime: "09:00",
  });

  // Defer client-only date defaults to after hydration to avoid React #418 mismatches
  React.useEffect(() => {
    setSmartDefaults(getDefaultSearchDates());
  }, []);

  // Filter states (draft + committed search dates)
  const [typeFilter, setTypeFilter] = React.useState(initialType || "All");

  // Draft Step 2 inputs (pre-filled with smart defaults after mount, does NOT activate filter until submitted)
  const [draftPickupDate, setDraftPickupDate] = React.useState(initialPickupDate || "");
  const [draftReturnDate, setDraftReturnDate] = React.useState(initialReturnDate || "");
  const [draftPickupTime, setDraftPickupTime] = React.useState(initialPickupTime || "09:00");
  const [draftReturnTime, setDraftReturnTime] = React.useState(initialReturnTime || "09:00");

  // Active searched dates/times (empty until user explicitly searches)
  const [searchedStartDate, setSearchedStartDate] = React.useState(initialPickupDate);
  const [searchedEndDate, setSearchedEndDate] = React.useState(initialReturnDate);
  const [searchedPickupTime, setSearchedPickupTime] = React.useState(initialPickupTime);
  const [searchedReturnTime, setSearchedReturnTime] = React.useState(initialReturnTime);

  // Sync with SSR searchParams updates
  React.useEffect(() => {
    setTypeFilter(initialType || "All");
    setDraftPickupDate(initialPickupDate || smartDefaults.pickupDate);
    setDraftReturnDate(initialReturnDate || smartDefaults.returnDate);
    setDraftPickupTime(initialPickupTime || smartDefaults.pickupTime);
    setDraftReturnTime(initialReturnTime || smartDefaults.returnTime);
    setSearchedStartDate(initialPickupDate);
    setSearchedEndDate(initialReturnDate);
    setSearchedPickupTime(initialPickupTime);
    setSearchedReturnTime(initialReturnTime);
  }, [
    initialType,
    initialPickupDate,
    initialReturnDate,
    initialPickupTime,
    initialReturnTime,
    smartDefaults.pickupDate,
    smartDefaults.returnDate,
    smartDefaults.pickupTime,
    smartDefaults.returnTime,
  ]);

  // Derive vehicle type options with seating capacity from active fleet
  const categoryOptions = React.useMemo(() => deriveVehicleTypeOptions(cars), [cars]);
  const selectableCategories = React.useMemo(
    () => categoryOptions.filter((c) => c.value !== "All"),
    [categoryOptions],
  );
  const fleetTiles = React.useMemo(() => deriveHeroFleetTiles(cars, true), [cars]);
  const featuredCar = cars.length > 0 ? cars[0] : null;

  const draftDuration = React.useMemo(
    () =>
      calculateRentalDuration(
        draftPickupDate,
        draftPickupTime,
        draftReturnDate,
        draftReturnTime,
      ),
    [draftPickupDate, draftPickupTime, draftReturnDate, draftReturnTime],
  );

  const hasSearchedDates = Boolean(searchedStartDate && searchedEndDate);

  // Filter cars based on type AND strict date/time availability when searched
  const filteredCars = React.useMemo(() => {
    return cars.filter((car) => {
      if (!matchesVehicleType(car, typeFilter)) {
        return false;
      }

      if (hasSearchedDates) {
        const ranges = blockedRangesByCar[car.id] || [];
        if (
          hasBlockedRangeConflict(
            ranges,
            searchedStartDate,
            searchedPickupTime || "00:00:00",
            searchedEndDate,
            searchedReturnTime || "23:59:59",
          )
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    cars,
    typeFilter,
    hasSearchedDates,
    searchedStartDate,
    searchedEndDate,
    searchedPickupTime,
    searchedReturnTime,
    blockedRangesByCar,
  ]);

  const selectedCar = React.useMemo(() => {
    return filteredCars.find((c) => c.id === selectedCarId) || filteredCars[0] || null;
  }, [filteredCars, selectedCarId]);

  const selectedBlockedRanges = React.useMemo(() => {
    return selectedCar ? blockedRangesByCar[selectedCar.id] || [] : [];
  }, [selectedCar, blockedRangesByCar]);

  const selectedCarCoverPhoto = React.useMemo(() => {
    if (!selectedCar) return "/images/cars/default.png";
    return carImageUrls(selectedCar.image_path)[0]?.url || "/images/cars/default.png";
  }, [selectedCar]);

  const handleSelectCar = React.useCallback((carId: number) => {
    setSelectedCarId(carId);
  }, []);

  const handleOpenGallery = React.useCallback((car: CarWithOwner) => {
    setGalleryCar(car);
    setGalleryOpen(true);
  }, []);

  const handleReserveCar = React.useCallback((carId: number) => {
    setSelectedCarId(carId);
    setBookingMounted(true);
    setBookingDialogOpen(true);
  }, []);

  const handleGalleryOpenChange = React.useCallback((nextOpen: boolean) => {
    setGalleryOpen(nextOpen);
    if (!nextOpen) {
      setGalleryCar(null);
    }
  }, []);

  // Calendar date range selection callback
  const handleCalendarRangeSelect = React.useCallback((startDay: string, endDay: string) => {
    setDraftPickupDate(startDay);
    setDraftReturnDate(endDay);
    setSearchedStartDate(startDay);
    setSearchedEndDate(endDay);
  }, []);

  const handleTwoStepSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftDuration && !draftDuration.valid) return;

    setSearchedStartDate(draftPickupDate);
    setSearchedEndDate(draftReturnDate);
    setSearchedPickupTime(draftPickupDate ? draftPickupTime : "");
    setSearchedReturnTime(draftReturnDate ? draftReturnTime : "");

    const params = new URLSearchParams();
    if (typeFilter && typeFilter !== "All") params.set("type", typeFilter);
    if (draftPickupDate) params.set("pickup_date", draftPickupDate);
    if (draftReturnDate) params.set("return_date", draftReturnDate);
    if (draftPickupDate && draftPickupTime) params.set("pickup_time", draftPickupTime);
    if (draftReturnDate && draftReturnTime) params.set("return_time", draftReturnTime);

    const qs = params.toString();
    router.push(qs ? `/availability?${qs}` : "/availability", { scroll: false });
  };

  const handleResetAll = () => {
    setTypeFilter("All");
    setDraftPickupDate(smartDefaults.pickupDate);
    setDraftReturnDate(smartDefaults.returnDate);
    setDraftPickupTime(smartDefaults.pickupTime);
    setDraftReturnTime(smartDefaults.returnTime);
    setSearchedStartDate("");
    setSearchedEndDate("");
    setSearchedPickupTime("");
    setSearchedReturnTime("");
    router.push("/availability", { scroll: false });
  };

  // Evaluation of selected car against selected date range
  const rangeEvaluation = React.useMemo(() => {
    if (!searchedStartDate || !searchedEndDate || !selectedCar) return null;

    const start = searchedStartDate <= searchedEndDate ? searchedStartDate : searchedEndDate;
    const end = searchedStartDate <= searchedEndDate ? searchedEndDate : searchedStartDate;

    const ranges = blockedRangesByCar[selectedCar.id] || [];
    const hasConflict = hasBlockedRangeConflict(
      ranges,
      start,
      searchedPickupTime || "00:00:00",
      end,
      searchedReturnTime || "23:59:59",
    );
    const conflictRange = hasConflict
      ? ranges.find((r) => r.start <= end && r.end >= start)
      : undefined;

    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    const days = Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)) || 1);
    const estimatedTotal = (selectedCar.price_24_hours || 0) * days;

    return {
      isAvailable: !hasConflict,
      conflictRange,
      days,
      estimatedTotal,
      startDate: start,
      endDate: end,
    };
  }, [
    searchedStartDate,
    searchedEndDate,
    searchedPickupTime,
    searchedReturnTime,
    selectedCar,
    blockedRangesByCar,
  ]);

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:py-10 space-y-6">
      {/* ------------------------------------------------------------------- */}
      {/* 1. Screen 1 Hero Banner + Trust Strip + Our Fleet Category Strip */}
      {/* ------------------------------------------------------------------- */}
      <ExploreHeroBanner
        totalFleetCount={cars.length}
        featuredCar={featuredCar}
        onOpenMobileSearch={() => setMobileSheetOpen(true)}
        desktopSearchTargetId="book-now-search"
        secondaryHref="/login?next=/user/cars"
        secondaryLabel="Sign In to Book"
      />

      <OurFleetCategoryStrip
        categories={fleetTiles}
        selectedType={typeFilter}
        onSelectCategory={(val) => {
          setTypeFilter(val);
          document.getElementById("fleet-list")?.scrollIntoView({ behavior: "smooth" });
        }}
        viewAllHref="#fleet-list"
      />

      {/* INLINE TWO-STEP "SEARCH & BOOK FLEET" FORM (Mobile & Desktop) */}
      <form
        id="book-now-search"
        onSubmit={handleTwoStepSubmit}
        className="rounded-3xl border border-border bg-card p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
          <div>
            <h2 className="text-base font-black text-foreground flex items-center gap-2">
              <Search className="size-4 text-amber-800 dark:text-[#ffcc00]" />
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
            <Car className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
            <span>STEP 1 – SELECT VEHICLE TYPE</span>
          </div>

          <div className="w-full sm:max-w-xs">
            <label
              htmlFor="avail-vehicle-type"
              className="mb-1.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground"
            >
              <Car className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>Filter by Type</span>
            </label>
            <select
              id="avail-vehicle-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-11 w-full rounded-2xl border border-border bg-card px-3 text-xs font-semibold text-foreground outline-none transition-all duration-200 focus:border-[#ffcc00] focus:ring-1 focus:ring-[#ffcc00]/50 dark:bg-[#121417]"
            >
              <option value="All">All Types</option>
              {selectableCategories.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label} ({cat.seatsLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* STEP 2 – SELECT RENTAL DATE & TIME */}
        <div className="space-y-3 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
              <Calendar className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
              <span>STEP 2 – SELECT RENTAL DATE &amp; TIME</span>
            </div>

            {draftDuration && (
              <div
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold",
                  draftDuration.valid
                    ? "border-[#ffcc00]/50 bg-[#ffcc00]/15 text-foreground"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400",
                )}
              >
                <Clock className="size-3.5 text-amber-800 dark:text-[#ffcc00] shrink-0" />
                <span>
                  {draftDuration.valid
                    ? `Total Duration: ${draftDuration.label}`
                    : draftDuration.error}
                </span>
                {draftDuration.valid && draftDuration.tierLabel && (
                  <span className="rounded-full bg-[#ffcc00] px-2 py-0.5 text-[10px] font-black text-black">
                    {draftDuration.tierLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Pick-Up Date
                </label>
                <DatePicker
                  value={draftPickupDate}
                  onChange={(d) => {
                    setDraftPickupDate(d);
                    if (d && (!draftReturnDate || draftReturnDate <= d)) {
                      setDraftReturnDate(addDays(d, 1));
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
                  value={draftPickupTime}
                  onChange={setDraftPickupTime}
                  placeholder="Select pickup time"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Return Date
                </label>
                <DatePicker
                  value={draftReturnDate}
                  onChange={setDraftReturnDate}
                  minDate={draftPickupDate}
                  placeholder="Select return date"
                />
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                  Return Time
                </label>
                <TimePicker
                  value={draftReturnTime}
                  onChange={setDraftReturnTime}
                  placeholder="Select return time"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={Boolean(draftDuration && !draftDuration.valid)}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#ffcc00] px-6 text-xs sm:text-sm font-black text-black shadow-md transition-all hover:bg-[#ffd633] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Search className="size-4 shrink-0 stroke-[2.5]" />
                <span>Search Available Vehicles</span>
              </button>

              <button
                type="button"
                onClick={handleResetAll}
                className="flex min-h-12 sm:w-48 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-6 text-xs sm:text-sm font-semibold text-muted-foreground transition hover:border-[#ffcc00] hover:text-foreground hover:bg-muted/40 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span>Reset Filters</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Search Results Heading & Subheading (Section 7 exact copy) */}
      {hasSearchedDates && filteredCars.length > 0 && (
        <SearchResultsBanner count={filteredCars.length} />
      )}

      {/* ------------------------------------------------------------------- */}
      {/* 2. Main Two-Column Layout (Vehicle Selector + Schedule Calendar) */}
      {/* ------------------------------------------------------------------- */}
      <div id="fleet-list" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start scroll-mt-20">
        {/* LEFT COLUMN: Vehicle Cards List */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span className="font-bold">
              Showing <strong className="text-foreground">{filteredCars.length}</strong>{" "}
              {hasSearchedDates ? "available " : ""}vehicle{filteredCars.length === 1 ? "" : "s"}
            </span>
            <span>Select a vehicle or tap to inspect schedule</span>
          </div>

          {filteredCars.length === 0 ? (
            <NoVehiclesAvailableState onModifySearch={handleResetAll} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredCars.map((car, index) => (
                <PublicAvailabilityCarCard
                  key={car.id}
                  car={car}
                  isSelected={selectedCar?.id === car.id}
                  isFirstImage={index === 0}
                  hasSearchedDates={hasSearchedDates}
                  onSelectCar={handleSelectCar}
                  onOpenGallery={handleOpenGallery}
                  onReserveCar={handleReserveCar}
                />
              ))}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Selected Car Calendar & Instant Booking */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          {selectedCar ? (
            <div className="rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-md space-y-5">
              {/* Selected Car Header */}
              <div className="flex items-center gap-3.5 border-b border-border/80 pb-4">
                <div
                  onClick={() => handleOpenGallery(selectedCar)}
                  className="relative size-16 overflow-hidden rounded-2xl bg-black/50 shrink-0 cursor-pointer border border-border group"
                  title="Click to view photos"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedCarCoverPhoto}
                    alt={selectedCar.model || "Vehicle"}
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover transition-transform group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-[#ffcc00] px-2 py-0.5 text-[10px] font-black text-black">
                      {selectedCar.type || "Vehicle"}
                    </span>
                    <span className="text-[10px] font-bold text-muted-foreground">
                      {selectedCar.branches?.name || "Main Branch"}
                    </span>
                  </div>
                  <h2 className="text-base font-black text-foreground truncate mt-0.5">
                    {selectedCar.brand} {selectedCar.model}
                  </h2>
                  <div className="flex items-baseline gap-1 text-xs">
                    <span className="font-black text-amber-800 dark:text-[#ffcc00] text-sm">
                      <Money value={selectedCar.price_24_hours} />
                    </span>
                    <span className="text-muted-foreground font-semibold">/ 24 hours</span>
                  </div>
                </div>
              </div>

              {/* Interactive Calendar Widget */}
              <div>
                <AvailabilityCalendar
                  title={`Availability: ${selectedCar.brand} ${selectedCar.model}`}
                  startDate={searchedStartDate}
                  endDate={searchedEndDate}
                  blockedRanges={selectedBlockedRanges}
                  onSelectRange={handleCalendarRangeSelect}
                  allowPastDates={false}
                  className="border-border/60 bg-background/50"
                />
              </div>

              {/* Date Inspection Status Result */}
              {rangeEvaluation && (
                <div
                  className={cn(
                    "rounded-2xl p-4 border text-xs",
                    rangeEvaluation.isAvailable
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-950 dark:text-rose-200",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    {rangeEvaluation.isAvailable ? (
                      <CheckCircle2 className="size-5 shrink-0 text-emerald-800 dark:text-emerald-400 mt-0.5" />
                    ) : (
                      <XCircle className="size-5 shrink-0 text-rose-700 dark:text-rose-400 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-bold text-sm">
                        {rangeEvaluation.isAvailable
                          ? "Vehicle is Available for these dates!"
                          : "Vehicle is Unavailable / Reserved"}
                      </p>
                      <p className="opacity-90">
                        {rangeEvaluation.isAvailable ? (
                          <>
                            Selected: <strong>{rangeEvaluation.startDate}</strong> to{" "}
                            <strong>{rangeEvaluation.endDate}</strong> ({rangeEvaluation.days} day
                            {rangeEvaluation.days > 1 ? "s" : ""}). Estimated total:{" "}
                            <strong>₱{rangeEvaluation.estimatedTotal.toLocaleString()}</strong>.
                          </>
                        ) : (
                          <>
                            This vehicle has an active reservation overlapping{" "}
                            <strong>{rangeEvaluation.conflictRange?.start}</strong> to{" "}
                            <strong>{rangeEvaluation.conflictRange?.end}</strong>. Please pick
                            different dates or select another car.
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Instant Booking / Sign In Action Area */}
              <div className="rounded-2xl border border-border/80 bg-muted/30 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <ShieldCheck className="size-4 text-amber-800 dark:text-[#ffcc00]" />
                  <span>Ready to Reserve this Vehicle?</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Bookings require verified customer status. Reserve directly if signed in, or
                  log in / chat with our team for immediate assistance.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingMounted(true);
                      setBookingDialogOpen(true);
                    }}
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#ffcc00] px-3 text-xs font-black text-black hover:bg-[#ffd633] transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>{hasSearchedDates ? "Select Vehicle" : "Reserve Now"}</span>
                  </button>

                  <a
                    href="https://m.me/103496555339512"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground hover:bg-muted transition-all active:scale-95 cursor-pointer"
                  >
                    <MessageCircle className="size-3.5 text-amber-800 dark:text-[#ffcc00]" />
                    <span>Chat on Messenger</span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
                  <Link
                    href="/login?next=/user/cars"
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground font-semibold"
                  >
                    <Lock className="size-3" />
                    <span>Sign In &rarr;</span>
                  </Link>

                  <a
                    href="tel:09175540394"
                    className="inline-flex items-center gap-1 text-foreground hover:text-amber-800 dark:hover:text-[#ffcc00] font-semibold"
                  >
                    <Phone className="size-3.5" />
                    <span>0917 554 0394</span>
                  </a>
                </div>
              </div>

              {/* Instant Booking Modal Dialog */}
              <Button
                type="button"
                onClick={() => {
                  setBookingMounted(true);
                  setBookingDialogOpen(true);
                }}
                className="w-full gap-2 rounded-xl bg-[#ffcc00] py-2.5 font-bold text-black transition hover:bg-[#ffd633]"
              >
                <CheckCircle2 className="size-4" />
                Book Now
              </Button>
              {bookingMounted ? (
                <RentCarFlowDialog
                  key={selectedCar.id}
                  car={selectedCar}
                  blockedRanges={selectedBlockedRanges}
                  open={bookingDialogOpen}
                  onOpenChange={setBookingDialogOpen}
                  isLoggedIn={false}
                  initialStartDate={hasSearchedDates ? searchedStartDate : undefined}
                  initialEndDate={hasSearchedDates ? searchedEndDate : undefined}
                  initialPickupTime={searchedPickupTime || undefined}
                  initialReturnTime={searchedReturnTime || undefined}
                  trigger={<span className="hidden" aria-hidden="true" />}
                />
              ) : null}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-muted-foreground">
              <Calendar className="mx-auto size-10 opacity-40 mb-2" />
              <p className="text-xs font-bold">Select a vehicle to inspect its calendar schedule.</p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Search Bottom Sheet */}
      {mobileSheetOpen ? (
        <MobileSearchSheet
          open={mobileSheetOpen}
          onOpenChange={setMobileSheetOpen}
          initialType={typeFilter}
          initialPickupDate={searchedStartDate}
          initialReturnDate={searchedEndDate}
          initialPickupTime={searchedPickupTime}
          initialReturnTime={searchedReturnTime}
          vehicleTypes={categoryOptions}
          targetPath="/availability"
        />
      ) : null}

      {/* Photo Gallery Lightbox Modal */}
      {galleryOpen && galleryCar ? (
        <CarGalleryModal
          car={galleryCar}
          open={galleryOpen}
          onOpenChange={handleGalleryOpenChange}
        />
      ) : null}
    </div>
  );
}
