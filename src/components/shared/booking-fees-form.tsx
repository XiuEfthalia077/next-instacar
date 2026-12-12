"use client";

import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import * as React from "react";
import { useActionState } from "react";

import { LoadingButton } from "@/components/common/loading-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IDLE_STATE } from "@/lib/action-state";
import { updateBookingFeesAction } from "@/lib/actions/bookings";

export type BookingAdditionalFees = {
  carwash_fee: number;
  delivery_fee: number;
  pickup_fee: number;
  fuel_charge: number;
  driver_fee: number;
  damage_fee: number;
};

type FeeFieldKey = keyof BookingAdditionalFees;

const FEE_FIELDS: { key: FeeFieldKey; label: string }[] = [
  { key: "carwash_fee", label: "Carwash Fee" },
  { key: "delivery_fee", label: "Delivery Fee" },
  { key: "pickup_fee", label: "Pick Up Fee" },
  { key: "fuel_charge", label: "Fuel Charge" },
  { key: "driver_fee", label: "Driver Fee (if with driver)" },
  { key: "damage_fee", label: "Damage Fee" },
];

function toInputString(value: number): string {
  return Number.isFinite(value) && value > 0 ? String(value) : "";
}

type BookingFeesFormProps = {
  bookingId: number;
  initialFees: BookingAdditionalFees;
};

export function BookingFeesForm({ bookingId, initialFees }: BookingFeesFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateBookingFeesAction,
    IDLE_STATE,
  );

  const [values, setValues] = React.useState<Record<FeeFieldKey, string>>(() => ({
    carwash_fee: toInputString(initialFees.carwash_fee),
    delivery_fee: toInputString(initialFees.delivery_fee),
    pickup_fee: toInputString(initialFees.pickup_fee),
    fuel_charge: toInputString(initialFees.fuel_charge),
    driver_fee: toInputString(initialFees.driver_fee),
    damage_fee: toInputString(initialFees.damage_fee),
  }));

  React.useEffect(() => {
    setValues({
      carwash_fee: toInputString(initialFees.carwash_fee),
      delivery_fee: toInputString(initialFees.delivery_fee),
      pickup_fee: toInputString(initialFees.pickup_fee),
      fuel_charge: toInputString(initialFees.fuel_charge),
      driver_fee: toInputString(initialFees.driver_fee),
      damage_fee: toInputString(initialFees.damage_fee),
    });
  }, [
    initialFees.carwash_fee,
    initialFees.delivery_fee,
    initialFees.pickup_fee,
    initialFees.fuel_charge,
    initialFees.driver_fee,
    initialFees.damage_fee,
  ]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="booking_id" value={bookingId} />

      <div className="flex items-center justify-between">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
          Additional Fees
        </h3>
        <span className="text-[11px] text-muted-foreground">Leave blank for ₱0.00</span>
      </div>

      <div className="space-y-2">
        {FEE_FIELDS.map(({ key, label }) => {
          const inputId = `fee-${bookingId}-${key}`;
          return (
            <div key={key} className="flex items-center justify-between gap-3">
              <Label
                htmlFor={inputId}
                className="text-xs font-medium text-foreground/90 leading-snug"
              >
                {label}
              </Label>
              <div className="relative w-28 shrink-0">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                  ₱
                </span>
                <Input
                  id={inputId}
                  name={key}
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={values[key]}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="h-8 pl-6 pr-2 text-right text-xs font-semibold tabular-nums"
                />
              </div>
            </div>
          );
        })}
      </div>

      {state.error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
          <span>{state.error}</span>
        </div>
      ) : null}

      {state.success ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
          <span>{state.success}</span>
        </div>
      ) : null}

      <LoadingButton
        type="submit"
        loading={isPending}
        loadingText="Saving Fees..."
        className="w-full gap-2 bg-[#ffcc00] font-bold text-black hover:bg-[#e6b800]"
      >
        <Save className="size-4" />
        Save Additional Fees
      </LoadingButton>
    </form>
  );
}
