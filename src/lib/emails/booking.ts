/**
 * Booking transactional e-mails.
 *
 * Status lifecycle notifications (Confirmed, Released, Completed, Cancelled).
 * Uses the unified InstaCar light- & dark-mode-safe design system from templates.ts.
 */

import {
  buildCalloutBox,
  buildInstaCarEmailLayout,
  buildKeyValueCard,
  buildStatusPill,
  emailButton,
  escapeEmailHtml,
  type EmailKeyValueRow,
} from "@/lib/emails/templates";

export {
  SITE_URL,
  siteUrl,
  buildBookingPendingVerificationEmail,
  buildBookingUpdatedEmail,
  buildOperatorBookingLifecycleEmail,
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

  const rows: EmailKeyValueRow[] = [
    {
      label: "Status",
      value: buildStatusPill("Confirmed • Ready for Pickup", "confirmed"),
      isHtml: true,
    },
  ];
  if (refLabel) {
    rows.push({ label: "Booking Reference", value: refLabel, accent: "gold" });
  }
  if (details?.carName) {
    rows.push({ label: "Vehicle", value: details.carName });
  }
  if (details?.startDate && details?.endDate) {
    rows.push({
      label: "Rental Period",
      value: `${details.startDate} to ${details.endDate}`,
    });
  }
  if (details?.fulfillmentType) {
    rows.push({ label: "Fulfillment", value: details.fulfillmentType });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Great news! Your booking${refLabel ? ` (<strong>${escapeEmailHtml(refLabel)}</strong>)` : ""} has been successfully confirmed. Our team is already preparing your vehicle to ensure it is thoroughly inspected, cleaned, fueled, and ready for your scheduled pickup.
    </p>
    ${buildKeyValueCard(rows)}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0;">
      You can view your full booking schedule, check branch directions, and manage your reservation anytime through your dashboard.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Booking in Dashboard" })}
  `;

  return {
    subject: refLabel ? `Booking ${refLabel} Confirmed — InstaCar` : "Booking Confirmed — InstaCar",
    html: buildInstaCarEmailLayout({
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

  const rows: EmailKeyValueRow[] = [
    {
      label: "Trip Status",
      value: buildStatusPill("Ongoing • On The Road", "ongoing"),
      isHtml: true,
    },
  ];
  if (refLabel) {
    rows.push({ label: "Booking Reference", value: refLabel, accent: "gold" });
  }
  if (details?.carName) {
    rows.push({ label: "Vehicle", value: details.carName });
  }
  if (details?.endDate) {
    rows.push({
      label: "Scheduled Return",
      value: `${details.endDate}${details.returnTime ? ` • ${details.returnTime}` : ""}`,
    });
  }

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Your vehicle${details?.carName ? ` (<strong>${escapeEmailHtml(details.carName)}</strong>)` : ""} has been successfully inspected and released${refLabel ? ` for booking <strong>${escapeEmailHtml(refLabel)}</strong>` : ""}. You are officially on the road! Drive safely, follow local traffic guidelines, and enjoy your journey with InstaCar.
    </p>
    ${buildKeyValueCard(rows)}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0;">
      Need roadside assistance or wish to request an extension? Access your active trip details directly from your portal or call us at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Active Trip" })}
  `;

  return {
    subject: refLabel ? `Vehicle Released (${refLabel}) — InstaCar` : "Vehicle Released — InstaCar",
    html: buildInstaCarEmailLayout({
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

  const rows: EmailKeyValueRow[] = [
    {
      label: "Trip Status",
      value: buildStatusPill("Completed", "completed"),
      isHtml: true,
    },
  ];
  if (refLabel) {
    rows.push({ label: "Booking Reference", value: refLabel, accent: "gold" });
  }
  if (details?.carName) {
    rows.push({ label: "Vehicle", value: details.carName });
  }
  if (details?.extensionHours) {
    rows.push({
      label: "Extension Recorded",
      value: `+${details.extensionHours} hour(s)`,
      accent: "gold",
    });
  }

  const totalRow =
    details?.totalPrice !== undefined
      ? {
          label: "Final Total",
          value: `₱${Number(details.totalPrice).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
        }
      : undefined;

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      Thank you for riding with <strong>InstaCar</strong>! Your vehicle return${refLabel ? ` for <strong>${escapeEmailHtml(refLabel)}</strong>` : ""} has been logged and the trip is marked as completed. We truly hope you had a smooth and memorable experience.
    </p>
    ${buildKeyValueCard(rows, { totalRow })}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0; text-align: center;">
      Your feedback helps us continuously improve our fleet and customer experience. Could you take a moment to rate your ride?
    </p>
    ${emailButton({ href: reviewUrl, label: "Leave a Review" })}
  `;

  return {
    subject: `How was your ride, ${rawName}? — InstaCar`,
    html: buildInstaCarEmailLayout({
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
  const formattedFee = Number(fee).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const rows: EmailKeyValueRow[] = [
    {
      label: "Status",
      value: buildStatusPill("Cancelled", "cancelled"),
      isHtml: true,
    },
  ];
  if (refLabel) {
    rows.push({ label: "Booking Reference", value: refLabel, accent: "gold" });
  }
  if (details?.carName) {
    rows.push({ label: "Vehicle", value: details.carName });
  }
  rows.push({
    label: "Cancellation Fee",
    value: `₱${formattedFee}`,
    accent: "danger",
  });

  const reasonCallout = buildCalloutBox({
    title: "Cancellation Notice",
    tone: "danger",
    bodyHtml: `
      ${details?.reason ? `<p style="margin: 0 0 6px 0;"><strong>Reason:</strong> ${escapeEmailHtml(details.reason)}</p>` : ""}
      <p style="margin: 0;">Any remaining down payment balance will be handled according to our rental terms.</p>
    `,
  });

  const content = `
    <p class="ic-heading" style="font-size: 17px; margin: 0 0 12px 0; color: #0F172A;">Hello <strong>${safeName}</strong>,</p>
    <p class="ic-body" style="color: #334155; margin: 0 0 16px 0;">
      This email confirms that your booking${refLabel ? ` (<strong>${escapeEmailHtml(refLabel)}</strong>)` : ""}${details?.carName ? ` for <strong>${escapeEmailHtml(details.carName)}</strong>` : ""} has been cancelled. As per standard rental terms, a cancellation processing fee has been applied.
    </p>
    ${buildKeyValueCard(rows)}
    ${reasonCallout}
    <p class="ic-body" style="color: #334155; font-size: 14px; margin: 16px 0 0 0;">
      If you have questions regarding this cancellation or would like to schedule another vehicle, our support desk is ready to help at <strong class="ic-heading" style="color: #0F172A;">${SUPPORT_NUMBERS}</strong>.
    </p>
    ${emailButton({ href: dashboardUrl, label: "View Dashboard & Rebook", outline: true })}
  `;

  return {
    subject: refLabel ? `Booking ${refLabel} Cancellation Notice — InstaCar` : "Booking Cancellation Notice — InstaCar",
    html: buildInstaCarEmailLayout({
      heading: "Booking Cancelled",
      subheading: refLabel ? `Reference ${refLabel} • Notice of Cancellation` : "Notice of Cancellation",
      content,
    }),
    text: `Hello ${rawName},\n\nYour InstaCar booking${refLabel ? ` (${refLabel})` : ""} has been CANCELLED. Cancellation fee: PHP ${Number(fee).toFixed(2)}.${details?.reason ? ` Reason: ${details.reason}.` : ""}\n\nView dashboard: ${dashboardUrl}\nQuestions? Contact ${SUPPORT_NUMBERS}.`,
  };
}
