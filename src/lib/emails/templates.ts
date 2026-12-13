/**
 * Unified Light- & Dark-Mode-Safe HTML Email Design System for InstaCar.
 *
 * All transactional emails share a single responsive table-based shell
 * (`buildInstaCarEmailLayout`, max-width 600px) with explicit light-mode
 * surfaces, `@media (prefers-color-scheme: dark)` overrides, and Outlook
 * `[data-ogsc]` / `[data-ogsb]` dark-mode selectors.
 */

const DEFAULT_SITE_URL = "https://instacarbookings.com";

function normalizeSiteUrl(raw?: string): string {
  const trimmed = raw?.trim().replace(/\/+$/, "");
  if (
    !trimmed ||
    trimmed === "https://instacar.vercel.app" ||
    trimmed === "http://instacar.vercel.app" ||
    trimmed === "https://www.instacarbookings.com"
  ) {
    return DEFAULT_SITE_URL;
  }
  return trimmed;
}

export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/** Builds an absolute application URL anchored to `SITE_URL`. */
export function siteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

const SUPPORT_NUMBERS = "0991 590 7335 / 0917 554 0394";

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPhp(amount: number): string {
  return Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/* -------------------------------------------------------------------------- */
/* Shared Design System Primitives                                            */
/* -------------------------------------------------------------------------- */

export type EmailStatusTone =
  | "booked"
  | "confirmed"
  | "ongoing"
  | "completed"
  | "cancelled"
  | "rescheduled"
  | "pending"
  | "warning"
  | "info";

export type EmailCalloutTone = "gold" | "success" | "danger" | "info";

const STATUS_PILL_STYLES: Record<
  EmailStatusTone,
  { className: string; bg: string; color: string; border: string }
> = {
  booked: {
    className: "ic-pill-booked",
    bg: "#FEF3C7",
    color: "#92400E",
    border: "#F59E0B",
  },
  pending: {
    className: "ic-pill-booked",
    bg: "#FEF3C7",
    color: "#92400E",
    border: "#F59E0B",
  },
  warning: {
    className: "ic-pill-booked",
    bg: "#FEF3C7",
    color: "#92400E",
    border: "#F59E0B",
  },
  confirmed: {
    className: "ic-pill-confirmed",
    bg: "#DCFCE7",
    color: "#166534",
    border: "#4ADE80",
  },
  ongoing: {
    className: "ic-pill-ongoing",
    bg: "#DBEAFE",
    color: "#1E40AF",
    border: "#60A5FA",
  },
  info: {
    className: "ic-pill-ongoing",
    bg: "#DBEAFE",
    color: "#1E40AF",
    border: "#60A5FA",
  },
  completed: {
    className: "ic-pill-completed",
    bg: "#FACC15",
    color: "#0F172A",
    border: "#EAB308",
  },
  cancelled: {
    className: "ic-pill-cancelled",
    bg: "#FEE2E2",
    color: "#991B1B",
    border: "#F87171",
  },
  rescheduled: {
    className: "ic-pill-rescheduled",
    bg: "#F3E8FF",
    color: "#6B21A8",
    border: "#C084FC",
  },
};

const CALLOUT_STYLES: Record<
  EmailCalloutTone,
  { className: string; bg: string; border: string; accent: string; titleColor: string }
> = {
  gold: {
    className: "ic-callout-gold",
    bg: "#FFFBEB",
    border: "#FDE68A",
    accent: "#FACC15",
    titleColor: "#92400E",
  },
  success: {
    className: "ic-callout-success",
    bg: "#F0FDF4",
    border: "#BBF7D0",
    accent: "#16A34A",
    titleColor: "#166534",
  },
  danger: {
    className: "ic-callout-danger",
    bg: "#FEF2F2",
    border: "#FECACA",
    accent: "#DC2626",
    titleColor: "#991B1B",
  },
  info: {
    className: "ic-callout-info",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    accent: "#2563EB",
    titleColor: "#1E40AF",
  },
};

const BRAND_PIN_PATH =
  "M 25.5 55 C 18.5 45 6.5 34 6.5 23 A 19 19 0 1 1 44.5 23 C 44.5 34 32.5 45 25.5 55 Z";

const BRAND_WORDMARK_PATHS = [
  "M 20 61 H 31 Q 33 61 33 63 V 112 Q 33 114 31 114 H 20 Q 18 114 18 112 V 63 Q 18 61 20 61 Z",
  "M 50 61 H 63 V 114 H 50 Q 48 114 48 112 V 63 Q 48 61 50 61 Z",
  "M 65.5 61 H 83 C 94 61 101 68 101 79 V 112 Q 101 114 99 114 H 88 Q 86 114 86 112 V 81 C 86 76.5 83 74.5 77.5 74.5 H 65.5 Z",
  "M 166 61 H 133 C 121 61 115 67 115 77.5 C 115 88 121 94 133 94 H 149 C 152.5 94 154 95.5 154 97.75 C 154 100 152.5 101.5 149 101.5 H 117 V 114 H 150 C 162 114 168 108 168 97.5 C 168 87 162 81 150 81 H 134 C 130.5 81 129 79.5 129 77.25 C 129 75 130.5 73.5 134 73.5 H 166 Z",
  "M 191 45 H 202 Q 204 45 204 47 V 61 H 218 Q 220 61 220 63 V 72 Q 220 74 218 74 H 204 V 95 C 204 99.5 206.5 101 212 101 H 218 Q 220 101 220 103 V 112 Q 220 114 218 114 H 206 C 194.5 114 189 107.5 189 96 V 74 H 183 Q 181 74 181 72 V 63 Q 181 61 183 61 H 189 V 47 Q 189 45 191 45 Z",
  "M 268.5 61 H 250 C 238 61 232 68 232 80 V 95 C 232 107 238 114 250 114 H 268.5 V 100.5 H 253 C 248.5 100.5 247 98 247 93.5 V 81.5 C 247 77 248.5 74.5 253 74.5 H 268.5 Z",
  "M 271 61 H 284 Q 286 61 286 63 V 112 Q 286 114 284 114 H 271 Z",
  "M 355 37 H 324 C 308 37 301 44 301 60 V 91 C 301 107 308 114 324 114 H 355 Q 357 114 357 112 V 102 Q 357 100 355 100 H 326 C 319.5 100 316.5 97 316.5 90 V 61 C 316.5 54 319.5 51 326 51 H 355 Q 357 51 357 49 V 39 Q 357 37 355 37 Z",
  "M 407.5 61 H 389 C 377 61 371 68 371 80 V 95 C 371 107 377 114 389 114 H 407.5 V 100.5 H 392 C 387.5 100.5 386 98 386 93.5 V 81.5 C 386 77 387.5 74.5 392 74.5 H 407.5 Z",
  "M 410 61 H 423 Q 425 61 425 63 V 112 Q 425 114 423 114 H 410 Z",
  "M 441 61 H 454 V 114 H 441 Q 439 114 439 112 V 63 Q 439 61 441 61 Z",
  "M 456.5 61 H 464.5 C 472 61 476 65.5 476 74 V 80 Q 476 82 474 82 H 463 Q 461 82 461 80 V 76.5 C 461 75 460 74.5 458 74.5 H 456.5 Z",
];

const EMAIL_BRAND_LOGO_SVG = `<svg width="176" height="56" viewBox="0 0 482 152" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="InstaCar Car Rental Services" style="display: block; width: 176px; height: 56px; max-width: 100%; margin: 0 auto; border: 0;">
  <path d="${BRAND_PIN_PATH}" fill="#DCE324" />
  <circle class="ic-email-pin-dot" cx="25.5" cy="23" r="8" fill="#050505" />
  <g class="ic-email-logo-fg" fill="#050505">
    ${BRAND_WORDMARK_PATHS.map((d) => `<path d="${d}" />`).join("\n    ")}
  </g>
  <text class="ic-email-logo-fg" x="18" y="146" textLength="458" lengthAdjust="spacing" font-size="25" font-weight="700" font-family="Poppins, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" fill="#050505">Car Rental Services</text>
</svg>`;

export interface InstaCarEmailLayoutOptions {
  heading: string;
  subheading?: string;
  content: string;
  preheader?: string;
}

/**
 * Shared responsive table-based email layout (`max-width: 600px`) with
 * light-mode defaults and explicit `@media (prefers-color-scheme: dark)` +
 * Outlook `[data-ogsc]` / `[data-ogsb]` dark-mode overrides.
 */
export function buildInstaCarEmailLayout({
  heading,
  subheading,
  content,
  preheader,
}: InstaCarEmailLayoutOptions): string {
  const year = new Date().getFullYear();
  const safeHeading = escapeEmailHtml(heading);
  const safeSubheading = subheading ? escapeEmailHtml(subheading) : undefined;
  const safePreheader = preheader ? escapeEmailHtml(preheader) : safeSubheading || safeHeading;

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${safeHeading}</title>
  <style>
    :root {
      color-scheme: light dark;
      supported-color-schemes: light dark;
    }
    body, table, td, p, a, li {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
    }
    table, td {
      mso-table-lspace: 0pt;
      mso-table-rspace: 0pt;
    }
    .ic-email-logo-fg {
      fill: #050505;
    }
    .ic-email-pin-dot {
      fill: #050505;
    }
    @media only screen and (max-width: 620px) {
      .ic-outer-cell {
        padding: 16px 10px !important;
      }
      .ic-header-cell {
        padding: 24px 20px !important;
      }
      .ic-body-cell {
        padding: 24px 20px !important;
      }
      .ic-footer-cell {
        padding: 20px !important;
      }
      .ic-kv-cell {
        padding: 16px !important;
      }
    }
    @media (prefers-color-scheme: dark) {
      body, .ic-outer, .ic-outer-cell {
        background-color: #0B0F19 !important;
      }
      .ic-card {
        background-color: #111827 !important;
        border-color: #1F2937 !important;
      }
      .ic-header-cell {
        background-color: #0B0F19 !important;
        border-bottom-color: #DCE324 !important;
      }
      .ic-email-logo-fg {
        fill: #FFFFFF !important;
      }
      .ic-email-pin-dot {
        fill: #0B0F19 !important;
      }
      .ic-header-title {
        color: #F8FAFC !important;
      }
      .ic-header-sub {
        color: #94A3B8 !important;
      }
      .ic-heading, .ic-value {
        color: #F8FAFC !important;
      }
      .ic-body, .ic-text, .ic-list li {
        color: #E2E8F0 !important;
      }
      .ic-muted, .ic-label {
        color: #94A3B8 !important;
      }
      .ic-subcard, .ic-otp-box {
        background-color: #0F172A !important;
        border-color: #1F2937 !important;
      }
      .ic-otp-box {
        border-color: #FACC15 !important;
      }
      .ic-divider, .ic-kv-row {
        border-color: #1F2937 !important;
      }
      .ic-footer-cell {
        background-color: #0F172A !important;
        border-top-color: #1F2937 !important;
        color: #94A3B8 !important;
      }
      .ic-accent-gold, .ic-link {
        color: #FACC15 !important;
      }
      .ic-accent-success {
        color: #4ADE80 !important;
      }
      .ic-accent-danger {
        color: #FCA5A5 !important;
      }
      .ic-accent-info {
        color: #93C5FD !important;
      }
      .ic-btn-primary {
        background-color: #FACC15 !important;
        color: #0F172A !important;
      }
      .ic-btn-outline {
        background-color: #111827 !important;
        border-color: #FACC15 !important;
        color: #FACC15 !important;
      }
      .ic-callout-gold {
        background-color: #1E1B0D !important;
        border-color: #374151 !important;
        border-left-color: #FACC15 !important;
      }
      .ic-callout-gold .ic-callout-title {
        color: #FACC15 !important;
      }
      .ic-callout-success {
        background-color: #092014 !important;
        border-color: #14532D !important;
        border-left-color: #22C55E !important;
      }
      .ic-callout-success .ic-callout-title {
        color: #4ADE80 !important;
      }
      .ic-callout-danger {
        background-color: #230B0F !important;
        border-color: #7F1D1D !important;
        border-left-color: #EF4444 !important;
      }
      .ic-callout-danger .ic-callout-title {
        color: #FCA5A5 !important;
      }
      .ic-callout-info {
        background-color: #0B192E !important;
        border-color: #1E3A8A !important;
        border-left-color: #60A5FA !important;
      }
      .ic-callout-info .ic-callout-title {
        color: #93C5FD !important;
      }
      .ic-pill-booked {
        background-color: #451A03 !important;
        color: #FDE68A !important;
        border-color: #D97706 !important;
      }
      .ic-pill-confirmed {
        background-color: #052E16 !important;
        color: #86EFAC !important;
        border-color: #16A34A !important;
      }
      .ic-pill-ongoing {
        background-color: #172554 !important;
        color: #93C5FD !important;
        border-color: #2563EB !important;
      }
      .ic-pill-completed {
        background-color: #FACC15 !important;
        color: #0F172A !important;
        border-color: #EAB308 !important;
      }
      .ic-pill-cancelled {
        background-color: #450A0A !important;
        color: #FCA5A5 !important;
        border-color: #DC2626 !important;
      }
      .ic-pill-rescheduled {
        background-color: #2E1065 !important;
        color: #DDD6FE !important;
        border-color: #7C3AED !important;
      }
    }
    /* Outlook Web / Mobile Dark Mode ([data-ogsc] text, [data-ogsb] background) */
    [data-ogsb] .ic-outer, [data-ogsb] .ic-outer-cell { background-color: #0B0F19 !important; }
    [data-ogsb] .ic-card { background-color: #111827 !important; border-color: #1F2937 !important; }
    [data-ogsb] .ic-header-cell { background-color: #0B0F19 !important; border-bottom-color: #DCE324 !important; }
    [data-ogsc] .ic-email-logo-fg, [data-ogsb] .ic-email-logo-fg { fill: #FFFFFF !important; }
    [data-ogsc] .ic-email-pin-dot, [data-ogsb] .ic-email-pin-dot { fill: #0B0F19 !important; }
    [data-ogsc] .ic-header-title { color: #F8FAFC !important; }
    [data-ogsc] .ic-header-sub { color: #94A3B8 !important; }
    [data-ogsc] .ic-heading, [data-ogsc] .ic-value { color: #F8FAFC !important; }
    [data-ogsc] .ic-body, [data-ogsc] .ic-text, [data-ogsc] .ic-list li { color: #E2E8F0 !important; }
    [data-ogsc] .ic-muted, [data-ogsc] .ic-label, [data-ogsc] .ic-footer-cell { color: #94A3B8 !important; }
    [data-ogsb] .ic-subcard, [data-ogsb] .ic-otp-box, [data-ogsb] .ic-footer-cell { background-color: #0F172A !important; border-color: #1F2937 !important; }
    [data-ogsb] .ic-otp-box { border-color: #FACC15 !important; }
    [data-ogsc] .ic-accent-gold, [data-ogsc] .ic-link { color: #FACC15 !important; }
    [data-ogsc] .ic-accent-success { color: #4ADE80 !important; }
    [data-ogsc] .ic-accent-danger { color: #FCA5A5 !important; }
    [data-ogsc] .ic-accent-info { color: #93C5FD !important; }
    [data-ogsb] .ic-btn-primary { background-color: #FACC15 !important; }
    [data-ogsc] .ic-btn-primary { color: #0F172A !important; }
    [data-ogsb] .ic-btn-outline { background-color: #111827 !important; border-color: #FACC15 !important; }
    [data-ogsc] .ic-btn-outline { color: #FACC15 !important; }
    [data-ogsb] .ic-callout-gold { background-color: #1E1B0D !important; border-color: #374151 !important; border-left-color: #FACC15 !important; }
    [data-ogsc] .ic-callout-gold .ic-callout-title { color: #FACC15 !important; }
    [data-ogsb] .ic-callout-success { background-color: #092014 !important; border-color: #14532D !important; border-left-color: #22C55E !important; }
    [data-ogsc] .ic-callout-success .ic-callout-title { color: #4ADE80 !important; }
    [data-ogsb] .ic-callout-danger { background-color: #230B0F !important; border-color: #7F1D1D !important; border-left-color: #EF4444 !important; }
    [data-ogsc] .ic-callout-danger .ic-callout-title { color: #FCA5A5 !important; }
    [data-ogsb] .ic-callout-info { background-color: #0B192E !important; border-color: #1E3A8A !important; border-left-color: #60A5FA !important; }
    [data-ogsc] .ic-callout-info .ic-callout-title { color: #93C5FD !important; }
    [data-ogsb] .ic-pill-booked { background-color: #451A03 !important; border-color: #D97706 !important; }
    [data-ogsc] .ic-pill-booked { color: #FDE68A !important; }
    [data-ogsb] .ic-pill-confirmed { background-color: #052E16 !important; border-color: #16A34A !important; }
    [data-ogsc] .ic-pill-confirmed { color: #86EFAC !important; }
    [data-ogsb] .ic-pill-ongoing { background-color: #172554 !important; border-color: #2563EB !important; }
    [data-ogsc] .ic-pill-ongoing { color: #93C5FD !important; }
    [data-ogsb] .ic-pill-completed { background-color: #FACC15 !important; border-color: #EAB308 !important; }
    [data-ogsc] .ic-pill-completed { color: #0F172A !important; }
    [data-ogsb] .ic-pill-cancelled { background-color: #450A0A !important; border-color: #DC2626 !important; }
    [data-ogsc] .ic-pill-cancelled { color: #FCA5A5 !important; }
    [data-ogsb] .ic-pill-rescheduled { background-color: #2E1065 !important; border-color: #7C3AED !important; }
    [data-ogsc] .ic-pill-rescheduled { color: #DDD6FE !important; }
  </style>
</head>
<body class="ic-outer" style="margin: 0; padding: 0; background-color: #F1F5F9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #334155; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: #F1F5F9;">
    ${safePreheader}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ic-outer" style="width: 100%; background-color: #F1F5F9; border-collapse: collapse;">
    <tr>
      <td align="center" class="ic-outer-cell" style="padding: 32px 16px; background-color: #F1F5F9;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="ic-card" style="width: 100%; max-width: 600px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; border-collapse: separate; overflow: hidden;">
          <!-- Brand Header -->
          <tr>
            <td align="center" class="ic-header-cell" style="background-color: #FFFFFF; border-bottom: 3px solid #DCE324; padding: 28px 28px 24px 28px; text-align: center;">
              <a href="${escapeEmailHtml(SITE_URL)}" target="_blank" aria-label="InstaCar Car Rental Services" style="display: inline-block; margin: 0 auto 14px auto; text-decoration: none; border: 0;">
                <!--[if !mso]><!-->
                ${EMAIL_BRAND_LOGO_SVG}
                <!--<![endif]-->
                <!--[if mso]>
                <span style="display: inline-block; font-size: 16px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; color: #050505;">INSTACAR &middot; CAR RENTAL SERVICES</span>
                <![endif]-->
              </a>
              <h1 class="ic-header-title" style="margin: 0; font-size: 22px; font-weight: 800; color: #050505; letter-spacing: -0.2px; line-height: 1.25;">
                ${safeHeading}
              </h1>
              ${
                safeSubheading
                  ? `<p class="ic-header-sub" style="margin: 8px 0 0 0; font-size: 13px; font-weight: 600; color: #475569; line-height: 1.4;">${safeSubheading}</p>`
                  : ""
              }
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td class="ic-body-cell ic-body" style="padding: 28px 28px 24px 28px; font-size: 15px; line-height: 1.65; color: #334155;">
              ${content}
            </td>
          </tr>

          <!-- Unified Footer -->
          <tr>
            <td align="center" class="ic-footer-cell" style="background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 22px 28px; text-align: center; font-size: 12px; line-height: 1.6; color: #64748B;">
              <p class="ic-muted" style="margin: 0 0 6px 0; color: #64748B;">
                Need immediate assistance? Contact InstaCar at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>
              </p>
              <p class="ic-muted" style="margin: 0 0 6px 0; color: #64748B;">
                <a href="${escapeEmailHtml(SITE_URL)}" target="_blank" class="ic-link" style="color: #92400E; font-weight: 600; text-decoration: none;">${escapeEmailHtml(SITE_URL)}</a>
              </p>
              <p class="ic-muted" style="margin: 0; font-size: 11px; letter-spacing: 0.4px; text-transform: uppercase; color: #64748B;">
                &copy; ${year} InstaCar Rental Service Philippines. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Backwards-compatible alias for `buildInstaCarEmailLayout`. */
export function emailWrapper(options: InstaCarEmailLayoutOptions): string {
  return buildInstaCarEmailLayout(options);
}

/** Table-based primary or secondary CTA button with high contrast in light & dark mode. */
export function emailButton({
  href,
  label,
  outline = false,
}: {
  href: string;
  label: string;
  outline?: boolean;
}): string {
  const safeHref = escapeEmailHtml(href);
  const safeLabel = escapeEmailHtml(label);
  const btnClass = outline ? "ic-btn-outline" : "ic-btn-primary";
  const btnStyle = outline
    ? "display: inline-block; background-color: #FFFFFF; border: 2px solid #0F172A; color: #0F172A; font-weight: 700; font-size: 13px; padding: 12px 28px; border-radius: 10px; text-decoration: none; letter-spacing: 0.4px;"
    : "display: inline-block; background-color: #FACC15; border: 1px solid #EAB308; color: #0F172A; font-weight: 800; font-size: 13px; padding: 13px 30px; border-radius: 10px; text-decoration: none; letter-spacing: 0.4px;";

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; margin: 24px 0 6px 0; border-collapse: collapse;">
    <tr>
      <td align="center" style="text-align: center;">
        <a href="${safeHref}" target="_blank" class="${btnClass}" style="${btnStyle}">${safeLabel}</a>
      </td>
    </tr>
  </table>`;
}

/** High-contrast, solid-background status pill for light & dark mode. */
export function buildStatusPill(label: string, tone: EmailStatusTone): string {
  const cfg = STATUS_PILL_STYLES[tone];
  return `<span class="${cfg.className}" style="display: inline-block; background-color: ${cfg.bg}; color: ${cfg.color}; border: 1px solid ${cfg.border}; font-size: 12px; font-weight: 800; padding: 5px 14px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.6px; line-height: 1.2;">${escapeEmailHtml(label)}</span>`;
}

export interface EmailKeyValueRow {
  label: string;
  value: string;
  isHtml?: boolean;
  accent?: "default" | "gold" | "success" | "danger" | "info";
}

/** Consistent table-based detail card with key-value rows. */
export function buildKeyValueCard(
  rows: EmailKeyValueRow[],
  options?: {
    headerHtml?: string;
    totalRow?: { label: string; value: string };
    footerHtml?: string;
  },
): string {
  const accentClassMap = {
    default: "ic-value",
    gold: "ic-accent-gold",
    success: "ic-accent-success",
    danger: "ic-accent-danger",
    info: "ic-accent-info",
  } as const;

  const accentColorMap = {
    default: "#0F172A",
    gold: "#92400E",
    success: "#166534",
    danger: "#991B1B",
    info: "#1E40AF",
  } as const;

  const renderedRows = rows
    .map((row, idx) => {
      const accent = row.accent ?? "default";
      const valClass = accentClassMap[accent];
      const valColor = accentColorMap[accent];
      const borderStyle =
        idx < rows.length - 1 || options?.totalRow || options?.footerHtml
          ? "border-bottom: 1px solid #E2E8F0;"
          : "";
      const safeVal = row.isHtml ? row.value : escapeEmailHtml(row.value);
      return `
        <tr>
          <td class="ic-label ic-kv-row" style="padding: 10px 0; font-size: 13px; font-weight: 600; color: #64748B; text-align: left; vertical-align: top; ${borderStyle}">
            ${escapeEmailHtml(row.label)}
          </td>
          <td class="${valClass} ic-kv-row" style="padding: 10px 0 10px 12px; font-size: 14px; font-weight: 700; color: ${valColor}; text-align: right; vertical-align: top; ${borderStyle}">
            ${safeVal}
          </td>
        </tr>`;
    })
    .join("");

  const totalRowHtml = options?.totalRow
    ? `
      <tr>
        <td class="ic-heading" style="padding: 14px 0 2px 0; font-size: 15px; font-weight: 800; color: #0F172A; text-align: left;">
          ${escapeEmailHtml(options.totalRow.label)}
        </td>
        <td class="ic-accent-gold" style="padding: 14px 0 2px 12px; font-size: 20px; font-weight: 900; color: #92400E; text-align: right;">
          ${escapeEmailHtml(options.totalRow.value)}
        </td>
      </tr>`
    : "";

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ic-subcard" style="width: 100%; margin: 20px 0; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; border-collapse: separate;">
    <tr>
      <td class="ic-kv-cell" style="padding: 18px 20px;">
        ${options?.headerHtml ?? ""}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
          ${renderedRows}
          ${totalRowHtml}
        </table>
        ${options?.footerHtml ?? ""}
      </td>
    </tr>
  </table>`;
}

/** Solid-surface callout box with a high-contrast left border. */
export function buildCalloutBox({
  title,
  bodyHtml,
  tone = "gold",
}: {
  title?: string;
  bodyHtml: string;
  tone?: EmailCalloutTone;
}): string {
  const cfg = CALLOUT_STYLES[tone];
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="${cfg.className}" style="width: 100%; margin: 20px 0; background-color: ${cfg.bg}; border: 1px solid ${cfg.border}; border-left: 4px solid ${cfg.accent}; border-radius: 10px; border-collapse: separate;">
    <tr>
      <td style="padding: 16px 18px;">
        ${
          title
            ? `<p class="ic-callout-title" style="margin: 0 0 6px 0; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: ${cfg.titleColor};">${escapeEmailHtml(title)}</p>`
            : ""
        }
        <div class="ic-text" style="font-size: 14px; line-height: 1.6; color: #334155;">
          ${bodyHtml}
        </div>
      </td>
    </tr>
  </table>`;
}

function buildOtpDisplayBox(label: string, otp: string, expiresInMinutes: number): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ic-otp-box" style="width: 100%; margin: 22px 0; background-color: #F8FAFC; border: 2px dashed #EAB308; border-radius: 12px; border-collapse: separate;">
    <tr>
      <td align="center" style="padding: 22px 18px; text-align: center;">
        <span class="ic-muted" style="display: block; font-size: 11px; font-weight: 800; letter-spacing: 1.8px; text-transform: uppercase; color: #64748B;">
          ${escapeEmailHtml(label)}
        </span>
        <div class="ic-heading" style="margin: 10px 0; font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0F172A;">
          ${escapeEmailHtml(otp)}
        </div>
        <span class="ic-muted" style="font-size: 12px; color: #64748B;">
          Valid for <strong class="ic-heading" style="color: #0F172A;">${expiresInMinutes} minutes</strong>
        </span>
      </td>
    </tr>
  </table>`;
}

/* -------------------------------------------------------------------------- */
/* Feature A: Welcome Email                                                   */
/* -------------------------------------------------------------------------- */

export function buildWelcomeEmail({
  name,
  loginUrl = siteUrl("/login"),
}: {
  name: string;
  loginUrl?: string;
}) {
  const rawName = name || "Valued Customer";
  const safeName = escapeEmailHtml(rawName);

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 18px 0;">
      Welcome to <strong>InstaCar</strong>! We are thrilled to have you join our premier vehicle rental network. Whether you are traveling for business, planning a weekend getaway, or exploring the islands, we have the ideal ride ready for you.
    </p>
    ${buildCalloutBox({
      title: "What you can do right now",
      tone: "gold",
      bodyHtml: `
        <ul class="ic-list" style="margin: 4px 0 0 0; padding-left: 18px; color: #334155; font-size: 14px; line-height: 1.75;">
          <li><strong>Browse Diverse Fleet:</strong> Sedans, SUVs, MPVs, and premium vans.</li>
          <li><strong>Flexible Rentals:</strong> Hourly, daily, and long-term self-drive or with driver.</li>
          <li><strong>Fast Bookings:</strong> Instant online checkout and reservation tracking.</li>
          <li><strong>24/7 Road Support:</strong> Cleaned, inspected, and fully insured vehicles.</li>
        </ul>`,
    })}
    <p class="ic-body" style="color: #334155; margin: 16px 0 0 0;">
      Click the button below to sign in to your dashboard, manage your profile, and rent your first vehicle.
    </p>
    ${emailButton({ href: loginUrl, label: "Explore Vehicles & Book" })}
  `;

  return {
    subject: "Welcome to InstaCar — Your Premium Rental Experience Awaits",
    html: buildInstaCarEmailLayout({
      heading: "Welcome to InstaCar!",
      subheading: "Your journey starts here",
      content,
    }),
    text: `Hello ${rawName},\n\nWelcome to InstaCar! We are excited to have you join our rental community.\n\nSign in to book your first car: ${loginUrl}\n\n- The InstaCar Team`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature B: Booking Notifications                                           */
/* -------------------------------------------------------------------------- */

export function buildBookingClientEmail({
  bookingId,
  name,
  carName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  deliveryAddress,
  totalPrice,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  bookingId: number;
  name: string;
  carName: string;
  startDate: string;
  endDate: string;
  pickupTime: string;
  returnTime: string;
  fulfillmentType?: string;
  deliveryAddress?: string | null;
  totalPrice: number;
  dashboardUrl?: string;
}) {
  const rawName = name || "Customer";
  const safeName = escapeEmailHtml(rawName);
  const refCode = `BK-${bookingId}`;
  const formattedTotal = formatPhp(totalPrice);

  const rows: EmailKeyValueRow[] = [
    { label: "Booking Reference", value: `#${refCode}`, accent: "gold" },
    { label: "Status", value: buildStatusPill("Booked", "booked"), isHtml: true },
    { label: "Selected Vehicle", value: carName },
    { label: "Pickup Schedule", value: `${startDate} • ${pickupTime}` },
    { label: "Return Schedule", value: `${endDate} • ${returnTime}` },
    { label: "Fulfillment Type", value: fulfillmentType || "Pickup" },
  ];

  if (deliveryAddress) {
    rows.push({ label: "Delivery Address", value: deliveryAddress });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Thank you for choosing InstaCar! We have successfully received your booking. Here are your reservation details:
    </p>
    ${buildKeyValueCard(rows, {
      totalRow: { label: "Total Price", value: `₱${formattedTotal}` },
    })}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0;">
      Our team is currently reviewing your documents and preparing the vehicle. You can monitor your booking status and upload any additional requirements from your portal.
    </p>
    ${emailButton({ href: dashboardUrl, label: "Track Booking Details" })}
  `;

  return {
    subject: `Booking Confirmation #${refCode} — InstaCar`,
    html: buildInstaCarEmailLayout({
      heading: "Booking Received",
      subheading: `Reference Code: #${refCode}`,
      content,
    }),
    text: `Hello ${rawName},\n\nYour booking #${refCode} for ${carName} from ${startDate} to ${endDate} has been recorded.\nTotal: PHP ${formattedTotal}\n\nTrack booking: ${dashboardUrl}`,
  };
}

export function buildBookingAdminEmail({
  bookingId,
  customerName,
  customerEmail,
  customerPhone,
  carName,
  startDate,
  endDate,
  bookingType,
  totalPrice,
  adminUrl = siteUrl("/admin/bookings_online"),
}: {
  bookingId: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  carName: string;
  startDate: string;
  endDate: string;
  bookingType: "online" | "manual";
  totalPrice: number;
  adminUrl?: string;
}) {
  const refCode = `BK-${bookingId}`;
  const formattedTotal = formatPhp(totalPrice);
  const typeLabel = bookingType.toUpperCase();

  const rows: EmailKeyValueRow[] = [
    { label: "Booking Reference", value: `#${refCode}`, accent: "gold" },
    { label: "Booking Type", value: buildStatusPill(typeLabel, "booked"), isHtml: true },
    { label: "Customer Name", value: customerName },
  ];

  if (customerEmail) {
    rows.push({
      label: "Customer Email",
      value: `<a href="mailto:${escapeEmailHtml(customerEmail)}" class="ic-link" style="color: #92400E; text-decoration: none;">${escapeEmailHtml(customerEmail)}</a>`,
      isHtml: true,
    });
  }
  if (customerPhone) {
    rows.push({ label: "Customer Phone", value: customerPhone });
  }
  rows.push({ label: "Vehicle", value: carName });
  rows.push({ label: "Schedule", value: `${startDate} to ${endDate}` });

  const content = `
    <p class="ic-heading" style="font-size: 17px; font-weight: 700; margin: 0 0 12px 0; color: #0F172A;">Admin Dispatch Notification</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      A new <strong>${escapeEmailHtml(typeLabel)}</strong> booking has been created in the InstaCar platform.
    </p>
    ${buildKeyValueCard(rows, {
      totalRow: { label: "Total Price", value: `₱${formattedTotal}` },
    })}
    ${emailButton({ href: adminUrl, label: "View in Admin Dashboard" })}
  `;

  return {
    subject: `[Admin Alert] New ${typeLabel} Booking #${refCode} — ${customerName}`,
    html: buildInstaCarEmailLayout({
      heading: "New Booking Alert",
      subheading: `Reference #${refCode}`,
      content,
    }),
    text: `New booking #${refCode} by ${customerName} for ${carName} (${startDate} to ${endDate}). Total: PHP ${formattedTotal}. View: ${adminUrl}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature C: Forgot Password & OTP Email                                     */
/* -------------------------------------------------------------------------- */

export function buildOtpEmail({
  otp,
  expiresInMinutes = 10,
  name,
}: {
  otp: string;
  expiresInMinutes?: number;
  name?: string;
}) {
  const greeting = name
    ? `Hello <strong class="ic-heading" style="color: #0F172A;">${escapeEmailHtml(name)}</strong>,`
    : "Hello,";

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">${greeting}</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      We received a request to reset your InstaCar account password. Use the 6-digit verification code below to complete the reset process:
    </p>
    ${buildOtpDisplayBox("Your One-Time Passcode (OTP)", otp, expiresInMinutes)}
    ${buildCalloutBox({
      title: "Security Notice",
      tone: "danger",
      bodyHtml:
        "Never share this OTP with anyone. InstaCar staff will never ask for your code. If you did not make this request, you can safely ignore this email.",
    })}
  `;

  return {
    subject: `Your InstaCar Password Reset Code: ${otp}`,
    html: buildInstaCarEmailLayout({
      heading: "Password Reset Code",
      subheading: "One-Time Verification Passcode",
      content,
    }),
    text: `Your InstaCar password reset code is: ${otp}. It will expire in ${expiresInMinutes} minutes. If you did not request this, please ignore this email.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature D: Landing Page Contact / Inquiry Emails                           */
/* -------------------------------------------------------------------------- */

export function buildInquiryUserEmail({
  name,
  subject,
  message,
}: {
  name: string;
  subject: string;
  message: string;
}) {
  const rawName = name || "Customer";
  const safeName = escapeEmailHtml(rawName);
  const safeSubject = escapeEmailHtml(subject);
  const safeMessage = escapeEmailHtml(message);

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Thank you for reaching out to InstaCar Philippines! We have received your inquiry regarding <strong>&ldquo;${safeSubject}&rdquo;</strong>.
    </p>
    ${buildCalloutBox({
      title: "Summary of your message",
      tone: "gold",
      bodyHtml: `<p style="margin: 0; font-style: italic; white-space: pre-wrap;">&ldquo;${safeMessage}&rdquo;</p>`,
    })}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0;">
      Our support team typically responds within <strong>2 to 4 business hours</strong> (8:00 AM – 8:00 PM PHT). For urgent dispatch requests, feel free to call our direct hotline at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
  `;

  return {
    subject: `We've Received Your Inquiry — InstaCar Support`,
    html: buildInstaCarEmailLayout({
      heading: "Inquiry Received",
      subheading: "Thank you for contacting us",
      content,
    }),
    text: `Hello ${rawName},\n\nWe have received your inquiry: "${subject}". Our team will respond shortly.\nFor urgent inquiries, contact InstaCar at ${SUPPORT_NUMBERS}.\n\nThank you for choosing InstaCar!`,
  };
}

export function buildInquiryAdminEmail({
  name,
  email,
  subject,
  message,
  createdAt = new Date().toISOString(),
}: {
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt?: string;
}) {
  const safeName = escapeEmailHtml(name);
  const safeEmail = escapeEmailHtml(email);
  const safeMessage = escapeEmailHtml(message);

  const rows: EmailKeyValueRow[] = [
    { label: "Sender Name", value: name },
    {
      label: "Sender Email",
      value: `<a href="mailto:${safeEmail}" class="ic-link" style="color: #92400E; text-decoration: none;">${safeEmail}</a>`,
      isHtml: true,
    },
    { label: "Subject", value: subject },
    { label: "Received At", value: createdAt },
  ];

  const content = `
    <p class="ic-heading" style="font-size: 17px; font-weight: 700; margin: 0 0 12px 0; color: #0F172A;">New Website Inquiry</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      A customer has submitted a new inquiry through the landing page contact form.
    </p>
    ${buildKeyValueCard(rows)}
    ${buildCalloutBox({
      title: "Message Content",
      tone: "info",
      bodyHtml: `<p style="margin: 0; white-space: pre-wrap;">${safeMessage}</p>`,
    })}
    ${emailButton({
      href: `mailto:${email}?subject=Re: ${encodeURIComponent(subject)}`,
      label: "Reply via Email",
    })}
  `;

  return {
    subject: `[Website Inquiry] ${subject} — from ${name}`,
    html: buildInstaCarEmailLayout({
      heading: "Customer Inquiry",
      subheading: `From ${safeName} (${safeEmail})`,
      content,
    }),
    text: `New website inquiry from ${name} (${email}):\nSubject: ${subject}\n\n${message}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Task 6 & Section 13: Account, Document & Booking Lifecycle Emails          */
/* -------------------------------------------------------------------------- */

export function buildEmailVerificationEmail({
  name,
  verificationUrl,
  otp,
  expiresInMinutes = 30,
  isEmailChange = false,
}: {
  name?: string;
  verificationUrl?: string;
  otp?: string;
  expiresInMinutes?: number;
  isEmailChange?: boolean;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const title = isEmailChange ? "Verify Your New Email Address" : "Verify Your Email Address";
  const subheading = isEmailChange
    ? "Confirm your updated InstaCar login email"
    : "Complete your InstaCar registration";
  const intro = isEmailChange
    ? "We received a request to change the registered email address on your InstaCar account. Please verify your new email address before signing in with it."
    : "Thank you for registering with InstaCar! Please verify your active email address to complete your registration and access your account.";

  const otpBlock = otp
    ? buildOtpDisplayBox("Email Verification Code", otp, expiresInMinutes)
    : "";

  const buttonBlock = verificationUrl
    ? emailButton({
        href: verificationUrl,
        label: isEmailChange ? "Verify New Email" : "Verify Email Address",
      })
    : "";

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">${escapeEmailHtml(intro)}</p>
    ${otpBlock}
    ${buttonBlock}
    <p class="ic-muted" style="color: #64748B; font-size: 13px; margin: 16px 0 0 0;">
      Unverified email addresses cannot log in to InstaCar. If you did not request this, you can safely ignore this message or contact us at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
  `;

  return {
    subject: isEmailChange
      ? "InstaCar — Verify Your New Email Address"
      : "InstaCar — Verify Your Email Address",
    html: buildInstaCarEmailLayout({
      heading: title,
      subheading,
      content,
    }),
    text: `Hello ${name || "Valued Customer"},\n\n${intro}${otp ? `\n\nVerification Code: ${otp} (valid for ${expiresInMinutes} minutes)` : ""}${verificationUrl ? `\n\nVerify here: ${verificationUrl}` : ""}\n\nNeed help? Contact InstaCar at ${SUPPORT_NUMBERS}.`,
  };
}

export function buildAccountApprovedEmail({
  name,
  loginUrl = siteUrl("/login"),
}: {
  name: string;
  loginUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Great news! Your InstaCar account and verification documents are now <strong class="ic-accent-success" style="color: #166534;">VERIFIED / APPROVED</strong>.
    </p>
    ${buildCalloutBox({
      title: "Verification Complete",
      tone: "success",
      bodyHtml:
        "Your 2 Valid IDs and Proof of Billing are verified on file. You can now proceed with online vehicle bookings anytime without re-uploading your identity documents.",
    })}
    ${emailButton({ href: loginUrl, label: "Book a Vehicle Now" })}
  `;
  return {
    subject: "InstaCar — Your Account Has Been Verified / Approved!",
    html: buildInstaCarEmailLayout({
      heading: "Account Verified / Approved",
      subheading: "You are now verified to rent with InstaCar",
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar account is now VERIFIED / APPROVED! Log in at ${loginUrl} to book your vehicle. Questions? Call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildAccountRejectedEmail({
  name,
  remarks,
  documentsUrl = siteUrl("/user/profile?tab=documents"),
}: {
  name: string;
  remarks?: string | null;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const rawRemarks = remarks || "One or more submitted documents require a clearer copy.";
  const safeRemarks = escapeEmailHtml(rawRemarks);
  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Our verification team reviewed your account documents and found an issue that requires your attention before we can approve your account.
    </p>
    ${buildCalloutBox({
      title: "Admin Remarks",
      tone: "danger",
      bodyHtml: `<p style="margin: 0;">${safeRemarks}</p>`,
    })}
    <p class="ic-body" style="color: #334155; margin: 0 0 12px 0;">
      You can log in to your account and replace the flagged document(s) under <strong>My Documents</strong>.
    </p>
    ${emailButton({ href: documentsUrl, label: "Update My Documents" })}
  `;
  return {
    subject: "InstaCar — Action Required on Your Account Verification",
    html: buildInstaCarEmailLayout({
      heading: "Verification Action Required",
      subheading: "Please review admin remarks and re-upload",
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar verification requires an update. Admin Remarks: ${rawRemarks}. Update your documents at ${documentsUrl} or contact ${SUPPORT_NUMBERS}.`,
  };
}

export function buildDocumentReplacementEmail({
  name,
  documentLabel,
  remarks,
  documentsUrl = siteUrl("/user/profile?tab=documents"),
}: {
  name: string;
  documentLabel: string;
  remarks: string;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeDocLabel = escapeEmailHtml(documentLabel || "Verification Document");
  const rawRemarks = remarks || "Please upload a clearer, readable copy of this document.";
  const safeRemarks = escapeEmailHtml(rawRemarks);
  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Your submitted document (<strong>${safeDocLabel}</strong>) was marked as <strong class="ic-accent-danger" style="color: #991B1B;">REJECTED / FOR REPLACEMENT</strong>.
    </p>
    ${buildCalloutBox({
      title: "Admin Remark",
      tone: "danger",
      bodyHtml: `<p style="margin: 0;">${safeRemarks}</p>`,
    })}
    ${emailButton({ href: documentsUrl, label: "Replace / Re-upload Document" })}
  `;
  return {
    subject: `InstaCar — Document Replacement Requested (${documentLabel})`,
    html: buildInstaCarEmailLayout({
      heading: "Document Replacement Needed",
      subheading: `${documentLabel} • Rejected / For Replacement`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your ${documentLabel} was marked REJECTED / FOR REPLACEMENT. Admin Remark: ${rawRemarks}. Re-upload at ${documentsUrl} or call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildDocumentReuploadedCustomerEmail({
  name,
  documentLabel,
  version,
  documentsUrl = siteUrl("/user/profile?tab=documents"),
}: {
  name: string;
  documentLabel: string;
  version?: number;
  documentsUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const safeDocLabel = escapeEmailHtml(documentLabel || "Verification Document");
  const versionText = version ? ` (Revision v${version})` : "";
  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      We have received your updated document for <strong>${safeDocLabel}${escapeEmailHtml(versionText)}</strong>. Its verification status is now ${buildStatusPill("Pending Review", "pending")}.
    </p>
    ${buildCalloutBox({
      title: "Next Steps",
      tone: "gold",
      bodyHtml: `Our verification team has been notified and will review your new submission shortly. For faster verification, please contact us at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.`,
    })}
    ${emailButton({ href: documentsUrl, label: "View My Documents" })}
  `;
  return {
    subject: `InstaCar — Document Re-uploaded (${documentLabel})`,
    html: buildInstaCarEmailLayout({
      heading: "Document Received",
      subheading: `${documentLabel} • Pending Review`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, we received your re-uploaded ${documentLabel}${versionText}. Status: PENDING REVIEW. For faster verification, call ${SUPPORT_NUMBERS}. View at ${documentsUrl}.`,
  };
}

export function buildDocumentReuploadedAdminEmail({
  customerName,
  customerEmail,
  userId,
  documentLabel,
  version,
  adminUrl = siteUrl("/admin/users?role=user"),
}: {
  customerName: string;
  customerEmail?: string | null;
  userId?: number;
  documentLabel: string;
  version?: number;
  adminUrl?: string;
}) {
  const safeCustomer = escapeEmailHtml(customerName || "Customer");
  const versionText = version ? `v${version}` : "Updated";

  const rows: EmailKeyValueRow[] = [
    {
      label: "Customer",
      value: `${customerName || "Customer"}${userId ? ` (ID #${userId})` : ""}`,
    },
  ];
  if (customerEmail) {
    rows.push({ label: "Email", value: customerEmail });
  }
  rows.push({
    label: "Document",
    value: `${documentLabel || "Verification Document"} (${versionText})`,
    accent: "gold",
  });
  rows.push({
    label: "Status",
    value: buildStatusPill("Pending Review", "pending"),
    isHtml: true,
  });

  const content = `
    <p class="ic-heading" style="font-size: 17px; font-weight: 700; margin: 0 0 12px 0; color: #0F172A;">Document Re-upload Notification</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      <strong>${safeCustomer}</strong> has re-uploaded a verification document and is awaiting admin/staff review.
    </p>
    ${buildKeyValueCard(rows)}
    ${emailButton({ href: adminUrl, label: "Review Document in Admin" })}
  `;
  return {
    subject: `[Admin Alert] Document Re-uploaded — ${customerName || "Customer"} (${documentLabel})`,
    html: buildInstaCarEmailLayout({
      heading: "Document Re-uploaded",
      subheading: `${documentLabel} • Action Needed`,
      content,
    }),
    text: `Customer ${customerName || "Customer"} re-uploaded ${documentLabel} (${versionText}). Review at ${adminUrl}.`,
  };
}

export function buildBookingPendingVerificationEmail({
  name,
  bookingId,
  carName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  deliveryAddress,
  totalAmount,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  name: string;
  bookingId: number;
  carName: string;
  startDate: string;
  endDate: string;
  pickupTime?: string;
  returnTime?: string;
  fulfillmentType?: string;
  deliveryAddress?: string | null;
  totalAmount: number;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const scheduleStart = pickupTime ? `${startDate} • ${pickupTime}` : startDate;
  const scheduleEnd = returnTime ? `${endDate} • ${returnTime}` : endDate;

  const rows: EmailKeyValueRow[] = [
    { label: "Booking ID", value: `#BK-${bookingId}`, accent: "gold" },
    { label: "Status", value: buildStatusPill("Pending Verification", "pending"), isHtml: true },
    { label: "Vehicle", value: carName || "Vehicle" },
    { label: "Pick-up", value: scheduleStart },
    { label: "Return", value: scheduleEnd },
  ];
  if (fulfillmentType) {
    rows.push({ label: "Fulfillment", value: fulfillmentType });
  }
  if (deliveryAddress) {
    rows.push({ label: "Location", value: deliveryAddress });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      <strong>BOOKING SUBMITTED SUCCESSFULLY!</strong> Your booking (<strong>#BK-${bookingId}</strong>) and submitted requirements are currently under review by our staff.
    </p>
    ${buildKeyValueCard(rows, {
      totalRow: { label: "Total Rental Amount", value: `₱${formatPhp(totalAmount)}` },
    })}
    <p class="ic-body" style="color: #334155; font-size: 13px; margin: 16px 0 0 0;">
      Please wait for our staff to verify your documents and payment and confirm your booking. For faster confirmation, please contact us: <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "Track Booking Status" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Submitted (Pending Verification)`,
    html: buildInstaCarEmailLayout({
      heading: "Booking Submitted",
      subheading: `Reference #BK-${bookingId} • Pending Verification`,
      content,
    }),
    text: `BOOKING SUBMITTED SUCCESSFULLY! Your booking #BK-${bookingId} (${carName}, ${scheduleStart} to ${scheduleEnd}) is currently PENDING VERIFICATION. Please wait for our staff to verify your documents and payment. For faster confirmation, contact us: ${SUPPORT_NUMBERS}.`,
  };
}

export function buildBookingConfirmedByStaffEmail({
  name,
  bookingId,
  carName,
  startDate,
  endDate,
  fulfillmentType,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  name: string;
  bookingId: number;
  carName: string;
  startDate: string;
  endDate: string;
  fulfillmentType: string;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");

  const rows: EmailKeyValueRow[] = [
    { label: "Booking ID", value: `#BK-${bookingId}`, accent: "gold" },
    { label: "Status", value: buildStatusPill("Confirmed", "confirmed"), isHtml: true },
    { label: "Vehicle", value: carName || "Vehicle" },
    { label: "Rental Period", value: `${startDate} to ${endDate}` },
    { label: "Fulfillment", value: fulfillmentType },
  ];

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Your booking <strong class="ic-accent-success" style="color: #166534;">#BK-${bookingId}</strong> has been verified and <strong>CONFIRMED</strong> by our staff!
    </p>
    ${buildKeyValueCard(rows)}
    <p class="ic-body" style="color: #334155; font-size: 13px; margin: 16px 0 0 0;">
      Need any adjustments or delivery coordination? Reach us anytime at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Booking Details" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Confirmed!`,
    html: buildInstaCarEmailLayout({
      heading: "Booking Confirmed",
      subheading: `Reference #BK-${bookingId} • Ready for Your Trip`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your InstaCar booking #BK-${bookingId} (${carName}, ${startDate} to ${endDate}) has been CONFIRMED by our staff! Questions? Call ${SUPPORT_NUMBERS}.`,
  };
}

export function buildPaymentReceivedEmail({
  name,
  bookingId,
  amount,
  paymentMethod = "Cash / Transfer",
  referenceNumber,
  remainingBalance,
  notes,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  name: string;
  bookingId: number;
  amount: number;
  paymentMethod?: string;
  referenceNumber?: string | null;
  remainingBalance?: number | null;
  notes?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const formattedAmount = formatPhp(amount);
  const formattedRemaining =
    remainingBalance !== undefined && remainingBalance !== null
      ? formatPhp(remainingBalance)
      : null;

  const rows: EmailKeyValueRow[] = [
    { label: "Booking ID", value: `#BK-${bookingId}`, accent: "gold" },
    { label: "Amount Received", value: `₱${formattedAmount}`, accent: "success" },
    { label: "Payment Method", value: paymentMethod },
  ];
  if (referenceNumber) {
    rows.push({ label: "Reference #", value: referenceNumber });
  }
  if (formattedRemaining !== null) {
    rows.push({ label: "Remaining Balance", value: `₱${formattedRemaining}`, accent: "gold" });
  }
  if (notes) {
    rows.push({ label: "Notes", value: notes });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      We have received and recorded your payment for booking <strong class="ic-accent-success" style="color: #166534;">#BK-${bookingId}</strong>.
    </p>
    ${buildKeyValueCard(rows)}
    ${emailButton({ href: dashboardUrl, label: "View Payment & Booking" })}
  `;
  return {
    subject: `InstaCar — Payment Received for Booking #BK-${bookingId}`,
    html: buildInstaCarEmailLayout({
      heading: "Payment Received",
      subheading: `Reference #BK-${bookingId}`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, we received your payment of PHP ${formattedAmount} via ${paymentMethod} for booking #BK-${bookingId}.${formattedRemaining !== null ? ` Remaining balance: PHP ${formattedRemaining}.` : ""} Contact ${SUPPORT_NUMBERS} for assistance.`,
  };
}

export function buildPaymentIssueEmail({
  name,
  bookingId,
  issueRemarks,
  carName,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  name: string;
  bookingId: number;
  issueRemarks: string;
  carName?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const rawRemarks =
    issueRemarks ||
    "We could not verify your uploaded payment receipt. Please re-upload a clear receipt or contact our staff.";
  const safeRemarks = escapeEmailHtml(rawRemarks);

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      There is an issue with the payment verification for your booking <strong>#BK-${bookingId}</strong>${carName ? ` (${escapeEmailHtml(carName)})` : ""}.
    </p>
    ${buildCalloutBox({
      title: "Payment Verification Remarks",
      tone: "danger",
      bodyHtml: `<p style="margin: 0;">${safeRemarks}</p>`,
    })}
    <p class="ic-body" style="color: #334155; font-size: 13px; margin: 16px 0 0 0;">
      Please contact our team immediately at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong> or check your booking dashboard to resolve this and avoid reservation delays.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Booking Details" })}
  `;
  return {
    subject: `InstaCar — Payment Verification Issue on Booking #BK-${bookingId}`,
    html: buildInstaCarEmailLayout({
      heading: "Payment Verification Issue",
      subheading: `Action Required • #BK-${bookingId}`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, there is a payment verification issue for booking #BK-${bookingId}. Remarks: ${rawRemarks}. Please contact ${SUPPORT_NUMBERS} or check ${dashboardUrl}.`,
  };
}

export function buildBookingUpdatedEmail({
  name,
  bookingId,
  carName,
  previousCarName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  fulfillmentType,
  totalPrice,
  changeSummary,
  dashboardUrl = siteUrl("/user/mybookings"),
}: {
  name: string;
  bookingId: number;
  carName: string;
  previousCarName?: string | null;
  startDate: string;
  endDate: string;
  pickupTime?: string;
  returnTime?: string;
  fulfillmentType?: string;
  totalPrice?: number | null;
  changeSummary?: string | null;
  dashboardUrl?: string;
}) {
  const safeName = escapeEmailHtml(name || "Valued Customer");
  const scheduleStart = pickupTime ? `${startDate} • ${pickupTime}` : startDate;
  const scheduleEnd = returnTime ? `${endDate} • ${returnTime}` : endDate;
  const formattedTotal =
    totalPrice !== undefined && totalPrice !== null ? formatPhp(totalPrice) : null;

  const rows: EmailKeyValueRow[] = [
    { label: "Booking ID", value: `#BK-${bookingId}`, accent: "gold" },
    { label: "Status", value: buildStatusPill("Rescheduled", "rescheduled"), isHtml: true },
  ];
  if (previousCarName && previousCarName !== carName) {
    rows.push({ label: "Previous Vehicle", value: previousCarName });
  }
  rows.push({ label: "Vehicle", value: carName || "Vehicle" });
  rows.push({ label: "Pick-up", value: scheduleStart });
  rows.push({ label: "Return", value: scheduleEnd });
  if (fulfillmentType) {
    rows.push({ label: "Fulfillment", value: fulfillmentType });
  }
  if (changeSummary) {
    rows.push({ label: "Summary", value: changeSummary });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Your reservation <strong>#BK-${bookingId}</strong> has been updated with revised schedule or vehicle details.
    </p>
    ${buildKeyValueCard(rows, {
      totalRow:
        formattedTotal !== null
          ? { label: "Updated Total", value: `₱${formattedTotal}` }
          : undefined,
    })}
    <p class="ic-body" style="color: #334155; font-size: 13px; margin: 16px 0 0 0;">
      If you have any questions about these changes, please contact us at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "Review Updated Booking" })}
  `;
  return {
    subject: `InstaCar — Booking #BK-${bookingId} Schedule / Vehicle Updated`,
    html: buildInstaCarEmailLayout({
      heading: "Booking Updated",
      subheading: `Reference #BK-${bookingId} • Revised Details`,
      content,
    }),
    text: `Hello ${name || "Valued Customer"}, your booking #BK-${bookingId} has been updated. Vehicle: ${carName}. Schedule: ${scheduleStart} to ${scheduleEnd}.${formattedTotal !== null ? ` Updated Total: PHP ${formattedTotal}.` : ""} Contact ${SUPPORT_NUMBERS} for questions.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Admin Review Submission Alert                                              */
/* -------------------------------------------------------------------------- */

export function buildReviewSubmittedAdminEmail({
  bookingId,
  title,
  text,
  rating,
  adminUrl = siteUrl("/admin/review_list"),
}: {
  bookingId: number;
  title: string;
  text: string;
  rating: number;
  adminUrl?: string;
}) {
  const safeTitle = escapeEmailHtml(title);
  const safeText = escapeEmailHtml(text);

  const rows: EmailKeyValueRow[] = [
    { label: "Booking ID", value: `#BK-${bookingId}`, accent: "gold" },
    { label: "Rating", value: `${rating} / 5`, accent: "gold" },
    { label: "Review Title", value: title },
  ];

  const content = `
    <p class="ic-heading" style="font-size: 17px; font-weight: 700; margin: 0 0 12px 0; color: #0F172A;">New Customer Review Submitted</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      A customer submitted a review for booking <strong>#BK-${bookingId}</strong> and is awaiting moderation.
    </p>
    ${buildKeyValueCard(rows)}
    ${buildCalloutBox({
      title: safeTitle || "Review Comment",
      tone: "gold",
      bodyHtml: `<p style="margin: 0; white-space: pre-wrap;">${safeText}</p>`,
    })}
    ${emailButton({ href: adminUrl, label: "Open Review Panel" })}
  `;

  return {
    subject: `New review submitted (booking #${bookingId})`,
    html: buildInstaCarEmailLayout({
      heading: "New Customer Review",
      subheading: `Booking #BK-${bookingId} • Rating ${rating}/5`,
      content,
    }),
    text: `New review submitted for booking #${bookingId}\nTitle: ${title}\nRating: ${rating}/5\n\n${text}\n\nOpen review panel: ${adminUrl}`,
  };
}

/* -------------------------------------------------------------------------- */
/* Operator Booking Lifecycle Notification                                    */
/* -------------------------------------------------------------------------- */

export type OperatorBookingLifecycleStage =
  | "booked"
  | "confirmed"
  | "ongoing"
  | "completed"
  | "cancelled"
  | "rescheduled";

export interface OperatorBookingLifecycleEmailParams {
  stage: OperatorBookingLifecycleStage;
  operatorName?: string | null;
  bookingId: number;
  carName: string;
  plateNumber?: string | null;
  branchName?: string | null;
  customerName: string;
  startDate: string;
  endDate: string;
  pickupTime?: string | null;
  returnTime?: string | null;
  actualReturnTimestamp?: string | null;
  fulfillmentType?: string | null;
  cancellationReason?: string | null;
  changeSummary?: string | null;
  bookingUrl?: string;
}

const OPERATOR_STAGE_CONFIG: Record<
  OperatorBookingLifecycleStage,
  {
    pillLabel: string;
    heading: string;
    subjectPrefix: string;
    summaryLead: string;
  }
> = {
  booked: {
    pillLabel: "Booked",
    heading: "New Booking Alert",
    subjectPrefix: "New Booking Alert",
    summaryLead: "A new booking has been placed for one of your fleet vehicles.",
  },
  confirmed: {
    pillLabel: "Confirmed",
    heading: "Booking Confirmed",
    subjectPrefix: "Booking Confirmed",
    summaryLead: "This reservation has been confirmed and scheduled for dispatch.",
  },
  ongoing: {
    pillLabel: "Ongoing",
    heading: "Trip Started",
    subjectPrefix: "Trip Started",
    summaryLead: "The vehicle has been released to the customer and the trip is now underway.",
  },
  completed: {
    pillLabel: "Completed",
    heading: "Trip Completed & Car Returned",
    subjectPrefix: "Trip Completed & Car Returned",
    summaryLead: "The customer has returned the vehicle and the trip has been marked completed.",
  },
  cancelled: {
    pillLabel: "Cancelled",
    heading: "Booking Cancelled",
    subjectPrefix: "Booking Cancelled",
    summaryLead: "This booking has been cancelled and the vehicle schedule has been released.",
  },
  rescheduled: {
    pillLabel: "Rescheduled",
    heading: "Booking Schedule Updated",
    subjectPrefix: "Booking Schedule Updated",
    summaryLead: "The schedule or assignment for this booking has been updated.",
  },
};

export function buildOperatorBookingLifecycleEmail({
  stage,
  operatorName,
  bookingId,
  carName,
  plateNumber,
  branchName,
  customerName,
  startDate,
  endDate,
  pickupTime,
  returnTime,
  actualReturnTimestamp,
  fulfillmentType,
  cancellationReason,
  changeSummary,
  bookingUrl = siteUrl("/operator/bookings"),
}: OperatorBookingLifecycleEmailParams) {
  const cfg = OPERATOR_STAGE_CONFIG[stage];
  const rawOperator = operatorName || "Partner Operator";
  const safeOperator = escapeEmailHtml(rawOperator);
  const cleanCar = (carName || "Vehicle").trim();
  const cleanPlate = (plateNumber ?? "").trim();
  const vehicleTitle = cleanPlate ? `${cleanCar} (${cleanPlate})` : cleanCar;
  const pickupSchedule = pickupTime ? `${startDate} • ${pickupTime}` : startDate;
  const returnSchedule = returnTime ? `${endDate} • ${returnTime}` : endDate;

  const subject = `[InstaCar] ${cfg.subjectPrefix} — ${vehicleTitle} (#${bookingId})`;

  const rows: EmailKeyValueRow[] = [
    { label: "Status", value: buildStatusPill(cfg.pillLabel, stage), isHtml: true },
    { label: "Booking ID", value: `#${bookingId}`, accent: "gold" },
    { label: "Vehicle & Plate", value: vehicleTitle },
    { label: "Branch", value: (branchName || "").trim() || "Main Branch" },
    { label: "Customer Name", value: customerName || "Customer" },
    { label: "Pickup Date & Time", value: pickupSchedule },
    { label: "Return Date & Time", value: returnSchedule },
  ];

  if (fulfillmentType) {
    rows.push({ label: "Fulfillment", value: fulfillmentType });
  }

  if (stage === "completed") {
    rows.push({
      label: "Actual Return",
      value: (actualReturnTimestamp || "").trim() || returnSchedule,
      accent: "success",
    });
  }

  const extraCallout =
    stage === "cancelled" && cancellationReason
      ? buildCalloutBox({
          title: "Cancellation Reason",
          tone: "danger",
          bodyHtml: `<p style="margin: 0;">${escapeEmailHtml(cancellationReason)}</p>`,
        })
      : stage === "rescheduled" && changeSummary
        ? buildCalloutBox({
            title: "Schedule Update Summary",
            tone: "info",
            bodyHtml: `<p style="margin: 0;">${escapeEmailHtml(changeSummary)}</p>`,
          })
        : "";

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeOperator}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      ${escapeEmailHtml(cfg.summaryLead)}
    </p>
    ${buildKeyValueCard(rows)}
    ${extraCallout}
    ${emailButton({ href: bookingUrl, label: "View Operator Bookings" })}
  `;

  return {
    subject,
    html: buildInstaCarEmailLayout({
      heading: cfg.heading,
      subheading: `${vehicleTitle} • Booking #${bookingId}`,
      content,
    }),
    text: [
      `Hello ${rawOperator},`,
      "",
      `${cfg.heading} — ${vehicleTitle} (#${bookingId})`,
      `Status: ${cfg.pillLabel}`,
      `Branch: ${(branchName || "").trim() || "Main Branch"}`,
      `Customer: ${customerName || "Customer"}`,
      `Pickup: ${pickupSchedule}`,
      `Return: ${returnSchedule}`,
      stage === "completed"
        ? `Actual Return: ${(actualReturnTimestamp || "").trim() || returnSchedule}`
        : null,
      stage === "cancelled" && cancellationReason
        ? `Reason: ${cancellationReason}`
        : null,
      stage === "rescheduled" && changeSummary
        ? `Summary: ${changeSummary}`
        : null,
      "",
      `View booking: ${bookingUrl}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  };
}
