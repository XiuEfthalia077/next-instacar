# InstaCar Regression Audit & Remediation Manuscript

**Date:** 2026-12-06  
**Repository:** `c:\instacar\next-instacar`  
**Targets Audited:**
1. Production baseline: `https://instacarbookings.com/` (`308` → `https://www.instacarbookings.com/`)
2. Local verification & multi-role regression: `http://localhost:3000`  
**Tooling Used:** `chrome-devtools` MCP (`lighthouse_audit`, `performance_start_trace`, `performance_analyze_insight`, `take_heapsnapshot`, `compare_heapsnapshots`, `get_heapsnapshot_details`, `list_network_requests`, `list_console_messages`, `evaluate_script`), Playwright Chromium + `axe-core`, and `npx tsc --noEmit`.

---

## 1. Executive Summary

A full 5-phase production baseline audit on `https://instacarbookings.com/` followed by two targeted remediation rounds and a multi-role regression pass on `http://localhost:3000` (across **Public**, **Customer (`user`)**, **Staff (`staff`)**, **Operator (`operator`)**, and **Admin (`admin`)** roles) resolved all **P0** crashes, **P1** functional/security/LCP/accessibility blockers, and **Quick Win** items:

- **Production Homepage `/` SSR Crash (P0)** — Fixed by moving pure fleet helpers out of `"use client"` into `src/lib/fleet-filters.ts`.
- **Booking Details Rules-of-Hooks Crash (P0)** — Fixed in `src/components/shared/edit-reservation-dialog.tsx` so `/shared/booking_details?id=226` renders cleanly for both `staff` and `admin`.
- **Modal Focus Traps (P0)** — Fixed in `src/components/ui/dialog.tsx` (`CarGalleryModal`, `RentCarFlowDialog`, `ManualBookingDialog`, `AddUserDialog` all trap and enter focus cleanly).
- **Accessibility Scores (Mobile Lighthouse)** —
  - `/`: Accessibility **86 → 98**, Agentic Browsing **33 → 100** (`select-name`, `color-contrast`, `target-size`, and `nested-interactive` resolved).
  - `/availability`: Accessibility **87 → 100**, Agentic Browsing **50 → 100**.
  - `/admin/dashboard`: Accessibility **100**, Agentic Browsing **100**, SEO **100**.
- **Performance & LCP** — `/availability` LCP resource load delay reduced from **1,199 ms → 578 ms** (`LCP 1,443 ms`, `CLS 0.00`) via eager priority loading on the LCP image and `supabase.co` preconnect.

---

## 2. Chronological Remediation Log

### Round 1 — Initial P0 & P1 Stabilization Patches

1. **P0 Homepage SSR Crash (`src/lib/fleet-filters.ts`, `src/components/marketing/hero.tsx`, `src/components/mobile/mobile-search-sheet.tsx`)**
   - **Root Cause:** Server Component `hero.tsx` imported and called `deriveVehicleTypeOptions` and `deriveHeroFleetTiles` from `"use client"` module `mobile-search-sheet.tsx`, throwing React error `#441` (`Ref: 2180241322`) during SSR.
   - **Change:** Extracted `deriveVehicleTypeOptions`, `deriveHeroFleetTiles`, `FleetCarSummary`, and pure date/duration helpers into non-client `src/lib/fleet-filters.ts` and imported them in both `hero.tsx` and `mobile-search-sheet.tsx`.

2. **P0 Modal Focus Entry & Focus Trap (`src/components/ui/dialog.tsx`)**
   - **Root Cause:** `DialogTrigger` called `e.currentTarget?.blur()` and `DialogContent` defaulted `onOpenAutoFocus` / `onCloseAutoFocus` to `e.preventDefault()`, preventing focus entry and allowing `Tab` to escape behind open dialogs.
   - **Change:** Removed `e.currentTarget?.blur()` and the `e.preventDefault()` fallbacks so Radix manages focus entry, trapping, and trigger restoration natively.

3. **P1 React `#418` Hydration Mismatch (`src/components/marketing/public-availability-view.tsx`, `src/app/layout.tsx`)**
   - **Root Cause:** `getDefaultSearchDates()` read `new Date()` during initial render and `themeScript` mutated `<html>` classes without alignment.
   - **Change:** Deferred `getDefaultSearchDates()` to `useEffect` in `public-availability-view.tsx` and aligned `themeScript` with `suppressHydrationWarning` in `layout.tsx`.

