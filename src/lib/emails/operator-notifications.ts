import type { SupabaseClient } from "@supabase/supabase-js";

import { getAdminClient } from "@/lib/supabase-admin";
import { queueEmail, resolveAppUrl } from "@/lib/queue";
import type { OperatorBookingLifecycleStage } from "@/lib/emails/templates";

export interface NotifyCarOperatorOfBookingEventParams {
  bookingId: number;
  carId: number | null | undefined;
  stage: OperatorBookingLifecycleStage;
  customerName: string;
  pickupDate: string;
  pickupTime?: string | null;
  returnDate: string;
  returnTime?: string | null;
  actualReturnTimestamp?: string | null;
  branchName?: string | null;
  previousSchedule?: string | null;
  fulfillmentType?: string | null;
  cancellationReason?: string | null;
  changeSummary?: string | null;
  bookingUrl?: string;
  supabase?: SupabaseClient | null;
}

export interface NotifyCarOperatorResult {
  notified: boolean;
  reason?: string;
  recipientEmail?: string;
  operatorName?: string;
  stage: OperatorBookingLifecycleStage;
  queueResult?: {
    queued: boolean;
    messageId?: string;
    fallback?: boolean;
    error?: string;
  };
}

/**
 * Resolves the fleet operator owning a vehicle and dispatches a lifecycle email
 * via QStash (`operator_booking_lifecycle`). Never throws or blocks booking mutations.
 */
export async function notifyCarOperatorOfBookingEvent(
  params: NotifyCarOperatorOfBookingEventParams,
): Promise<NotifyCarOperatorResult> {
  const { bookingId, carId, stage } = params;

  try {
    if (!bookingId || !carId) {
      return { notified: false, reason: "missing_booking_or_car_id", stage };
    }

    const adminClient = getAdminClient();
    const db = adminClient ?? params.supabase ?? null;

    if (!db) {
      console.warn(
        `[operator-notifications] No Supabase client available for booking #${bookingId}.`,
      );
      return { notified: false, reason: "missing_supabase_client", stage };
    }

    const { data: carData, error: carError } = await db
      .from("cars")
      .select("id, brand, model, plate_number, branch_id, user_id")
      .eq("id", carId)
      .maybeSingle();

    if (carError || !carData) {
      if (carError) {
        console.warn(
          `[operator-notifications] Failed to load car #${carId} for booking #${bookingId}:`,
          carError.message,
        );
      }
      return {
        notified: false,
        reason: carError ? "car_lookup_error" : "car_not_found",
        stage,
      };
    }

    const car = carData as {
      id: number;
      brand: string | null;
      model: string | null;
      plate_number: string | null;
      branch_id: number | null;
      user_id: number | null;
    };

    if (!car.user_id) {
      return { notified: false, reason: "car_has_no_owner", stage };
    }

    const { data: ownerData, error: ownerError } = await db
      .from("users")
      .select("id, name, email, role, auth_id")
      .eq("id", car.user_id)
      .maybeSingle();

    if (ownerError || !ownerData) {
      if (ownerError) {
        console.warn(
          `[operator-notifications] Failed to load owner #${car.user_id} for car #${carId}:`,
          ownerError.message,
        );
      }
      return {
        notified: false,
        reason: ownerError ? "owner_lookup_error" : "owner_not_found",
        stage,
      };
    }

    const owner = ownerData as {
      id: number;
      name: string | null;
      email: string | null;
      role: string | null;
      auth_id: string | null;
    };

    if ((owner.role ?? "").trim().toLowerCase() !== "operator") {
      return { notified: false, reason: "owner_is_not_operator", stage };
    }

    let recipientEmail = (owner.email ?? "").trim();

    if (!recipientEmail && owner.auth_id && adminClient) {
      try {
        const { data: authData, error: authErr } =
          await adminClient.auth.admin.getUserById(owner.auth_id);
        if (!authErr && authData?.user?.email) {
          recipientEmail = authData.user.email.trim();
        }
      } catch (authLookupErr) {
        console.warn(
          `[operator-notifications] auth.admin.getUserById fallback failed for user #${owner.id}:`,
          authLookupErr,
        );
      }
    }

    if (!recipientEmail) {
      console.warn(
        `[operator-notifications] Operator #${owner.id} has no email address for booking #${bookingId}.`,
      );
      return { notified: false, reason: "missing_operator_email", stage };
    }

    let branchName = (params.branchName ?? "").trim();
    if (!branchName && car.branch_id) {
      const { data: branchData } = await db
        .from("branches")
        .select("name")
        .eq("id", car.branch_id)
        .maybeSingle();
      if (branchData && typeof (branchData as { name?: string | null }).name === "string") {
        branchName = ((branchData as { name: string }).name ?? "").trim();
      }
    }

    const carName = `${car.brand ?? ""} ${car.model ?? ""}`.trim() || "Vehicle";
    const operatorName = (owner.name ?? "").trim() || "Partner Operator";

    const scheduleRange = `${params.pickupDate}${params.pickupTime ? ` ${params.pickupTime}` : ""} – ${params.returnDate}${params.returnTime ? ` ${params.returnTime}` : ""}`;
    const changeSummary =
      (params.changeSummary ?? "").trim() ||
      (params.previousSchedule
        ? `Previous schedule: ${params.previousSchedule}. Updated schedule: ${scheduleRange}.`
        : null);

    const queueResult = await queueEmail({
      type: "operator_booking_lifecycle",
      email: recipientEmail,
      data: {
        stage,
        operatorName,
        bookingId,
        carName,
        plateNumber: car.plate_number ?? null,
        branchName: branchName || null,
        customerName: (params.customerName ?? "").trim() || "Customer",
        startDate: params.pickupDate,
        endDate: params.returnDate,
        pickupTime: params.pickupTime ?? null,
        returnTime: params.returnTime ?? null,
        actualReturnTimestamp: params.actualReturnTimestamp ?? null,
        fulfillmentType: params.fulfillmentType ?? null,
        cancellationReason: params.cancellationReason ?? null,
        changeSummary,
        bookingUrl: params.bookingUrl || `${resolveAppUrl()}/operator/bookings`,
      },
    });

    if (queueResult.error) {
      console.error(
        `[operator-notifications] Queue dispatch error (${stage}) for booking #${bookingId}:`,
        queueResult.error,
      );
      return {
        notified: false,
        reason: "queue_dispatch_error",
        recipientEmail,
        operatorName,
        stage,
        queueResult,
      };
    }

    return {
      notified: true,
      recipientEmail,
      operatorName,
      stage,
      queueResult,
    };
  } catch (err) {
    console.error(
      `[operator-notifications] Unexpected error notifying operator for booking #${bookingId} (${stage}):`,
      err,
    );
    return { notified: false, reason: "unexpected_error", stage };
  }
}
