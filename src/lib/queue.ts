/**
 * Upstash QStash Background Job Queue Helper.
 *
 * Enqueues asynchronous email jobs to /api/queues/send-email to avoid
 * Next.js Server Action / Vercel Serverless Function timeouts.
 */

import { Client } from "@upstash/qstash";
import { sendTransactionalEmail } from "@/lib/email-service";
import { EMAILS_DISABLED } from "@/lib/mailer";
import {
  buildWelcomeEmail,
  buildEmailVerificationEmail,
  buildAccountApprovedEmail,
  buildAccountRejectedEmail,
  buildDocumentReplacementEmail,
  buildDocumentReuploadedCustomerEmail,
  buildDocumentReuploadedAdminEmail,
  buildBookingPendingVerificationEmail,
  buildBookingClientEmail,
  buildBookingAdminEmail,
  buildBookingConfirmedByStaffEmail,
  buildBookingUpdatedEmail,
  buildOperatorBookingLifecycleEmail,
  buildPaymentReceivedEmail,
  buildPaymentIssueEmail,
  buildOtpEmail,
  buildInquiryUserEmail,
  buildInquiryAdminEmail,
} from "@/lib/emails/templates";
import {
  bookingConfirmedEmail,
  vehicleReleasedEmail,
  tripCompletedEmail,
  bookingCancelledEmail,
} from "@/lib/emails/booking";

export type EmailJobType =
  | "welcome"
  | "email_verification"
  | "account_approved"
  | "account_rejected"
  | "document_replacement"
  | "document_reuploaded_customer"
  | "document_reuploaded_admin"
  | "booking_pending_verification"
  | "booking_client_confirmation"
  | "booking_admin_notification"
  | "booking_confirmed"
  | "booking_released"
  | "booking_completed"
  | "booking_cancelled"
  | "booking_updated"
  | "operator_booking_lifecycle"
  | "payment_received"
  | "payment_issue"
  | "otp_verification"
  | "inquiry_user_confirmation"
  | "inquiry_admin_notification"
  | "custom_email";

export interface EmailJobPayload {
  type: EmailJobType;
  email: string;
  data: Record<string, any>;
}

let qstashClient: Client | null = null;

function getQStashClient(): Client | null {
  const token =
    process.env.QSTASH_TOKEN ||
    process.env.UPSTASH_TOKEN ||
    process.env.UPSTASH_QSTASH_TOKEN;

  if (!token) return null;

  if (!qstashClient) {
    qstashClient = new Client({ token });
  }

  return qstashClient;
}

/**
 * Resolves the absolute application origin for QStash callbacks.
 */
export function resolveAppUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL)
    ?.trim()
    .replace(/\/+$/, "");
  if (configured) {
    if (
      configured === "https://instacar.vercel.app" ||
      configured === "http://instacar.vercel.app" ||
      configured === "https://www.instacarbookings.com"
    ) {
      return "https://instacarbookings.com";
    }
    return configured;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    const prodUrl = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/\/+$/, "")}`;
    return prodUrl === "https://instacar.vercel.app" ? "https://instacarbookings.com" : prodUrl;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/+$/, "")}`;
  }
  return "https://instacarbookings.com";
}

/**
 * Executes the email job by selecting the appropriate template and delivering via email-service.
 * This is used by both the QStash worker endpoint and the direct dev-fallback runner.
 */
