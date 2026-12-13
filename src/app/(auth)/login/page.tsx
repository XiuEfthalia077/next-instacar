import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2, ShieldCheck, Sparkles, Star } from "lucide-react";

import { InstaCarLogo } from "@/components/common/instacar-logo";
import { LoginForm } from "@/components/auth/login-form";
import { LoginGarageStage } from "@/components/auth/login-garage-stage";
import { readFlash, searchParam } from "@/lib/flash";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your InstaCar account to manage bookings, fleet schedules, and rentals.",
};

async function LoginFormSlot({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const flash = readFlash(params);
  const next = searchParam(params, "next");

  return (
    <LoginForm
      flash={flash.success}
      errorFlash={flash.error}
      warningFlash={flash.warning}
      next={next}
    />
  );
}

/**
 * Split-screen login page (Task 1.5):
 * Left: Visual brand showcase with vehicle graphics and trust badges.
 * Right: High-conversion login form with Email, Password, and Google OAuth.
 */
export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main
      id="main-content"
      className="min-h-screen w-full grid grid-cols-1 md:grid-cols-12 bg-background font-sans text-foreground"
    >
      {/* ── Left / Top Column: Interactive Fleet Garage Showcase ── */}
      <div className="relative flex md:col-span-6 lg:col-span-7 flex-col justify-between overflow-hidden bg-[#090B0F] px-4 py-4 sm:px-6 sm:py-6 md:p-8 lg:p-10 text-[#F8FAFC] border-b md:border-b-0 md:border-r border-white/10">
        {/* Ambient Glow Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              "radial-gradient(circle at 28% 24%, rgba(250,204,21,0.22), transparent 68%), linear-gradient(to bottom, transparent, rgba(0,0,0,0.85))",
          }}
        />

        {/* Top Branding */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="InstaCar Home"
            className="inline-flex items-center transition-opacity hover:opacity-90"
          >
            <InstaCarLogo
              tone="dark"
              showTagline={true}
              className="h-9 md:h-10 w-auto"
            />
          </Link>

          <div className="inline-flex md:hidden items-center gap-1 rounded-full border border-[#FACC15]/35 bg-[#FACC15]/10 px-2.5 py-1 text-[11px] font-bold text-[#FACC15]">
            <Sparkles className="size-3" aria-hidden="true" />
            <span>Iloilo Fleet</span>
          </div>
        </div>

        {/* Central Garage Stage & Brand Presentation */}
        <div className="relative z-10 my-3 md:my-auto md:py-5 w-full max-w-xl mx-auto md:mx-0 space-y-4">
          <div className="hidden md:block">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FACC15]/40 bg-[#FACC15]/15 px-3.5 py-1 text-xs font-bold text-[#FACC15] mb-3">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Panay &amp; Iloilo Premier Car Rental</span>
            </div>

            <h2 className="text-2xl lg:text-3xl xl:text-4xl font-black tracking-tight leading-tight text-[#F8FAFC] mb-2">
              Fast, transparent,{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FACC15] to-amber-200">
                effortless mobility.
              </span>
            </h2>

            <p className="text-xs lg:text-sm text-slate-300 leading-relaxed">
              Manage reservations, track live fleet schedules, and unlock seamless doorstep delivery.
            </p>
          </div>

          <LoginGarageStage />

          <div className="hidden md:grid grid-cols-2 gap-2.5 text-xs font-semibold text-slate-200 pt-1">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span>10h, 12h &amp; 24h Flexible Tiers</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span>Doorstep Delivery Across Iloilo</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[#FACC15] shrink-0" aria-hidden="true" />
              <span>Thoroughly Pre-Inspected Fleet</span>
            </div>
            <div className="flex items-center gap-2">
              <Star className="size-4 text-[#FACC15] shrink-0 fill-[#FACC15]" aria-hidden="true" />
              <span>4.6/5 Verified Customer Rating</span>
            </div>
          </div>
        </div>

        {/* Bottom Micro Footer (Desktop) */}
        <div className="relative z-10 hidden md:flex text-xs text-slate-300 items-center justify-between">
          <p>&copy; 2026 InstaCar Rental Services. All rights reserved.</p>
          <div className="flex gap-4">
            <Link href="/terms" className="hover:text-[#FACC15] transition">Terms</Link>
            <Link href="/privacy" className="hover:text-[#FACC15] transition">Privacy</Link>
          </div>
        </div>
      </div>

      {/* ── Right / Bottom Column: Sign In Form ── */}
      <div className="md:col-span-6 lg:col-span-5 flex flex-col justify-center px-5 py-6 sm:px-10 sm:py-10 lg:px-14">
        <div className="mx-auto w-full max-w-md sm:max-w-[460px]">
          <div className="mb-5 sm:mb-6">
            <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
              Welcome back
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1.5">
              Enter your credentials to access your InstaCar dashboard.
            </p>
          </div>

          <Suspense fallback={<div className="h-72 flex items-center justify-center text-xs text-muted-foreground">Loading authentication form...</div>}>
            <LoginFormSlot searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