4. **P1 Cookie `Secure` Flags (`src/utils/supabase/{client,server,middleware}.ts`, `src/lib/actions/auth.ts`)**
   - **Root Cause:** `@supabase/ssr` defaulted `cookieOptions.secure` to unset (`false` observed live on PKCE cookies) and `instacar_view_branch` omitted `secure`.
   - **Change:** Configured `cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" }` in `server.ts` and `middleware.ts`, protocol-aware `secure` in `client.ts`, and `secure: process.env.NODE_ENV === "production"` on `instacar_view_branch`.

5. **P1 LCP Image Load Delay (`src/components/marketing/car-image.tsx`, `src/components/mobile/mobile-search-sheet.tsx`, `src/components/marketing/public-availability-view.tsx`, `src/app/layout.tsx`)**
   - **Root Cause:** Above-the-fold LCP image used `loading="lazy"` without `fetchPriority="high"`, competed with 25 simultaneous image preloads, and lacked `preconnect` to Supabase storage.
   - **Change:** Added `priority` prop to `CarImage` (`loading="eager"` + `fetchPriority="high"` for hero/first card only, `loading="lazy"` for offscreen cards) and `<link rel="preconnect" href="https://hdzqeenmhtaynyklatgx.supabase.co" crossOrigin="anonymous" />` in `layout.tsx`.

6. **P1 Initial Form Labels & Password Toggle Focus (`src/components/marketing/public-availability-view.tsx`, `src/components/mobile/mobile-search-sheet.tsx`, `src/components/auth/password-field.tsx`, `src/app/globals.css`)**
   - **Change:** Wired `htmlFor="avail-vehicle-type"` / `id="avail-vehicle-type"` and `mobile-vehicle-type`; removed `tabIndex={-1}` on `.toggle-password`, added `aria-pressed={visible}`, and enforced a `44x44px` hit target with `:focus-visible` outline.

---

### Round 2 — Top 5 Quick Wins

1. **Quick Win 1 — `EditReservationDialog` Rules-of-Hooks Crash (`src/components/shared/edit-reservation-dialog.tsx`)**
   - **Root Cause:** `const [pastConfirmedRef] = [useRef(false)];` wrapped `useRef` in an array literal compiled by React Compiler (`reactCompiler: true`), shifting hook #16 from `useRef` to `useEffect` on re-render and throwing `commitHookEffectListUnmount`.
   - **Change:** Replaced with `const pastConfirmedRef = useRef(false);`, moved `normalizedStatus` / `isVehicleLocked` below all hooks so every `useState`/`useRef`/`useEffect` runs unconditionally at the top, and eliminated synchronous `setState` inside `useEffect`.

2. **Quick Win 2 — `DatePicker` Sibling Clear Button & Remaining Form Labels**
   - **`src/components/common/date-picker.tsx`:** Removed nested `<span role="button">` inside `<PopoverTrigger><button>`; rendered `<button type="button" aria-label="Clear date">` as a sibling outside `<Popover>` with an `h-7 w-7` (`28x28px`) hit area and `pr-16` clearance; moved `id={id}` onto the trigger `<button>`.
   - **Labeled controls:** Added explicit `htmlFor`/`id` or `aria-label` across `src/components/marketing/kayak-hero-search.tsx` (`hero-vehicle-type`, `hero-pickup-date`, `hero-pickup-time`, `hero-return-date`, `hero-return-time`), `src/components/common/filter-bar.tsx`, `src/components/admin/manual-booking-dialog.tsx` (`manual-car-id`, `manual-override-conflict`, member search `aria-label`), `src/app/(dash)/staff/bookings_manual/page.tsx`, `src/app/(dash)/user/mybookings/page.tsx`, and `src/app/(dash)/admin/financials/page.tsx`.

3. **Quick Win 3 — `/` Hero Search Submission & Guest `getUser()` Guard**
   - **`src/components/marketing/kayak-hero-search.tsx`:** Updated `#book-now-search` submission on `/` to update URL search params + `#availability-schedule` via `window.history.pushState` (synchronizing `useSearchParams()` in `LandingAvailabilitySection`) and smoothly scroll to `#availability-schedule`.
     - *Observation during verification:* Because `pushState` updates `useSearchParams()` immediately on a server-rendered route, submitting on `/` logs a client/server `SearchResultsBanner` hydration diff in dev mode even as the URL updates and filters cleanly (`count={8}`).
   - **`src/components/mobile/mobile-bottom-bar.tsx`, `src/components/customer/rent-car-flow-dialog.tsx`:** Gated browser `supabase.auth.getUser()` calls behind `supabase.auth.getSession()`.
     - *Observation during verification:* On `/availability`, `fetch`/`xhr` requests dropped to `0` (`0` `403` errors). On `/` after redirect from a previously authenticated browser tab, 3 `403`s still fired when stale session state triggered `getUser()`.

