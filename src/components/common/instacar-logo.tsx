import { useId } from "react";

import { cn } from "@/lib/utils";

export interface InstaCarLogoProps {
  /** `"full"` renders the complete wordmark + pin + optional tagline; `"icon"` renders only the map-pin emblem. */
  variant?: "full" | "icon";
  /** Shows `Car Rental Services` flush below `instaCar` when `variant === "full"`. */
  showTagline?: boolean;
  /** Color mode: `"auto"` adapts to light/dark theme, `"light"` forces `#050505`, `"dark"` forces `#FFFFFF`. */
  tone?: "auto" | "light" | "dark";
  /** Marks the SVG decorative (`aria-hidden="true"`) when wrapped inside a labeled link/heading. Defaults to `true`. */
  decorative?: boolean;
  /** Accessible title; when set, overrides `decorative` to expose `role="img"` and `aria-label`. */
  title?: string;
  className?: string;
}

const FULL_PIN_CX = 25.5;
const FULL_PIN_CY = 23;
const FULL_PIN_PATH =
  "M 25.5 55 C 18.5 45 6.5 34 6.5 23 A 19 19 0 1 1 44.5 23 C 44.5 34 32.5 45 25.5 55 Z";

const ICON_PIN_CX = 28;
const ICON_PIN_CY = 21;
const ICON_PIN_PATH =
  "M 28 54 C 21 44 9 32 9 21 A 19 19 0 1 1 47 21 C 47 32 35 44 28 54 Z";

const WORDMARK_PATHS = [
  // i stem (x: 18..33, centered at 25.5 under pin tip)
  "M 20 61 H 31 Q 33 61 33 63 V 112 Q 33 114 31 114 H 20 Q 18 114 18 112 V 63 Q 18 61 20 61 Z",
  // n left stem + stencil arch
  "M 50 61 H 63 V 114 H 50 Q 48 114 48 112 V 63 Q 48 61 50 61 Z",
  "M 65.5 61 H 83 C 94 61 101 68 101 79 V 112 Q 101 114 99 114 H 88 Q 86 114 86 112 V 81 C 86 76.5 83 74.5 77.5 74.5 H 65.5 Z",
  // s
  "M 166 61 H 133 C 121 61 115 67 115 77.5 C 115 88 121 94 133 94 H 149 C 152.5 94 154 95.5 154 97.75 C 154 100 152.5 101.5 149 101.5 H 117 V 114 H 150 C 162 114 168 108 168 97.5 C 168 87 162 81 150 81 H 134 C 130.5 81 129 79.5 129 77.25 C 129 75 130.5 73.5 134 73.5 H 166 Z",
  // t
  "M 191 45 H 202 Q 204 45 204 47 V 61 H 218 Q 220 61 220 63 V 72 Q 220 74 218 74 H 204 V 95 C 204 99.5 206.5 101 212 101 H 218 Q 220 101 220 103 V 112 Q 220 114 218 114 H 206 C 194.5 114 189 107.5 189 96 V 74 H 183 Q 181 74 181 72 V 63 Q 181 61 183 61 H 189 V 47 Q 189 45 191 45 Z",
  // a (first) bowl + stencil right stem
  "M 268.5 61 H 250 C 238 61 232 68 232 80 V 95 C 232 107 238 114 250 114 H 268.5 V 100.5 H 253 C 248.5 100.5 247 98 247 93.5 V 81.5 C 247 77 248.5 74.5 253 74.5 H 268.5 Z",
  "M 271 61 H 284 Q 286 61 286 63 V 112 Q 286 114 284 114 H 271 Z",
  // C
  "M 355 37 H 324 C 308 37 301 44 301 60 V 91 C 301 107 308 114 324 114 H 355 Q 357 114 357 112 V 102 Q 357 100 355 100 H 326 C 319.5 100 316.5 97 316.5 90 V 61 C 316.5 54 319.5 51 326 51 H 355 Q 357 51 357 49 V 39 Q 357 37 355 37 Z",
  // a (second) bowl + stencil right stem
  "M 407.5 61 H 389 C 377 61 371 68 371 80 V 95 C 371 107 377 114 389 114 H 407.5 V 100.5 H 392 C 387.5 100.5 386 98 386 93.5 V 81.5 C 386 77 387.5 74.5 392 74.5 H 407.5 Z",
  "M 410 61 H 423 Q 425 61 425 63 V 112 Q 425 114 423 114 H 410 Z",
  // r left stem + stencil shoulder hook (right edge at 476)
  "M 441 61 H 454 V 114 H 441 Q 439 114 439 112 V 63 Q 439 61 441 61 Z",
  "M 456.5 61 H 464.5 C 472 61 476 65.5 476 74 V 80 Q 476 82 474 82 H 463 Q 461 82 461 80 V 76.5 C 461 75 460 74.5 458 74.5 H 456.5 Z",
] as const;

