/**
 * Booking transactional e-mails.
 *
 * Status lifecycle notifications (Confirmed, Released, Completed, Cancelled).
 * Uses the unified InstaCar responsive HTML template design system from templates.ts.
 */

import {
  emailButton,
  emailWrapper,
  escapeEmailHtml,
} from "@/lib/emails/templates";

export {
  buildBookingPendingVerificationEmail,
  buildBookingUpdatedEmail,
  buildPaymentReceivedEmail,
  buildPaymentIssueEmail,
} from "@/lib/emails/templates";

const SUPPORT_NUMBERS = "0991 590 7335 / 0917 554 0394";

export function bookingConfirmedEmail(
  name: string,
  dashboardUrl: string,
  details?: {
    bookingId?: number;
    carName?: string;
    startDate?: string;
    endDate?: string;
    fulfillmentType?: string;
  },
) {
  const rawName = name || "Valued Customer";
  const safeName = escapeEmailHtml(rawName);
  const refLabel = details?.bookingId ? `#BK-${details.bookingId}` : "";

  const detailsBlock =
    details?.bookingId || details?.carName || details?.startDate
      ? `<div style="background-color: #1a1a1a; border-left: 4px solid #22c55e; border-radius: 10px; padding: 16px 20px; margin: 20px 0;">
          ${refLabel ? `<p style="margin: 0 0 6px 0; color: #ffcc00; font-weight: 800; font-size: 13px;">Booking Reference: ${refLabel}</p>` : ""}
          ${details?.carName ? `<p style="margin: 4px 0; color: #ffffff; font-size: 14px; font-weight: 700;">${escapeEmailHtml(details.carName)}</p>` : ""}
          ${details?.startDate && details?.endDate ? `<p style="margin: 4px 0; color: #cccccc; font-size: 13px;"><strong>Rental Period:</strong> ${escapeEmailHtml(details.startDate)} to ${escapeEmailHtml(details.endDate)}</p>` : ""}
          ${details?.fulfillmentType ? `<p style="margin: 4px 0; color: #cccccc; font-size: 13px;"><strong>Fulfillment:</strong> ${escapeEmailHtml(details.fulfillmentType)}</p>` : ""}
        </div>`
      : "";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Great news! Your booking${refLabel ? ` (${refLabel})` : ""} has been successfully confirmed. Our team is already preparing your vehicle to ensure it is thoroughly inspected, cleaned, fueled, and ready for your scheduled pickup.
    </p>
    ${detailsBlock}

    <!-- Status Box -->
    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 12px; padding: 22px; margin: 24px 0; text-align: center;">
      <span style="color: #888888; font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 2px; display: block; margin-bottom: 6px;">
        CURRENT RESERVATION STATUS
      </span>
      <span style="display: inline-block; background-color: rgba(34, 197, 94, 0.15); color: #22c55e; border: 1px solid rgba(34, 197, 94, 0.3); font-weight: 800; font-size: 16px; padding: 6px 18px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.5px;">
        Confirmed &bull; Ready for Pickup
      </span>
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0;">
      You can view your full booking schedule, check branch directions, and manage your reservation anytime through your dashboard.
    </p>

    ${emailButton({ href: dashboardUrl, label: "View Booking in Dashboard" })}
  `;

  return {
    subject: refLabel ? `Booking ${refLabel} Confirmed — InstaCar` : "Booking Confirmed — InstaCar",
    html: emailWrapper({
      heading: "Booking Confirmed!",
      subheading: refLabel ? `Reference ${refLabel} • Your vehicle is ready` : "Your vehicle is ready",
      content,
    }),
    text: `Hello ${rawName},\n\nGreat news! Your booking${refLabel ? ` (${refLabel})` : ""} has been CONFIRMED by InstaCar.${details?.carName ? ` Vehicle: ${details.carName}.` : ""}${details?.startDate && details?.endDate ? ` Dates: ${details.startDate} to ${details.endDate}.` : ""}\n\nView your booking: ${dashboardUrl}\nNeed assistance? Call ${SUPPORT_NUMBERS}.`,
  };
}

export function vehicleReleasedEmail(
  name: string,
  dashboardUrl: string,
  details?: {
    bookingId?: number;
    carName?: string;
    endDate?: string;
    returnTime?: string;
  },
) {
  const rawName = name || "Valued Customer";
  const safeName = escapeEmailHtml(rawName);
  const refLabel = details?.bookingId ? `#BK-${details.bookingId}` : "";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Your vehicle${details?.carName ? ` (<strong>${escapeEmailHtml(details.carName)}</strong>)` : ""} has been successfully inspected and released${refLabel ? ` for booking <strong>${refLabel}</strong>` : ""}. You are officially on the road! Drive safely, follow local traffic guidelines, and enjoy your journey with InstaCar.
    </p>

    <!-- Status Box -->
    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 12px; padding: 22px; margin: 24px 0; text-align: center;">
      <span style="color: #888888; font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 2px; display: block; margin-bottom: 6px;">
        CURRENT TRIP STATUS
      </span>
      <span style="display: inline-block; background-color: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); font-weight: 800; font-size: 16px; padding: 6px 18px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.5px;">
        Vehicle Released &bull; On The Road
      </span>
      ${details?.endDate ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #cccccc;">Scheduled Return: <strong>${escapeEmailHtml(details.endDate)}${details.returnTime ? ` • ${escapeEmailHtml(details.returnTime)}` : ""}</strong></p>` : ""}
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0;">
      Need roadside assistance or wish to request an extension? Access your active trip details directly from your portal or call us at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>

    ${emailButton({ href: dashboardUrl, label: "View Active Trip" })}
  `;

  return {
    subject: refLabel ? `Vehicle Released (${refLabel}) — InstaCar` : "Vehicle Released — InstaCar",
    html: emailWrapper({
      heading: "Vehicle Released!",
      subheading: "Have a safe and pleasant journey",
      content,
    }),
    text: `Hello ${rawName},\n\nYour vehicle${details?.carName ? ` (${details.carName})` : ""} has been inspected and RELEASED${refLabel ? ` (${refLabel})` : ""}. Drive safely!\n\nView active trip: ${dashboardUrl}\nRoadside support / extensions: ${SUPPORT_NUMBERS}.`,
  };
}

export function tripCompletedEmail(
  name: string,
  reviewUrl: string,
  details?: {
    bookingId?: number;
    carName?: string;
    totalPrice?: number;
    extensionHours?: number;
  },
) {
  const rawName = name || "Valued Customer";
  const safeName = escapeEmailHtml(rawName);
  const refLabel = details?.bookingId ? `#BK-${details.bookingId}` : "";

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      Thank you for riding with <strong>InstaCar</strong>! Your vehicle return${refLabel ? ` for <strong>${refLabel}</strong>` : ""} has been logged and the trip is marked as completed. We truly hope you had a smooth and memorable experience.
    </p>

    <!-- Status Box -->
    <div style="background-color: #1a1a1a; border: 1px solid #282828; border-radius: 12px; padding: 22px; margin: 24px 0; text-align: center;">
      <span style="color: #888888; font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 2px; display: block; margin-bottom: 6px;">
        COMPLETED TRIP
      </span>
      <span style="display: inline-block; background-color: rgba(255, 204, 0, 0.15); color: #ffcc00; border: 1px solid rgba(255, 204, 0, 0.3); font-weight: 800; font-size: 16px; padding: 6px 18px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.5px;">
        Trip Successfully Completed
      </span>
      ${details?.extensionHours ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #fbbf24;">Extension Recorded: +${details.extensionHours} hour(s)</p>` : ""}
      ${details?.totalPrice !== undefined ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #cccccc;">Final Total: <strong>&#8369;${Number(details.totalPrice).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</strong></p>` : ""}
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0; text-align: center;">
      Your feedback helps us continuously improve our fleet and customer experience. Could you take a moment to rate your ride?
    </p>

    ${emailButton({ href: reviewUrl, label: "Leave a Review" })}
  `;

  return {
    subject: `How was your ride, ${rawName}? — InstaCar`,
    html: emailWrapper({
      heading: "Trip Completed!",
      subheading: "Thank you for riding with InstaCar",
      content,
    }),
    text: `Hello ${rawName},\n\nThank you for riding with InstaCar! Your trip${refLabel ? ` (${refLabel})` : ""} is now COMPLETED.\n\nLeave a review: ${reviewUrl}\nNeed help? Contact ${SUPPORT_NUMBERS}.`,
  };
}

export function bookingCancelledEmail(
  name: string,
  dashboardUrl: string,
  details?: {
    bookingId?: number;
    carName?: string;
    reason?: string;
    cancellationFee?: number;
  },
) {
  const rawName = name || "Customer";
  const safeName = escapeEmailHtml(rawName);
  const refLabel = details?.bookingId ? `#BK-${details.bookingId}` : "";
  const fee = details?.cancellationFee ?? 500;

  const content = `
    <p style="font-size: 18px; margin: 0 0 14px 0; color: #ffffff;">Hello <strong style="color: #ffffff;">${safeName}</strong>,</p>
    <p style="color: #cccccc; margin: 0 0 20px 0;">
      This email confirms that your booking${refLabel ? ` (<strong>${refLabel}</strong>)` : ""}${details?.carName ? ` for <strong>${escapeEmailHtml(details.carName)}</strong>` : ""} has been cancelled. As per standard rental terms, a cancellation processing fee has been applied.
    </p>

    <!-- Status & Fee Box -->
    <div style="background-color: #1a1a1a; border-left: 4px solid #ef4444; border-radius: 10px; padding: 20px 22px; margin: 24px 0;">
      <span style="color: #ef4444; font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 1.5px; display: block; margin-bottom: 4px;">
        CANCELLATION NOTICE
      </span>
      <div style="font-size: 24px; font-weight: 900; color: #ffffff; margin-bottom: 6px;">
        &#8369;${Number(fee).toLocaleString("en-PH", { minimumFractionDigits: 2 })} <span style="font-size: 13px; font-weight: 500; color: #888888;">(Cancellation Fee)</span>
      </div>
      ${details?.reason ? `<p style="margin: 0 0 6px 0; font-size: 13px; color: #ffffff;"><strong>Reason:</strong> ${escapeEmailHtml(details.reason)}</p>` : ""}
      <p style="margin: 0; font-size: 13px; color: #aaaaaa; line-height: 1.5;">
        Any remaining down payment balance will be handled according to our rental terms.
      </p>
    </div>

    <p style="color: #cccccc; font-size: 14px; margin: 20px 0 0 0;">
      If you have questions regarding this cancellation or would like to schedule another vehicle, our support desk is ready to help at <strong style="color: #ffcc00;">${SUPPORT_NUMBERS}</strong>.
    </p>

    ${emailButton({ href: dashboardUrl, label: "View Dashboard & Rebook", outline: true })}
  `;

  return {
    subject: refLabel ? `Booking ${refLabel} Cancellation Notice — InstaCar` : "Booking Cancellation Notice — InstaCar",
    html: emailWrapper({
      heading: "Booking Cancelled",
      subheading: refLabel ? `Reference ${refLabel} • Notice of Cancellation` : "Notice of Cancellation",
      content,
    }),
    text: `Hello ${rawName},\n\nYour InstaCar booking${refLabel ? ` (${refLabel})` : ""} has been CANCELLED. Cancellation fee: PHP ${Number(fee).toFixed(2)}.${details?.reason ? ` Reason: ${details.reason}.` : ""}\n\nView dashboard: ${dashboardUrl}\nQuestions? Contact ${SUPPORT_NUMBERS}.`,
  };
}

/** Absolute link helper using `NEXT_PUBLIC_SITE_URL`. */
export function siteUrl(path: string): string {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? "" : "/"}${path}`;
}