4. **Quick Win 4 — `public.customer_directory` RPC, Edge RBAC & Logout Cookie Cleanup**
   - **`supabase/migrations/20260101002600_customer_directory_rpc.sql`:** Added migration defining `public.customer_directory(p_branch_id bigint default null, p_search text default null)` with branch-scoped booking aggregates and verification document fields.
   - **`src/lib/data/users.ts` & `src/app/(dash)/staff/customers/page.tsx`:** Updated `customerDirectory()` to query `users` (`role = 'user'`) and `bookings` directly with branch scoping and search filtering, eliminating the missing-RPC schema-cache error on `/staff/customers` (verified rendering 25 customer rows with 0 errors).
   - **`src/proxy.ts`:** Updated `roleCanVisit` to deny `staff` on `/shared/my_car_schedules` at the edge (`307` → `/staff/dashboard` with `Cache-Control: no-store, no-cache, must-revalidate`).
   - **`src/lib/actions/auth.ts`:** Deleted `VIEW_BRANCH_COOKIE` (`instacar_view_branch`) in `signOutAction`.

5. **Quick Win 5 — Light-Mode & `Available` Badge Contrast**
   - **`src/components/common/availability-calendar.tsx`:** Upgraded `Available` legend badge from `bg-emerald-600` to `bg-emerald-700` (`>= 4.5:1` with white text) and paired day/footer colors (`text-emerald-800 dark:text-emerald-400`, `text-rose-700 dark:text-rose-400`, `text-amber-800 dark:text-[#ffcc00]`).
   - **`src/app/globals.css`, `src/components/marketing/site-navbar.tsx`, `src/components/marketing/site-footer.tsx`:** Scoped white-to-yellow `.brand-gradient-text` to `.dark .brand-gradient-text` (`color: var(--foreground)` in light mode) and paired `text-amber-800 dark:text-[#ffcc00]`.
   - **Marketing, Public & Dashboard Surfaces:** Replaced un-scoped `text-amber-500`, `text-amber-600`, `text-emerald-400`, and `text-[#ffcc00]` across 23+ marketing and dashboard files (`public-availability-view.tsx`, `mobile-search-sheet.tsx`, `contact-section.tsx`, `features.tsx`, `featured-cars-carousel.tsx`, `fleet-section.tsx`, `landing-availability-section.tsx`, `reviews-section.tsx`, `stats-strip.tsx`, `action-check-card.tsx`, `booking-mobile-card.tsx`, `needs-attention-panel.tsx`, `today-schedule-card.tsx`, `StatCard.tsx`, `calendar-view.tsx`, `admin/dashboard`, `admin/financials`, `admin/review_list`, `shared/booking_details`, `shared/cars`, `shared/my_car_schedules`, `user/mybookings`, `dash/error.tsx`).

---

## 3. Complete File Change Manifest

### New Project Files Created
- `src/lib/fleet-filters.ts` — Pure non-client fleet filter, vehicle-type, and tile helper utilities
- `supabase/migrations/20260101002600_customer_directory_rpc.sql` — SQL RPC migration for `public.customer_directory`
- `REGRESSION_AUDIT_MANUSCRIPT.md` — This regression test and change manuscript

### Modified Tracked Files (47 Source/Doc Files; `48 files changed, 647 insertions(+), 625 deletions(-)` pre-manuscript)
- **Routing, Auth & Data:** `src/proxy.ts`, `src/lib/actions/auth.ts`, `src/lib/data/users.ts`, `src/utils/supabase/client.ts`, `src/utils/supabase/server.ts`, `src/utils/supabase/middleware.ts`
- **App Layouts & Pages:** `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(dash)/error.tsx`, `src/app/(dash)/admin/dashboard/page.tsx`, `src/app/(dash)/admin/financials/page.tsx`, `src/app/(dash)/admin/review_list/page.tsx`, `src/app/(dash)/shared/booking_details/page.tsx`, `src/app/(dash)/shared/cars/page.tsx`, `src/app/(dash)/shared/my_car_schedules/page.tsx`, `src/app/(dash)/staff/bookings_manual/page.tsx`, `src/app/(dash)/staff/customers/page.tsx`, `src/app/(dash)/user/mybookings/page.tsx`
- **UI, Booking & Common Components:** `src/components/ui/dialog.tsx`, `src/components/common/date-picker.tsx`, `src/components/common/availability-calendar.tsx`, `src/components/common/filter-bar.tsx`, `src/components/auth/password-field.tsx`, `src/components/shared/edit-reservation-dialog.tsx`, `src/components/shared/StatCard.tsx`, `src/components/shared/calendar-view.tsx`, `src/components/admin/manual-booking-dialog.tsx`, `src/components/customer/rent-car-flow-dialog.tsx`
- **Marketing & Mobile Components:** `src/components/marketing/hero.tsx`, `src/components/marketing/kayak-hero-search.tsx`, `src/components/marketing/public-availability-view.tsx`, `src/components/marketing/landing-availability-section.tsx`, `src/components/marketing/car-image.tsx`, `src/components/marketing/contact-section.tsx`, `src/components/marketing/featured-cars-carousel.tsx`, `src/components/marketing/features.tsx`, `src/components/marketing/fleet-section.tsx`, `src/components/marketing/reviews-section.tsx`, `src/components/marketing/site-footer.tsx`, `src/components/marketing/site-navbar.tsx`, `src/components/marketing/stats-strip.tsx`, `src/components/mobile/mobile-bottom-bar.tsx`, `src/components/mobile/mobile-search-sheet.tsx`
- **Dashboard Cards:** `src/components/dashboard/action-check-card.tsx`, `src/components/dashboard/booking-mobile-card.tsx`, `src/components/dashboard/needs-attention-panel.tsx`, `src/components/dashboard/today-schedule-card.tsx`
- **Repo Docs:** `AGENTS.md`

