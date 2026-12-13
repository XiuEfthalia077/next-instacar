import Link from "next/link";
import { ArrowRight, Car, ShieldCheck, Sparkles } from "lucide-react";

import {
  HeroBookNowButton,
  HeroSpotlightCard,
  type HeroSpotlightCar,
} from "@/components/marketing/hero-spotlight-card";
import { KayakHeroSearch } from "@/components/marketing/kayak-hero-search";
import {
  deriveHeroFleetTiles,
  deriveVehicleTypeOptions,
  type FleetCarSummary,
} from "@/lib/fleet-filters";

type HeroCar = FleetCarSummary & HeroSpotlightCar;

export function Hero({
  todayStr,
  totalFleetCount,
  cars,
}: {
  todayStr?: string;
  totalFleetCount?: number;
  cars?: HeroCar[];
}) {
  const vehicleTypes = deriveVehicleTypeOptions(cars);
  const fleetTiles = deriveHeroFleetTiles(cars, true);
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

      <div className="relative mx-auto w-full lg:w-[90%] max-w-[1600px] px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Hero Banner + Trust Strip + Centered Our Fleet Strip */}
        <div className="space-y-5">
          <div className="space-y-4">
            {/* Screen 1 Hero Banner Card */}
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-lg">
              <div
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  background:
                    "radial-gradient(circle at 80% 35%, rgba(255,204,0,0.16), transparent 60%)",
                }}
              />

              <div className="relative grid grid-cols-1 md:grid-cols-12 items-center gap-6 p-5 sm:p-7 lg:p-9">
                {/* Left Copy & Book Now Pill CTA */}
                <div className="md:col-span-7 text-left space-y-3.5">
                  <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-foreground leading-[1.1]">
                    <span className="text-amber-800 dark:text-[#ffcc00]">Book Now</span>
                    <br />
                    Rent a Car for Your Next Trip
                  </h1>

                  <p className="max-w-xl text-xs sm:text-sm md:text-base text-muted-foreground leading-relaxed">
                    Transparent 10H, 12H &amp; 24H rates across Iloilo &amp; Panay — thoroughly pre-inspected for every trip.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <HeroBookNowButton vehicleTypes={vehicleTypes} />

                    <Link
                      href="/register"
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background/70 px-5 py-3 text-xs sm:text-sm font-bold text-foreground transition-all hover:bg-muted hover:border-[#ffcc00]/60"
                    >
                      <span>Create Free Account</span>
                    </Link>
                  </div>
                </div>

                {/* Right Dynamic Vehicle Spotlight */}
                <div className="hidden sm:block md:col-span-5">
                  <HeroSpotlightCard cars={cars} />
                </div>
              </div>
            </div>

            {/* Trust Badge Strip */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ffcc00]/50 bg-[#ffcc00]/15 px-3.5 py-1.5 text-[11px] sm:text-xs font-black text-amber-800 dark:text-[#ffcc00] shadow-xs">
                <Sparkles className="size-3.5 shrink-0" />
                <span>
                  {count > 0
                    ? `${count} Vehicles Available`
                    : "Full Fleet Available"}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-foreground shadow-xs">
                <ShieldCheck className="size-3.5 shrink-0 text-amber-800 dark:text-[#ffcc00]" />
                <span>LTFRB/LTO Compliant</span>
              </span>
            </div>
          </div>

          {/* Centered Our Fleet Quick-Category Strip */}
          {fleetTiles.length > 0 && (
            <div className="rounded-2xl border border-border bg-card/80 p-3.5 sm:p-4 text-left shadow-xs">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Car className="size-4 text-amber-800 dark:text-[#ffcc00]" />
                  <span>Our Fleet</span>
                </h2>

                <Link
                  href="/#availability-schedule"
                  className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 dark:text-[#ffcc00] hover:underline"
                >
                  <span>View All</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>

              <div className="flex flex-wrap items-stretch justify-center gap-2.5 sm:gap-3">
                {fleetTiles.map((cat) => (
                  <Link
                    key={cat.value}
                    href={
                      cat.value === "All"
                        ? "/#availability-schedule"
                        : `/?type=${encodeURIComponent(cat.value)}#availability-schedule`
                    }
                    className="group flex min-w-[104px] sm:min-w-[128px] lg:flex-1 lg:max-w-[190px] flex-col items-center justify-center rounded-xl border border-border/80 bg-background/70 px-3 py-2.5 text-center transition-all hover:border-[#ffcc00] hover:bg-[#ffcc00]/10 active:scale-[0.98]"
                  >
                    <div className="mb-1 flex size-8 items-center justify-center rounded-lg bg-[#ffcc00]/15 text-amber-800 dark:text-[#ffcc00] transition-colors group-hover:bg-[#ffcc00] group-hover:text-black">
                      <Car className="size-4" />
                    </div>
                    <span className="text-xs font-black text-foreground whitespace-nowrap">
                      {cat.label}
                    </span>
                    <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                      {cat.seatsLabel}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Inline Two-Step "Search & Book Fleet" Widget (Mobile & Desktop) */}
        <KayakHeroSearch
          defaultDate={todayStr}
          vehicleTypes={vehicleTypes}
        />
      </div>
    </section>
  );
}