export async function executeEmailJob(payload: EmailJobPayload) {
  const { type, email } = payload;
  const data = payload.data ?? {};

  if (!email) {
    throw new Error(`Email recipient is missing for job type: ${type}`);
  }

  let emailContent: { subject: string; html: string; text?: string };

  switch (type) {
    case "welcome":
      emailContent = buildWelcomeEmail({
        name: data.name,
        loginUrl: data.loginUrl || `${resolveAppUrl()}/login`,
      });
      break;

    case "email_verification":
      emailContent = buildEmailVerificationEmail({
        name: data.name,
        verificationUrl: data.verificationUrl,
        otp: data.otp,
        expiresInMinutes: data.expiresInMinutes ?? 30,
        isEmailChange: Boolean(data.isEmailChange),
      });
      break;

    case "account_approved":
      emailContent = buildAccountApprovedEmail({
        name: data.name,
        loginUrl: data.loginUrl || `${resolveAppUrl()}/login`,
      });
      break;

    case "account_rejected":
      emailContent = buildAccountRejectedEmail({
        name: data.name,
        remarks: data.remarks,
        documentsUrl: data.documentsUrl || `${resolveAppUrl()}/user/profile?tab=documents`,
      });
      break;

    case "document_replacement":
      emailContent = buildDocumentReplacementEmail({
        name: data.name,
        documentLabel: data.documentLabel || "Verification Document",
        remarks: data.remarks || "Please upload a clearer copy of this document.",
        documentsUrl: data.documentsUrl || `${resolveAppUrl()}/user/profile?tab=documents`,
      });
      break;

    case "document_reuploaded_customer":
      emailContent = buildDocumentReuploadedCustomerEmail({
        name: data.name,
        documentLabel: data.documentLabel || "Verification Document",
        version: data.version,
        documentsUrl: data.documentsUrl || `${resolveAppUrl()}/user/profile?tab=documents`,
      });
      break;

    case "document_reuploaded_admin":
      emailContent = buildDocumentReuploadedAdminEmail({
        customerName: data.customerName || "Customer",
        customerEmail: data.customerEmail,
        userId: data.userId,
        documentLabel: data.documentLabel || "Verification Document",
        version: data.version,
        adminUrl: data.adminUrl || `${resolveAppUrl()}/admin/users?role=user`,
      });
      break;

    case "booking_pending_verification":
      emailContent = buildBookingPendingVerificationEmail({
        name: data.name,
        bookingId: data.bookingId,
        carName: data.carName,
        startDate: data.startDate,
        endDate: data.endDate,
        pickupTime: data.pickupTime,
        returnTime: data.returnTime,
        fulfillmentType: data.fulfillmentType,
        deliveryAddress: data.deliveryAddress,
        totalAmount: data.totalAmount ?? data.totalPrice ?? 0,
        dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
      });
      break;

    case "booking_client_confirmation":
      if (!data.bookingId && typeof data.subject === "string" && typeof data.html === "string") {
        emailContent = {
          subject: data.subject,
          html: data.html,
          text: typeof data.text === "string" ? data.text : undefined,
        };
      } else {
        emailContent = buildBookingClientEmail({
          bookingId: data.bookingId,
          name: data.name,
          carName: data.carName,
          startDate: data.startDate,
          endDate: data.endDate,
          pickupTime: data.pickupTime,
          returnTime: data.returnTime,
          fulfillmentType: data.fulfillmentType,
          deliveryAddress: data.deliveryAddress,
          totalPrice: data.totalPrice,
          dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
        });
      }
      break;

    case "booking_admin_notification":
      emailContent = buildBookingAdminEmail({
        bookingId: data.bookingId,
        customerName: data.customerName,
        customerEmail: data.customerEmail,
        customerPhone: data.customerPhone,
        carName: data.carName,
        startDate: data.startDate,
        endDate: data.endDate,
        bookingType: data.bookingType,
        totalPrice: data.totalPrice,
        adminUrl: data.adminUrl || `${resolveAppUrl()}/admin/bookings_online`,
      });
      break;

    case "booking_confirmed":
      emailContent = data.bookingId && data.carName && data.startDate && data.endDate
        ? buildBookingConfirmedByStaffEmail({
            name: data.name,
            bookingId: data.bookingId,
            carName: data.carName,
            startDate: data.startDate,
            endDate: data.endDate,
            fulfillmentType: data.fulfillmentType || "Pickup",
            dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
          })
        : bookingConfirmedEmail(
            data.name,
            data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
            {
              bookingId: data.bookingId,
              carName: data.carName,
              startDate: data.startDate,
              endDate: data.endDate,
              fulfillmentType: data.fulfillmentType,
            },
          );
      break;

    case "booking_released":
      emailContent = vehicleReleasedEmail(
        data.name,
        data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
        {
          bookingId: data.bookingId,
          carName: data.carName,
          endDate: data.endDate,
          returnTime: data.returnTime,
        },
      );
      break;

    case "booking_completed":
      emailContent = tripCompletedEmail(
        data.name,
        data.reviewUrl || `${resolveAppUrl()}/leave_review${data.bookingId ? `?booking_id=${data.bookingId}` : ""}`,
        {
          bookingId: data.bookingId,
          carName: data.carName,
          totalPrice: data.totalPrice,
          extensionHours: data.extensionHours,
        },
      );
      break;

    case "booking_cancelled":
      emailContent = bookingCancelledEmail(
        data.name,
        data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
        {
          bookingId: data.bookingId,
          carName: data.carName,
          reason: data.reason,
          cancellationFee: data.cancellationFee,
        },
      );
      break;

    case "booking_updated":
      emailContent = buildBookingUpdatedEmail({
        name: data.name,
        bookingId: data.bookingId,
        carName: data.carName || "Vehicle",
        previousCarName: data.previousCarName,
        startDate: data.startDate,
        endDate: data.endDate,
        pickupTime: data.pickupTime,
        returnTime: data.returnTime,
        fulfillmentType: data.fulfillmentType,
        totalPrice: data.totalPrice,
        changeSummary: data.changeSummary,
        dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
      });
      break;

    case "operator_booking_lifecycle":
      emailContent = buildOperatorBookingLifecycleEmail({
        stage: data.stage,
        operatorName: data.operatorName,
        bookingId: data.bookingId,
        carName: data.carName || "Vehicle",
        plateNumber: data.plateNumber,
        branchName: data.branchName,
        customerName: data.customerName || "Customer",
        startDate: data.startDate,
        endDate: data.endDate,
        pickupTime: data.pickupTime,
        returnTime: data.returnTime,
        actualReturnTimestamp: data.actualReturnTimestamp,
        fulfillmentType: data.fulfillmentType,
        cancellationReason: data.cancellationReason,
        changeSummary: data.changeSummary,
        bookingUrl: data.bookingUrl || `${resolveAppUrl()}/operator/bookings`,
      });
      break;

    case "payment_received":
      emailContent = buildPaymentReceivedEmail({
        name: data.name,
        bookingId: data.bookingId,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        referenceNumber: data.referenceNumber,
        remainingBalance: data.remainingBalance,
        notes: data.notes,
        dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
      });
      break;

    case "payment_issue":
      emailContent = buildPaymentIssueEmail({
        name: data.name,
        bookingId: data.bookingId,
        issueRemarks: data.issueRemarks,
        carName: data.carName,
        dashboardUrl: data.dashboardUrl || `${resolveAppUrl()}/user/mybookings`,
      });
      break;

    case "otp_verification":
      emailContent = buildOtpEmail({
        otp: data.otp,
        expiresInMinutes: data.expiresInMinutes ?? 10,
        name: data.name,
      });
      break;

    case "inquiry_user_confirmation":
      emailContent = buildInquiryUserEmail({
        name: data.name,
        subject: data.subject,
        message: data.message,
      });
      break;

    case "inquiry_admin_notification":
      emailContent = buildInquiryAdminEmail({
        name: data.name,
        email: data.email || email,
        subject: data.subject,
        message: data.message,
        createdAt: data.createdAt,
      });
      break;

    case "custom_email":
      if (typeof data.subject !== "string" || typeof data.html !== "string") {
        throw new Error("Custom email job requires 'subject' and 'html' in data");
      }
      emailContent = {
        subject: data.subject,
        html: data.html,
        text: typeof data.text === "string" ? data.text : undefined,
      };
      break;

    default:
      throw new Error(`Unknown email job type: ${type}`);
  }

  return sendTransactionalEmail({
    to: email,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });
}