---

## 4. Multi-Role Route × Role Coverage Matrix (`http://localhost:3000`)

| Route | Allowed Role(s) | Render / HTTP | RBAC & Functional Verification |
| :--- | :--- | :--- | :--- |
| `/` | Public | `200` Pass (Desktop + Mobile) | Hero renders cleanly (no Error Boundary); `#book-now-search` updates URL & filters (`count={8}`); Lighthouse Mobile A11y **98**, Agentic **100** |
| `/availability`, `/public/cars` | Public | `200` Pass (Desktop + Mobile) | 0 React `#418` errors; 0 `/auth/v1/user` `403`s; category pills, `CarGalleryModal`, `RentCarFlowDialog` pass; Lighthouse Mobile A11y **100**, Agentic **100**, SEO **100** |
| `/privacy`, `/terms`, `/register`, `/user/forgot`, `/user/reset` | Public | `200` Pass (Desktop + Mobile) | Clean render; `/api/auth/check-email` returns `200` |
| `/login` | Public (Signed-out) | `200` Pass (Desktop + Mobile) | `PasswordField` toggle Tab-reachable (`44x44px`, `aria-pressed`); signed-in redirects to `ROLE_HOME` |
| `/profile` | All signed-in | `200` → role profile | Signed-out redirects to `/login?next=/profile` |
| `/user`, `/user/dashboard`, `/user/cars`, `/user/mybookings`, `/user/profile`, `/leave_review` | `user` | `200` Pass (Desktop + Mobile) | `user` blocked → `/user/dashboard` on `/staff/*`, `/operator/*`, `/admin/*`, `/shared/cars`, and `403` on `/api/financials/export-excel` |
| `/staff`, `/staff/dashboard`, `/staff/bookings`, `/staff/bookings_manual`, `/staff/staff_gross`, `/staff/staff_revenue`, `/staff/staff_settlements` | `staff` | `200` Pass (Desktop + Mobile) | `ManualBookingDialog` focus trap & `Mine Only` pass; `staff` blocked → `/staff/dashboard` on `/operator/*`, `/admin/*`, and `403` on export API |
| `/staff/customers` | `staff` | `200` Pass (after Quick Win 4) | Renders `Customer Directory` with 25 rows and 0 RPC/console errors |
| `/operator`, `/operator/dashboard`, `/operator/bookings`, `/operator/revenue` | `operator` | `200` Pass (Desktop + Mobile) | `operator` blocked → `/operator/dashboard` on `/staff/*`, `/admin/*`, and `403` on export API (`operator/view_car` skipped: test account owns 0 cars) |
| `/shared/calendar`, `/shared/cars`, `/shared/profile` | `admin`, `staff`, `operator` | `200` Pass (Desktop + Mobile) | `user` redirected to `/user/dashboard` |
| `/shared/my_car_schedules` | `admin`, `operator` | `200` (`admin`/`operator`), `307` (`staff`) | Edge-guarded in `src/proxy.ts` → `staff` gets `307` → `/staff/dashboard` (`Cache-Control: no-store`) before RSC render |
| `/shared/booking_details?id=226` | `admin`, `staff`, `operator` | `200` Pass (after Quick Win 1) | Renders `Booking Details #226` and opens/closes `EditReservationDialog` cleanly for `staff` and `admin` |
| `/admin`, `/admin/dashboard`, `/admin/bookings_online`, `/admin/bookings_manual`, `/admin/branches`, `/admin/contact_messages`, `/admin/financials` (`overview`/`revenue`/`expenses`/`income`), `/admin/operator_revenue`, `/admin/remittance`, `/admin/review_list`, `/admin/settlements`, `/admin/staff`, `/admin/users` + redirect aliases | `admin` | `200` Pass (Desktop + Mobile) | `/api/financials/export-excel` returns `200`; `instacar_view_branch` switches cleanly (`1` ↔ `all`) and is deleted on `signOutAction`; `/admin/dashboard` Lighthouse A11y **100**, Agentic **100** |

