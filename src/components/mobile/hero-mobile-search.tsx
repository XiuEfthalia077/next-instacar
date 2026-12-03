"use client";

import { useState } from "react";
import {
  ExploreHeroBanner,
  MobileSearchSheet,
  OurFleetCategoryStrip,
  type FleetCarSummary,
  type VehicleTypeOption,
} from "@/components/mobile/mobile-search-sheet";

export function HeroMobileSearch({
  totalFleetCount = 0,
  featuredCar,
  vehicleTypes,
  fleetTiles,
  targetPath = "/",
  hashTarget = "availability-schedule",
}: {
  totalFleetCount?: number;
  featuredCar?: FleetCarSummary | null;
  vehicleTypes?: VehicleTypeOption[];
  fleetTiles?: VehicleTypeOption[];
  targetPath?: string;
  hashTarget?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-5">
      <ExploreHeroBanner
        totalFleetCount={totalFleetCount}
        featuredCar={featuredCar}
        onOpenMobileSearch={() => setOpen(true)}
        desktopSearchTargetId="book-now-search"
        secondaryHref="/register"
        secondaryLabel="Create Free Account"
      />

      {fleetTiles && fleetTiles.length > 0 && (
        <OurFleetCategoryStrip
          categories={fleetTiles}
          getHref={(val) =>
            val === "All"
              ? "/#availability-schedule"
              : `/?type=${encodeURIComponent(val)}#availability-schedule`
          }
          viewAllHref="/#availability-schedule"
        />
      )}

      <MobileSearchSheet
        open={open}
        onOpenChange={setOpen}
        vehicleTypes={vehicleTypes}
        targetPath={targetPath}
        hashTarget={hashTarget}
      />
    </div>
  );
}
