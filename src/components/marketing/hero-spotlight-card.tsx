"use client";

import { useEffect, useMemo, useState } from "react";
import { Car, Search } from "lucide-react";

import { CarImage } from "@/components/marketing/car-image";
import {
  MobileSearchSheet,
  type VehicleTypeOption,
} from "@/components/mobile/mobile-search-sheet";
import { carImageUrl, splitImagePaths } from "@/lib/storage";
import { cn } from "@/lib/utils";

export interface HeroSpotlightCar {
  id?: number;
  brand?: string | null;
  model?: string | null;
  year?: number | string | null;
  image_path?: string | null;
  price_10_hours?: number | null;
  price_12_hours?: number | null;
  price_24_hours?: number | null;
}

interface SpotlightItem {
  key: string;
  label: string;
  imageUrl: string;
  tierLabel: string;
}

function formatCarLabel(car: HeroSpotlightCar): string {
  const brand = (car.brand ?? "").trim();
  const model = (car.model ?? "").trim();
  const yearStr = car.year ? String(car.year).trim() : "";
  const base = [brand, model].filter(Boolean).join(" ");
  if (yearStr && !base.includes(yearStr)) {
    return [base, yearStr].filter(Boolean).join(" ") || "InstaCar Fleet";
  }
  return base || "InstaCar Fleet";
}

function formatRateTiers(car: HeroSpotlightCar): string {
  const tiers: string[] = [];
  if (Number(car.price_10_hours ?? 0) > 0) tiers.push("10H");
  if (Number(car.price_12_hours ?? 0) > 0) tiers.push("12H");
  if (Number(car.price_24_hours ?? 0) > 0) tiers.push("24H");
  return tiers.length > 0 ? tiers.join(" • ") : "10H • 12H • 24H";
}

/**
 * Dynamic hero spotlight card that renders index 0 deterministically during SSR
 * and randomizes to an eligible fleet vehicle on mount with zero hydration mismatch.
 */
export function HeroSpotlightCard({ cars = [] }: { cars?: HeroSpotlightCar[] }) {
  const eligible = useMemo<SpotlightItem[]>(() => {
    const items: SpotlightItem[] = [];

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const photos = splitImagePaths(car.image_path);
      const validPhoto = photos.find((p) => p.toLowerCase() !== "default.png");
      if (!validPhoto) continue;

      const imageUrl = carImageUrl(validPhoto);
      if (!imageUrl) continue;

      items.push({
        key: String(car.id ?? `${car.brand ?? "car"}-${car.model ?? i}-${i}`),
        label: formatCarLabel(car),
        imageUrl,
        tierLabel: formatRateTiers(car),
      });
    }

    return items;
  }, [cars]);

  const fallbackItem = useMemo<SpotlightItem>(() => {
    const firstCar = cars[0];
    return {
      key: "fallback",
      label: firstCar ? formatCarLabel(firstCar) : "InstaCar Fleet",
      imageUrl: carImageUrl("default.png"),
      tierLabel: firstCar ? formatRateTiers(firstCar) : "10H • 12H • 24H",
    };
  }, [cars]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (eligible.length <= 1) return;

    const storageKey = "instacar:hero-spotlight-idx";
    const frameId = window.requestAnimationFrame(() => {
      let prevIdx = 0;
      try {
        const stored = window.sessionStorage.getItem(storageKey);
        if (stored !== null) {
          const parsed = Number.parseInt(stored, 10);
          if (Number.isInteger(parsed) && parsed >= 0 && parsed < eligible.length) {
            prevIdx = parsed;
          }
        }
      } catch {
        // Ignore sessionStorage access issues
      }

      const candidates = eligible
        .map((_, idx) => idx)
        .filter((idx) => idx !== prevIdx);
      const nextIdx =
        candidates[Math.floor(Math.random() * candidates.length)] ?? 0;

      if (nextIdx !== 0) {
        setIsTransitioning(true);
        setActiveIndex(nextIdx);
        window.setTimeout(() => setIsTransitioning(false), 220);
      }

      try {
        window.sessionStorage.setItem(storageKey, String(nextIdx));
      } catch {
        // Ignore sessionStorage access issues
      }
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [eligible]);

  const activeItem = eligible[activeIndex] ?? eligible[0] ?? fallbackItem;

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border/80 bg-black/50 shadow-md">
      {activeItem.imageUrl ? (
        <CarImage
          key={activeItem.key}
          src={activeItem.imageUrl}
          alt={activeItem.label}
          fill
          sizes="(max-width: 767px) 92vw, (max-width: 1440px) 40vw, 560px"
          priority={activeIndex === 0}
          className={cn(
            "object-cover transition-opacity duration-300",
            isTransitioning ? "opacity-90" : "opacity-100",
          )}
        />
      ) : (
        <div className="flex size-full items-center justify-center bg-zinc-900 text-zinc-400">
          <Car className="size-12 opacity-60" aria-hidden="true" />
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-[11px] font-bold text-white">
        <span className="truncate drop-shadow-xs">{activeItem.label}</span>
        <span className="rounded-full bg-[#ffcc00] px-2.5 py-0.5 text-[10px] font-black text-black shrink-0 shadow-xs">
          {activeItem.tierLabel}
        </span>
      </div>
    </div>
  );
}

/**
 * Primary Hero CTA button that smoothly scrolls to the inline Search & Book Fleet widget,
 * falling back to the mobile search sheet if the inline widget is unavailable.
 */
export function HeroBookNowButton({
  vehicleTypes,
  desktopSearchTargetId = "book-now-search",
  targetPath = "/",
  hashTarget = "availability-schedule",
}: {
  vehicleTypes?: VehicleTypeOption[];
  desktopSearchTargetId?: string;
  targetPath?: string;
  hashTarget?: string;
}) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    const el = document.getElementById(desktopSearchTargetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 rounded-full bg-[#ffcc00] px-6 sm:px-7 py-3 text-sm font-black text-black shadow-lg transition-all hover:bg-[#ffd633] hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      >
        <Search className="size-4 stroke-[2.5]" />
        <span>Book Now</span>
      </button>

      <MobileSearchSheet
        open={open}
        onOpenChange={setOpen}
        vehicleTypes={vehicleTypes}
        targetPath={targetPath}
        hashTarget={hashTarget}
      />
    </>
  );
}
