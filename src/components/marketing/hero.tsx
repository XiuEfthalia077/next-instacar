import { KayakHeroSearch } from "@/components/marketing/kayak-hero-search";
import { HeroMobileSearch } from "@/components/mobile/hero-mobile-search";
import {
  deriveHeroFleetTiles,
  deriveVehicleTypeOptions,
  type FleetCarSummary,
} from "@/components/mobile/mobile-search-sheet";

export function Hero({
  todayStr,
  totalFleetCount,
  cars,
}: {
  todayStr?: string;
  totalFleetCount?: number;
  cars?: FleetCarSummary[];
}) {
  const vehicleTypes = deriveVehicleTypeOptions(cars);
  const fleetTiles = deriveHeroFleetTiles(cars, true);
  const featuredCar = cars && cars.length > 0 ? cars[0] : null;
  const count = totalFleetCount ?? cars?.length ?? 0;

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-background via-muted/20 to-background py-6 md:py-12 lg:py-16 transition-colors">
      {/* Background Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-60"
        style={{
          background:
            "radial-gradient(circle at 50% 20%, rgba(255,204,0,0.16), transparent 70%)",
        }}
      />

      <div className="relative mx-auto w-full max-w-[1320px] px-3 sm:px-4 space-y-6">
        {/* Screen 1 Hero Banner + 3-Badge Trust Strip + Our Fleet Horizontal Strip */}
        <HeroMobileSearch
          totalFleetCount={count}
          featuredCar={featuredCar}
          vehicleTypes={vehicleTypes}
          fleetTiles={fleetTiles}
          targetPath="/"
          hashTarget="availability-schedule"
        />

        {/* Desktop Two-Step "Search & Book Fleet" Widget */}
        <div className="hidden md:block">
          <KayakHeroSearch
            defaultDate={todayStr}
            vehicleTypes={vehicleTypes}
          />
        </div>
      </div>
    </section>
  );
}