---

## 5. Before vs. After Verification Table

| Metric / Check | Before (Baseline) | After (Quick Wins Verified) |
| :--- | :--- | :--- |
| TypeScript (`npx tsc --noEmit`) | Pre-patch baseline | **Exit code `0` (0 errors)** |
| Homepage `/` SSR & Render | Crashed into `error.tsx` (`Ref: 2180241322`, React `#441`) | **HTTP `200`**, Hero renders cleanly, 0 React `#441`/`#418` errors |
| `/shared/booking_details?id=226` (`staff` & `admin`) | Crashed (`EditReservationDialog` Rules-of-Hooks `16. useRef -> useEffect`) | **HTTP `200`**, `Booking Details #226` & `EditReservationDialog` open/close cleanly |
| `/` Lighthouse Mobile Accessibility / Agentic Browsing | `86` / `33` (`select-name`, `color-contrast`, `target-size` failed) | **`98` / `100`** (`select-name`, `color-contrast`, `target-size`, `nested-interactive` passed) |
| `/availability` Lighthouse Mobile Accessibility / Agentic Browsing | `87` / `50` | **`100` / `100`** (`46` passed, `0` A11y failures) |
| `/availability` LCP & Resource Load Delay | `1,673 ms` (`1,199 ms` load delay) | **`1,443 ms` (`578 ms` load delay)**, `CLS 0.00` |
| `/staff/customers` | Failed RPC `public.customer_directory` (`0` customers) | **25 customer rows rendered, 0 errors** (+ SQL migration added) |
| `staff` → `/shared/my_car_schedules` | `200` RSC shell flash before post-render redirect | **Edge `307` → `/staff/dashboard`** (`Cache-Control: no-store`) |
| `admin` logout `instacar_view_branch` | Cookie persisted after logout | **Cookie deleted on `signOutAction`** |
| `/availability` unauthenticated `/auth/v1/user` `403`s | 4× `403` console/network errors | **0 `fetch`/`xhr` `403` requests** |

---

## 6. Remaining P2 / P3 Backlog

1. **`/` Hero Search `pushState` Hydration Warning:** `KayakHeroSearch` `window.history.pushState` updates `useSearchParams()` client-side while server-rendered `LandingAvailabilitySection` differs on `SearchResultsBanner`; switch to a clean client-state filter or `router.replace` with `scroll: false` + programmatic scroll in `useEffect`.
2. **`/` Heading Order (`heading-order`):** `<h6 className="text-xs font-bold">` ("Phone & WhatsApp Support" in `src/components/marketing/contact-section.tsx`) skips heading levels (`h2` → `h6`); replace with `<h3>` or `<p>`.
3. **`/login` Next.js Dev Error & Landmarks:** Wrap `connection()`/dynamic searchParams on `/login` in `<Suspense>` (or `export const instant = false`) and wrap `/login` content in a `<main>` landmark.
4. **Detached DOM Retention on `/availability`:** 5 modal/filter cycles left 22,588 objects (`1,436 kB` shallow) retained by detached DOM nodes (`13` `Detached <img>`); audit `CarGalleryModal` / filter unmount cleanup.
5. **Admin/Staff `RentCarFlowDialog` & `ManualBookingDialog` Minor A11y:** Add `tabIndex={0}` to the scrollable Terms box in `RentCarFlowDialog`, `aria-label` on `DatePicker`/`TimePicker` popovers, and address the remaining `ManualBookingDialog` `<select>`/`label-content-name-mismatch` items.
6. **CSP in Dev & Nonce Hardening:** Conditionally skip or allow `va.vercel-scripts.com` in dev CSP, and tighten `'unsafe-inline'` in production `script-src` alongside BFF/HttpOnly auth hardening.
7. **Image Delivery & Cache TTL:** Route Supabase `car-images` through Next.js `<Image>` (`/_next/image`, WebP/AVIF + responsive `sizes`) and raise immutable asset `Cache-Control` TTL above `3600s`.

---

## 7. Round 3 Final Polish & Production Build Verification