const TAGLINE_LEFT_X = 18;
const TAGLINE_RIGHT_X = 476;
const TAGLINE_WIDTH = TAGLINE_RIGHT_X - TAGLINE_LEFT_X;

const TONE_CLASS: Record<NonNullable<InstaCarLogoProps["tone"]>, string> = {
  auto: "text-[#050505] dark:text-white",
  light: "text-[#050505]",
  dark: "text-white",
};

/**
 * Pure vector InstaCar brand lockup and compact map-pin emblem.
 */
export function InstaCarLogo({
  variant = "full",
  showTagline = true,
  tone = "auto",
  decorative = true,
  title,
  className,
}: InstaCarLogoProps) {
  const maskId = useId();

  const isIcon = variant === "icon";
  const vbWidth = isIcon ? 56 : 482;
  const vbHeight = isIcon ? 56 : showTagline ? 152 : 118;
  const pinCx = isIcon ? ICON_PIN_CX : FULL_PIN_CX;
  const pinCy = isIcon ? ICON_PIN_CY : FULL_PIN_CY;
  const pinPath = isIcon ? ICON_PIN_PATH : FULL_PIN_PATH;

  const isDecorative = decorative && !title;
  const accessibleLabel = title ?? "InstaCar Car Rental Services";

  // In light mode the pin dot is solid #050505; in dark mode the mask cuts a true transparent hole.
  const maskCircleClass =
    tone === "dark"
      ? "fill-black"
      : tone === "light"
        ? "fill-white"
        : "fill-white dark:fill-black";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      fill="none"
      aria-hidden={isDecorative ? "true" : undefined}
      role={isDecorative ? undefined : "img"}
      aria-label={isDecorative ? undefined : accessibleLabel}
      focusable="false"
      className={cn("select-none shrink-0", TONE_CLASS[tone], className)}
    >
      {title ? <title>{title}</title> : null}

      <defs>
        <mask
          id={maskId}
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width={vbWidth}
          height={vbHeight}
        >
          <rect x="0" y="0" width={vbWidth} height={vbHeight} fill="white" />
          <circle cx={pinCx} cy={pinCy} r={8} className={maskCircleClass} />
        </mask>
      </defs>

      <path d={pinPath} fill="#DCE324" mask={`url(#${maskId})`} />

      {tone !== "dark" ? (
        <circle
          cx={pinCx}
          cy={pinCy}
          r={8}
          className={
            tone === "light"
              ? "fill-[#050505]"
              : "fill-[#050505] dark:fill-transparent"
          }
        />
      ) : null}

      {!isIcon ? (
        <>
          <g fill="currentColor">
            {WORDMARK_PATHS.map((d, index) => (
              <path key={index} d={d} />
            ))}
          </g>

          {showTagline ? (
            <text
              x={TAGLINE_LEFT_X}
              y={146}
              textLength={TAGLINE_WIDTH}
              lengthAdjust="spacing"
              fontSize={25}
              fontWeight={700}
              fontFamily="var(--font-poppins), Poppins, system-ui, -apple-system, sans-serif"
              fill="currentColor"
            >
              Car Rental Services
            </text>
          ) : null}
        </>
      ) : null}
    </svg>
  );
}