/**
 * Publishes an email job to Upstash QStash.
 *
 * If QStash is not configured (e.g. during local development) or network dispatch fails,
 * it safely falls back to direct execution in the background so the user action is never blocked
 * and emails are never silently lost.
 */
export async function queueEmail(payload: EmailJobPayload): Promise<{
  queued: boolean;
  messageId?: string;
  fallback?: boolean;
  error?: string;
}> {
  if (EMAILS_DISABLED || process.env.DISABLE_EMAIL === "true") {
    console.info(`[QStash] (Paused) Suppressed email job "${payload.type}" to ${payload.email}`);
    return { queued: true };
  }

  const client = getQStashClient();
  const workerEndpoint = `${resolveAppUrl()}/api/queues/send-email`;

  if (!client) {
    console.warn(
      `[QStash] Token not configured (QSTASH_TOKEN / UPSTASH_TOKEN). Executing email job directly for "${payload.type}" to ${payload.email}`,
    );
    try {
      await executeEmailJob(payload);
      return { queued: false, fallback: true };
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`[QStash][FallbackError] Failed to execute job directly: ${errorMsg}`);
      return { queued: false, fallback: true, error: errorMsg };
    }
  }

  try {
    const result = await client.publishJSON({
      url: workerEndpoint,
      body: payload,
      retries: 3,
    });

    console.info(
      `[QStash] Enqueued job "${payload.type}" to ${payload.email}. MessageId: ${result.messageId}`,
    );

    return { queued: true, messageId: result.messageId };
  } catch (publishErr) {
    const errorMsg = publishErr instanceof Error ? publishErr.message : String(publishErr);
    console.error(
      `[QStash][PublishError] Failed to enqueue to QStash (${errorMsg}). Falling back to direct dispatch.`,
    );

    try {
      await executeEmailJob(payload);
      return { queued: false, fallback: true };
    } catch (execErr) {
      const execErrorMsg = execErr instanceof Error ? execErr.message : String(execErr);
      console.error(`[QStash][FallbackError] Direct fallback failed: ${execErrorMsg}`);
      return { queued: false, fallback: true, error: execErrorMsg };
    }
  }
}