### Round 3 Changes Applied
1. **Stale Token `403` Cleanup (`src/utils/supabase/client.ts`, `src/components/mobile/mobile-bottom-bar.tsx`, `src/components/customer/rent-car-flow-dialog.tsx`):**
   - Added `getVerifiedClientUser(supabase)` gating `getUser()` behind `getSession()` and calling `await supabase.auth.signOut({ scope: "local" })` on `401`/`403`/`400` `AuthApiError` to clear stale `sb-*-auth-token*` cookies/storage locally; ignored duplicate `INITIAL_SESSION` callbacks in `MobileBottomBar`.
2. **`SearchResultsBanner` Hydration Fix (`src/components/marketing/kayak-hero-search.tsx`, `src/components/marketing/landing-availability-section.tsx`):**
   - Initialized filter/date state deterministically for SSR/hydration (`"All"` / `undefined` / `""`), synced `useSearchParams()` and custom `instacar:hero-search` / `instacar:hero-reset` events inside `useEffect`, and dispatched `instacar:hero-search` alongside `window.history.pushState` on `/` submit.
3. **Modal & Filter Memory Cleanup + A11y (`src/components/customer/car-gallery-modal.tsx`, `src/components/marketing/public-availability-view.tsx`, `src/components/customer/rent-car-flow-dialog.tsx`):**
   - Guarded `CarGalleryModal` (`return null` when `!open || !car`, inner `CarGalleryModalContent` keyed by `car.id`), conditionally mounted `CarGalleryModal`, `MobileSearchSheet`, and all 5 `RentCarFlowDialog` inner dialogs only when open, extracted `React.memo` `PublicAvailabilityCarCard` with `useCallback` handlers, and added `tabIndex={0} role="region" aria-label="Terms and Conditions"` + `<h3>` gallery heading order.
4. **Next.js `<Image>` Optimization & Admin Streaming (`next.config.ts`, `src/components/marketing/car-image.tsx`, `src/components/mobile/mobile-search-sheet.tsx`, `src/app/(dash)/admin/dashboard/page.tsx`):**
   - Configured `images.formats: ["image/avif", "image/webp"]` and `remotePatterns` for `*.supabase.co`; switched `CarImage` to Next.js `<Image>` (`/_next/image`, responsive `sizes`, `preload={priority}`, `fetchPriority="high"` on Hero); wrapped `/admin/dashboard` data sections in 8 `<Suspense>` streaming boundaries with skeleton fallbacks.
5. **Dev CSP, Origin Fallbacks, `/login` Suspense & Remaining P2/P3 A11y/SEO:**
   - Gated `<Analytics />` behind `process.env.NODE_ENV === "production"` in `src/app/layout.tsx` and updated `SITE_URL` / origin fallbacks (`layout.tsx`, `src/lib/actions/auth.ts`, `src/app/api/cars/available/route.ts`, `.env.example`) to `https://www.instacarbookings.com`.
   - Moved `connection()` + `searchParams` on `/login` (`src/app/(auth)/login/page.tsx`) into `<Suspense>` inside `<main id="main-content">`.
   - Added unique `aria-label`s to `Sidebar`, `Topbar`, `PillTabs`, and `SiteNavbar` `<nav>` landmarks; fixed heading skips (`contact-section.tsx`, `user/mybookings`, `action-check-card.tsx`, `financial-chart.tsx`, `admin/financials`, `admin/users`, `empty-state.tsx`); removed ordinal suffixes in `src/components/ui/calendar.tsx`; stripped duplicate `| InstaCar` title suffixes across child pages.

### Round 3 Final Verification Results (`http://localhost:3000`)

| Check | Result |
| :--- | :--- |
| **`npx tsc --noEmit`** | **Exit code `0`** (0 TypeScript errors) |
| **`npm run build` (Next.js 16.4.6 Turbopack)** | **Exit code `0`** — Compiled in `32.5s`, TypeScript `51s`, `63/63` static/partial-prerender pages generated cleanly |
| **`/` (Mobile Lighthouse + Live Check)** | **A11y `100` / Best Practices `100` / SEO `100` / Agentic Browsing `100`** (`50` passed, `0` failed); **0** console/CSP errors; **0** `/auth/v1/user` `403` requests; all car images served via `/_next/image` (`ImageDelivery` wasted bytes `313.4 kB → 18.4 kB`, `ThirdParties` & `Cache` insights cleared); `#book-now-search` submit updates URL with **0** hydration errors *(note: programmatic DOM `.value` test did not trigger React `onChange`, so list showed `Showing 25 units`)* |
| **`/availability` (Mobile Lighthouse + 5-Cycle Heap Diff)** | **A11y `100` / Best Practices `100` / SEO `100` / Agentic Browsing `100`** (`48` passed, `0` failed); 5 modal/filter cycles heap diff reduced from `+4,034 kB` (`+89,808` objects) → **`+2,653 kB` (`+33,508` objects)** *(13 `Detached <img>` from 1 single React `alternate` fiber pass across `All Cars → Sedan → All Cars`, bounded and non-accumulating)* |
| **`/login` (Mobile Lighthouse + Console)** | **A11y `100` / Best Practices `100` / SEO `100` / Agentic Browsing `100`** (`48` passed, `0` failed); **0** Next.js `connection()` dev errors; title `Sign In | InstaCar` |
| **`/admin/dashboard` (Mobile Lighthouse + Console)** | **A11y `100` / Best Practices `100` / SEO `100` / Agentic Browsing `100`** (`48` passed, `0` failed); **0** console errors |

