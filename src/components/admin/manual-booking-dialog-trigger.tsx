"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { PlusCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import type {
  ManualCarOption,
  ManualCustomerOption,
} from "@/components/admin/manual-booking-dialog";

const ManualBookingDialog = dynamic(
  () =>
    import("@/components/admin/manual-booking-dialog").then(
      (mod) => mod.ManualBookingDialog,
    ),
  { ssr: false },
);

/**
 * Lightweight client trigger for ManualBookingDialog so the 1,300+ line
 * walk-in booking dialog and its calendar/map dependencies stay out of
 * the initial route bundle until clicked.
 */
export function ManualBookingDialogTrigger({
  customers,
  cars,
}: {
  customers: ManualCustomerOption[];
  cars: ManualCarOption[];
}) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        className="gap-2 font-bold shadow-xs"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
      >
        <PlusCircle className="size-4" />
        New Walk-in Booking
      </Button>

      {mounted ? (
        <ManualBookingDialog
          customers={customers}
          cars={cars}
          open={open}
          onOpenChange={setOpen}
          hideTrigger
        />
      ) : null}
    </>
  );
}
