"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Camera,
  CheckCircle2,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Money } from "@/components/common/money";
import type { BlockedRange } from "@/components/customer/rent-car-flow-dialog";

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
import { useFavorites } from "@/lib/hooks/use-favorites";
import type { CarWithOwner } from "@/lib/data/cars";
import { carImageUrls } from "@/lib/storage";
import { cn } from "@/lib/utils";

interface UserCarCardProps {
  car: CarWithOwner;
  agreementHtml?: string;
  blockedRanges?: BlockedRange[];
  isBookedToday?: boolean;
  hasSearchedDates?: boolean;
  initialStartDate?: string;
  initialEndDate?: string;
  initialPickupTime?: string;
  initialReturnTime?: string;
}

export function UserCarCard({
  car,
  agreementHtml = "",
  blockedRanges = [],
  hasSearchedDates = false,
  initialStartDate,
  initialEndDate,
  initialPickupTime,
  initialReturnTime,
}: UserCarCardProps) {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [bookingMounted, setBookingMounted] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(car.id);

  const carName = [car.brand, car.model].filter(Boolean).join(" ") || "Vehicle";
  const photos = useMemo(() => carImageUrls(car.image_path), [car.image_path]);
  const currentPhoto =
    photos[activePhotoIdx]?.url || photos[0]?.url || "/images/cars/default.png";

  return (
    <>
      <div className="group flex flex-col overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#ffcc00]/50 hover:shadow-xl w-full">
        {/* 16:9 VEHICLE HERO IMAGE CONTAINER */}
        <div
          onClick={() => setGalleryOpen(true)}
          className="relative aspect-[16/9] w-full cursor-pointer overflow-hidden bg-black/60 select-none"
          title={`Click to view photos of ${carName}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentPhoto}
            alt={carName}
            width={640}
            height={360}
            decoding="async"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />

          {/* Gradient Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40 opacity-70 transition-opacity duration-300 group-hover:opacity-90" />

          {/* Top Left: Type & Branch Badges */}
          <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-80px)] flex-wrap items-center gap-2">
            <span className="rounded-full bg-black/85 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white backdrop-blur border border-white/20 shadow-xs">
              {car.type || "Sedan"}
            </span>
            {car.branches?.name ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffcc00] px-3 py-1 text-[10px] font-black text-black shadow-md border border-amber-300">
                <MapPin className="size-3 shrink-0" />
                <span className="truncate max-w-[130px] sm:max-w-[170px]">
                  {car.branches.name}
                </span>
              </span>
            ) : null}
          </div>

          {/* Top Right: Favorite Heart Button */}
          <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(car.id);
              }}
              aria-label={favorited ? "Remove from wishlist" : "Save to wishlist"}
              className={cn(
                "flex size-9 items-center justify-center rounded-full backdrop-blur transition-all active:scale-90 shadow-md cursor-pointer shrink-0",
                favorited
                  ? "bg-rose-500 text-white shadow-rose-500/30 ring-2 ring-white/50"
                  : "bg-black/70 text-white hover:text-rose-400 border border-white/20",
              )}
            >
              <Heart
                className={cn("size-4 transition-transform", favorited && "fill-current scale-110")}
              />
            </button>
          </div>

          {/* Bottom Left: View Photos Button & Subtle Carousel Dots */}
          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setGalleryOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-bold text-white border border-white/20 backdrop-blur hover:bg-[#ffcc00] hover:text-black hover:border-[#ffcc00] transition-all shadow-md group/btn cursor-pointer"
              title={`View all ${photos.length} photos of ${carName}`}
            >
              <Camera className="size-3 text-[#ffcc00] group-hover/btn:text-black transition-colors" />
              <span>View Photos ({photos.length})</span>
            </button>

            {photos.length > 1 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-black/50 px-2 py-1.5 rounded-full backdrop-blur-sm">
                {photos.slice(0, 5).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhotoIdx(idx);
                    }}
                    className={cn(
                      "size-1.5 rounded-full transition-all cursor-pointer",
                      idx === activePhotoIdx
                        ? "w-4 bg-[#ffcc00]"
                        : "bg-white/60 hover:bg-white",
                    )}
                    aria-label={`Go to photo ${idx + 1}`}
                  />
                ))}
                {photos.length > 5 && (
                  <span className="text-[9px] font-bold text-white/80 pl-0.5">
                    +{photos.length - 5}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Only show availability badge AFTER customer searches specific dates & times */}
          {hasSearchedDates && (
            <div className="absolute bottom-3 right-3 z-10">
              <span className="inline-flex items-center gap-1 rounded-full bg-black/85 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-400 backdrop-blur border border-emerald-500/30">
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                AVAILABLE
              </span>
            </div>
          )}
        </div>

        {/* CARD CONTENT */}
        <div className="flex flex-1 flex-col p-4 sm:p-5">
          {/* Header & Rating / Price Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="text-base sm:text-lg font-black text-foreground group-hover:text-amber-600 dark:group-hover:text-[#ffcc00] transition-colors truncate">
                {carName}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="size-3" />
                  Verified Fleet
                </span>
              </div>
            </div>

            {/* Clear 24H Price Typography */}
            <div className="text-right shrink-0">
              <div className="flex items-baseline justify-end gap-1">
                <span className="text-xl sm:text-2xl font-black text-amber-600 dark:text-[#ffcc00]">
                  <Money value={car.price_24_hours} />
                </span>
                <span className="text-xs font-semibold text-muted-foreground">/ day</span>
              </div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                24H TIER
              </p>
            </div>
          </div>

          {/* Key Specs Row */}
          <div className="my-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-1 font-semibold">
              <Gauge className="size-3 text-[#ffcc00]" />
              {car.transmission || "Automatic"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-1 font-semibold">
              <Users className="size-3 text-[#ffcc00]" />
              {car.capacity || 5} Seats
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-2.5 py-1 font-semibold">
              <Fuel className="size-3 text-[#ffcc00]" />
              {car.fuel_type || "Gasoline"}
            </span>
          </div>

          {/* Other Vehicle Features */}
          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
            {car.color && (
              <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-semibold">
                Color: {car.color}
              </span>
            )}
            <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-semibold">
              Aircon
            </span>
            <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 font-semibold text-foreground">
              Unlimited Miles
            </span>
          </div>

          {/* Flexible 10H & 12H Rates Strip */}
          <div className="mb-4 flex items-center justify-between rounded-xl bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            <span>
              10h Rate:{" "}
              <strong className="text-foreground font-black">
                <Money value={car.price_10_hours} />
              </strong>
            </span>
            <span className="text-border">&bull;</span>
            <span>
              12h Rate:{" "}
              <strong className="text-foreground font-black">
                <Money value={car.price_12_hours} />
              </strong>
            </span>
          </div>

          {/* Touch-Friendly Action Buttons (min-h-[44px]) */}
          <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-border bg-secondary/80 px-3 py-2.5 text-xs font-bold text-foreground transition-all hover:bg-secondary hover:border-[#ffcc00]/50 active:scale-[0.98] cursor-pointer"
              title="View all photos of this vehicle"
            >
              <Camera className="size-4 text-amber-600 dark:text-[#ffcc00]" />
              <span>{photos.length} Photos</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBookingMounted(true);
                setBookingOpen(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#ffcc00] px-3 py-2.5 text-xs font-black text-black shadow-md transition-all hover:bg-[#ffd633] active:scale-[0.98] cursor-pointer"
            >
              <CheckCircle2 className="size-4 stroke-[2.5]" />
              <span>{hasSearchedDates ? "Select Vehicle" : "Reserve Now"}</span>
            </button>

            {bookingMounted ? (
              <RentCarFlowDialog
                car={car}
                agreementHtml={agreementHtml}
                blockedRanges={blockedRanges}
                open={bookingOpen}
                onOpenChange={setBookingOpen}
                isLoggedIn={true}
                initialStartDate={initialStartDate}
                initialEndDate={initialEndDate}
                initialPickupTime={initialPickupTime}
                initialReturnTime={initialReturnTime}
                trigger={<span className="hidden" aria-hidden="true" />}
              />
            ) : null}
          </div>
        </div>
      </div>

      {/* PHOTO GALLERY & VEHICLE DETAIL LIGHTBOX */}
      {galleryOpen ? (
        <CarGalleryModal
          car={car}
          open={galleryOpen}
          onOpenChange={setGalleryOpen}
          onBookNow={() => {
            setGalleryOpen(false);
            setBookingMounted(true);
            setBookingOpen(true);
          }}
        />
      ) : null}
    </>
  );
}