---

## 8. Production-Build Hydration Fix (`next start` Verification)

- **Issue Caught (`Minified React error #418` in `next start`):** Testing the production build (`npx next start -p 3001`) caught `#418` (`args[]=HTML`) on `/` and `/availability`. Under `cacheComponents: true` + `partialPrefetching: true`, `<Suspense fallback={null}><MobileBottomBar /></Suspense>` streamed empty on SSR while `MobileBottomBar` (`src/components/mobile/mobile-bottom-bar.tsx`) initialized `isAuthenticated` to `null` (`(!isPortalRoute && isAuthenticated === false)` → `false`), rendering `<nav>` during initial hydration.
- **Fix (`src/components/mobile/mobile-bottom-bar.tsx`):** Added `useSyncExternalStore` (`isHydrated` = `false` on SSR/initial hydration, `true` post-hydration) and tightened the public-route guard to `isAuthenticated !== true`.
- **Re-Verification (`npm run build` exit `0`, 63/63 routes, `npx next start -p 3001`):** **0** React `#418`, `#419`, or `#441` errors across Desktop (`1440x900`) and Mobile (`375x812`) on `/`, `/availability`, and `#book-now-search` submission. (Note: `#441` on `https://instacarbookings.com/` will clear once these uncommitted local changes are committed and deployed to Vercel.)

---

## 9. Round 4 Feature & UX Updates (Booking Fees, Upload Clarity, Notification Verification Modal & Unverified Users Filter)

1. **Manual Additional Booking Fees (`supabase/migrations/20260101002900_booking_additional_fees.sql`, `src/components/shared/booking-fees-form.tsx`, `src/lib/actions/bookings.ts`, `src/app/(dash)/shared/booking_details/page.tsx`, `src/components/customer/customer-bookings-table.tsx`, `src/app/(dash)/user/mybookings/page.tsx`):**
   - Added migration for 6 booking fee columns on `public.bookings`: `carwash_fee`, `delivery_fee`, `pickup_fee`, `fuel_charge`, `driver_fee`, and `damage_fee` (`numeric(10,2) not null default 0`).
   - Added `<BookingFeesForm />` inside the Payment Breakdown card on `/shared/booking_details` (editable by `admin` and `staff`) with blank numeric input boxes (`placeholder="0.00"`), calling `updateBookingFeesAction` to validate, recalculate `total_price` without double-adding on edits (`existingTotal - existingAdditionalFees + newAdditionalFees`), and revalidate admin/staff/customer booking views.
   - Updated `/user/mybookings` (`CustomerBookingsTable` and active trip card) so customers automatically see itemized non-zero additional fees alongside the updated total and remaining balance.
2. **Document Upload Badge & Submit Button Clarity (`src/components/common/file-upload-dropzone.tsx`, `src/components/profile/document-management-dashboard.tsx`):**
   - Replaced the misleading green `"✓ Uploaded"` badge on locally staged files with an icon-only checkmark pill (`<Check />`, `aria-label="File selected"`, `title="File selected — click Submit below to upload"`).
   - Renamed the yellow `"Upload Document"` button to `"Submit"` (`loadingText="Submitting..."`) and removed `encType="multipart/form-data"` from the Server Action `<form>`.
3. **In-Place Notification Verification Modal (`src/app/api/admin/users/[id]/documents/route.ts`, `src/lib/actions/users.ts`, `src/components/admin/view-customer-documents-dialog.tsx`, `src/components/layout/notification-bell.tsx`, `src/components/layout/dashboard-frame.tsx`, `src/components/layout/dashboard-shell.tsx`):**
   - Added guarded `GET /api/admin/users/[id]/documents` (`admin`/`staff` only) and `verifyCustomerDocumentsAction` (shared `applyCustomerVerification` helper) to approve or reject accounts in-place without leaving the current screen.
   - Clicking a pending `account_verification` notification in `NotificationBell` opens `NotificationVerificationModal` displaying customer details, zoomable previews of `Valid ID 1`, `Valid ID 2`, and `Proof of Billing`, remarks input, **Approve / Verify Account** and **Reject** actions, plus a secondary `"Open in Users Page"` / `"Open in Customers Page"` link.
4. **Unverified Documents Filter on `/admin/users` (`src/app/(dash)/admin/users/page.tsx`):**
   - Added `All Customers` vs `Unverified Documents` (`?verification=unverified`) filter pills with live unverified counts when `role === "user"`, preserving search and pagination.
5. **Verification:** `npx tsc --noEmit` exited with code `0`; targeted ESLint on touched files passed (0 new issues).

---

## 10. Round 5 — Unified Light/Dark Email Design System & Operator Car Lifecycle Notifications

1. **Unified Light- & Dark-Mode-Safe Email Design System (`src/lib/emails/templates.ts`, `src/lib/emails/booking.ts`, `src/lib/actions/reviews.ts`, `src/lib/queue.ts`):**
   - Aligned canonical `SITE_URL` (`https://instacarbookings.com`, guarding against stale `instacar.vercel.app` and `www.instacarbookings.com` values) across `templates.ts`, `booking.ts`, and `resolveAppUrl()` in `src/lib/queue.ts`.
   - Built shared responsive table layout `buildInstaCarEmailLayout` (`max-width: 600px`) with `<meta name="color-scheme" content="light dark">`, `<meta name="supported-color-schemes" content="light dark">`, `@media (prefers-color-scheme: dark)`, and Outlook `[data-ogsc]` / `[data-ogsb]` overrides:
     - **Light:** `#F1F5F9` outer, `#FFFFFF` card (`1px solid #E2E8F0`), `#0F172A` headings, `#334155` body, `#64748B` muted labels.
     - **Dark:** `#0B0F19` outer, `#111827` card (`1px solid #1F2937`), `#F8FAFC` headings, `#E2E8F0` body, `#94A3B8` muted labels.
     - **Accents & Pills:** InstaCar gold (`#FACC15` background / `#0F172A` bold text) primary CTAs and high-contrast status pills (`booked`, `confirmed`, `ongoing`, `completed`, `cancelled`, `rescheduled`).
   - Refactored all 17 builders in `templates.ts`, all 4 builders in `booking.ts`, and inline review alert HTML in `src/lib/actions/reviews.ts` (`buildReviewSubmittedAdminEmail`) onto `buildInstaCarEmailLayout`.
   - Added `buildOperatorBookingLifecycleEmail` and `"operator_booking_lifecycle"` queue job handling in `src/lib/queue.ts`.

2. **Operator Car Lifecycle Notifications (`src/lib/emails/operator-notifications.ts`, `src/lib/actions/bookings.ts`):**
   - Created non-blocking `notifyCarOperatorOfBookingEvent(...)` resolving `cars` (`brand`, `model`, `plate_number`, `branch_id`, `user_id`), `branches` (`name`), and operator email from `public.users` (`role === "operator"`) with `auth.admin.getUserById` fallback; logs and skips gracefully in `try/catch` for unowned or non-operator vehicles.
   - Wired all lifecycle transitions in `src/lib/actions/bookings.ts`:
     - `booked`: `createBookingAction` & `addManualBookingAction`.
     - `confirmed`, `ongoing` (`Released`), `completed` (`Completed` with Asia/Manila `actualReturnTimestamp`), `cancelled`: `updateBookingStatusAction` & `updateBookingAction`, guarded by `previousStatus !== nextStatus`.
     - `rescheduled`: `updateReservationAction` & `updateBookingAction` when pickup/return schedule changes without a status transition.

3. **Verification:**
   - **`npx tsc --noEmit`:** Exited with code `0`.
   - **Visual Light & Dark Mode Check (`chrome-devtools` MCP):** Verified all 12 Light/Dark template previews on Desktop (`1440x900`) and Mobile (`375x812`): `0` horizontal overflow; Light (`#F1F5F9` / `#FFFFFF` / `#0F172A`) and Dark (`#0B0F19` / `#111827` / `#F8FAFC` / `#E2E8F0` / `#94A3B8` + `#FACC15`/`#0F172A` header & CTAs) computed colors verified.
   - **E2E Operator Lifecycle Proof (`http://localhost:3000`):** Tested `Pending` → `Confirmed` → `Released` → `Completed` on Car `#13` temporarily assigned to `operator@gmail.com` (`#317`), confirmed `POST /api/queues/send-email` dispatched all 4 stages with expected subjects and `Actual Return` payload, confirmed graceful skips for unowned/non-operator cars, and cleaned up synthetic booking `#317` and car `#13` ownership/status.
