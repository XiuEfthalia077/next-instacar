"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Car, ClipboardList, Loader2, Trash2 } from "lucide-react";

import { DeleteBookingDialog } from "@/components/admin/delete-booking-dialog";
import { DocumentPreviewButton, type BookingDocument } from "@/components/admin/document-preview";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/common/loading-button";
import { AvailabilityCalendar } from "@/components/common/availability-calendar";
import { PastDateConfirmDialog } from "@/components/common/past-date-confirm-dialog";
import { DatePicker } from "@/components/common/date-picker";
import { TimePicker } from "@/components/common/time-picker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { filterControlClass } from "@/components/common/filter-bar";
import { cn } from "@/lib/utils";
import {
  updateReservationAction,
  getAvailableVehiclesAction,
  type AvailableVehicleOption,
} from "@/lib/actions/bookings";
import { calculatePriceByHours } from "@/lib/pricing";

export type EditableReservation = {
  id: number;
  status?: string | null;
  car_id?: number | null;
  branch_id?: number | null;
  fulfillment_type: string | null;
  delivery_address: string | null;
  start_date: string | null;
  end_date: string | null;
  pickup_time: string | null;
  return_time: string | null;
  total_price: number | null;
  down_payment: number | null;
  delivery_fee?: number | null;
  pickup_fee?: number | null;
  discount_price?: number | null;
};

function timeValue(value: string | null | undefined) {
  return value ? value.slice(0, 5) : "";
}

/**
 * "Edit Reservation Details" modal — port of the credentials modal from the
 * legacy booking details page.
 */
export function EditReservationDialog({
  booking,
  filter,
  documents,
  trigger,
  isAdmin = true,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: {
  booking: EditableReservation & { booking_type?: string | null };
  filter: string;
  documents: BookingDocument[];
  trigger?: React.ReactNode;
  isAdmin?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      setInternalOpen(next);
      controlledOnOpenChange?.(next);
    },
    [controlledOnOpenChange],
  );
  const [carId, setCarId] = useState(booking.car_id ? String(booking.car_id) : "");
  const [totalPrice, setTotalPrice] = useState<string>(
    booking.total_price != null ? String(booking.total_price) : "0",
  );
  const [availableCars, setAvailableCars] = useState<AvailableVehicleOption[]>([]);
  const [isLoadingCars, setIsLoadingCars] = useState(false);

  const [fulfillment, setFulfillment] = useState(
    booking.fulfillment_type?.toLowerCase() === "delivery" ? "delivery" : "pickup",
  );
  const [startDate, setStartDate] = useState(booking.start_date ?? "");
  const [endDate, setEndDate] = useState(booking.end_date ?? "");
  const [pickupTime, setPickupTime] = useState(timeValue(booking.pickup_time));
  const [returnTime, setReturnTime] = useState(timeValue(booking.return_time));
  const [pastConfirmOpen, setPastConfirmOpen] = useState(false);
  const [pastUnlocked, setPastUnlocked] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const pastConfirmedRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Auto-close on navigation
  useEffect(() => {
    const handleClose = () => {
      setOpen(false);
      setIsSubmitting(false);
    };
    window.addEventListener("popstate", handleClose);
    window.addEventListener("instacar:close-modals", handleClose);
    return () => {
      window.removeEventListener("popstate", handleClose);
      window.removeEventListener("instacar:close-modals", handleClose);
    };
  }, [setOpen]);

  // Fetch 100% available vehicles when dates/times change (Task 2)
  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadAvailableVehicles() {
      await Promise.resolve();
      if (!active) return;
      setIsLoadingCars(true);
      try {
        const cars = await getAvailableVehiclesAction({
          startDate,
          endDate,
          pickupTime,
          returnTime,
          excludeBookingId: booking.id,
          branchId: booking.branch_id,
        });
        if (active) setAvailableCars(cars);
      } catch (err) {
        console.error("Failed to fetch available cars for swap:", err);
      } finally {
        if (active) setIsLoadingCars(false);
      }
    }

    void loadAvailableVehicles();

    return () => {
      active = false;
    };
  }, [open, startDate, endDate, pickupTime, returnTime, booking.id, booking.branch_id]);

  const normalizedStatus = (booking.status ?? "").toUpperCase();
  const isVehicleLocked = ["RELEASED", "ACTIVE", "COMPLETED"].includes(normalizedStatus);

  const handleCarChange = (newCarId: string) => {
    setCarId(newCarId);
    if (!newCarId) return;

    const car = availableCars.find((c) => String(c.id) === newCarId);
    if (!car || !startDate || !endDate) return;

    const startStamp = new Date(`${startDate}T${pickupTime || "00:00:00"}`).getTime();
    const endStamp = new Date(`${endDate}T${returnTime || "23:59:59"}`).getTime();
    const hours = (endStamp - startStamp) / 3_600_000;

    if (hours > 0) {
      const baseRate = calculatePriceByHours(
        hours,
        Number(car.price_10_hours ?? 0),
        Number(car.price_12_hours ?? 0),
        Number(car.price_24_hours ?? 0),
        Number(car.ext_price_1_6 ?? 0),
        Number(car.ext_price_7_10 ?? 0),
        Number(car.ext_price_11_12 ?? 0),
        Number(car.ext_price_13_24 ?? 0),
      );
      const delFee = Number(booking.delivery_fee ?? 0);
      const pickFee = Number(booking.pickup_fee ?? 0);
      const disc = Number(booking.discount_price ?? 0);
      const subtotal = baseRate + delFee + pickFee;
      const newTotal = Math.max(0, subtotal - disc);
      setTotalPrice(newTotal.toFixed(2));
    }
  };

  const isDelivery = fulfillment === "delivery";
  const source = booking.booking_type === "manual" ? "manual" : "online";

  const handleConfirmSaveClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const todayIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
    }).format(new Date());
    const isPast =
      (!!startDate && startDate < todayIso) ||
      (!!endDate && endDate < todayIso);

    if (isPast && !pastConfirmedRef.current) {
      setPastConfirmOpen(true);
      return;
    }

    setIsSubmitting(true);
    formRef.current?.requestSubmit();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl p-6 sm:p-8 w-[95vw] sm:max-w-2xl">
        <DialogHeader className="border-b border-border/70 pb-3 pr-8">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <ClipboardList className="size-5 text-[#b38a00] dark:text-[#ffd700]" />
            Edit Reservation Details
          </DialogTitle>
          <DialogDescription>
            Booking <span className="font-semibold text-foreground">#BK-{booking.id}</span>{" "}
            · update the schedule, pricing and verification documents.
          </DialogDescription>
        </DialogHeader>

        <form
          ref={formRef}
          action={updateReservationAction}
          onSubmit={(e) => {
            const todayIso = new Intl.DateTimeFormat("en-CA", {
              timeZone: "Asia/Manila",
            }).format(new Date());
            const isPast =
              (!!startDate && startDate < todayIso) ||
              (!!endDate && endDate < todayIso);
            if (isPast && !pastConfirmedRef.current) {
              e.preventDefault();
              setPastConfirmOpen(true);
              return;
            }
          }}
          className="space-y-4"
        >
          <input type="hidden" name="booking_id" value={booking.id} />
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="filter" value={filter} />

          {/* Interactive Availability Calendar (Screenshot 1 & 2) */}
          <AvailabilityCalendar
            startDate={startDate}
            endDate={endDate}
            allowPastDates={true}
            pastUnlocked={pastUnlocked}
            onUnlockPast={() => setPastUnlocked(true)}
            onSelectRange={(startDay, endDay) => {
              setStartDate(startDay);
              setEndDate(endDay);
            }}
          />

          {/* Unit / Vehicle Selection (Task 2 & Task 5: Locked after release) */}
          <div className={cn(
            "rounded-xl border p-3.5 space-y-2 transition",
            isVehicleLocked
              ? "border-amber-300 dark:border-amber-900/60 bg-amber-500/5 dark:bg-amber-950/20"
              : "border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/50"
          )}>
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-assigned-vehicle" className="text-xs font-bold flex items-center gap-1.5 text-neutral-900 dark:text-neutral-100">
                <Car className="size-4 text-[#b38a00] dark:text-[#ffd700]" />
                Assigned Vehicle {isVehicleLocked ? "(Locked)" : "(Swap Unit)"}
              </Label>
              {isVehicleLocked ? (
                <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  🔒 Locked ({booking.status})
                </span>
              ) : isLoadingCars ? (
                <span className="text-[11px] text-muted-foreground animate-pulse flex items-center gap-1">
                  <Loader2 className="size-3 animate-spin" /> Checking dates...
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {availableCars.length} Available for these dates
                </span>
              )}
            </div>
            <input type="hidden" name="car_id" value={carId} />
            <select
              id="edit-assigned-vehicle"
              value={carId}
              onChange={(e) => handleCarChange(e.target.value)}
              disabled={isVehicleLocked}
              className={cn(
                filterControlClass,
                isVehicleLocked && "opacity-60 cursor-not-allowed bg-muted/60 text-muted-foreground pointer-events-none select-none border-dashed"
              )}
              required
            >
              <option value="">-- Select Available Vehicle --</option>
              {availableCars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.brand} {c.model} ({c.plate_number ?? "No Plate"})
                  {c.price_24_hours ? ` — ₱${Number(c.price_24_hours).toLocaleString()}/day` : ""}
                </option>
              ))}
            </select>
            {isVehicleLocked ? (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400/90 flex items-center gap-1">
                ⚠️ Vehicle unit cannot be changed once released, active, or completed. Swapping is only allowed for Pending or Confirmed reservations.
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Unavailable and conflicting cars are automatically excluded. Selecting a new vehicle automatically recalculates the base rental rate.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="mb-1 block text-xs font-bold">Fulfillment Type</Label>
              <select
                name="fulfillment_type"
                value={fulfillment}
                onChange={(event) => setFulfillment(event.target.value)}
                className={filterControlClass}
              >
                <option value="pickup">Pickup</option>
                <option value="delivery">Delivery</option>
              </select>
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Delivery Address</Label>
              <Input
                type="text"
                name="delivery_address"
                defaultValue={booking.delivery_address ?? ""}
                disabled={!isDelivery}
                required={isDelivery}
                placeholder={isDelivery ? "Complete delivery address" : "Address if Delivery"}
                className="rounded-lg"
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Start Date</Label>
              <DatePicker
                name="start_date"
                value={startDate}
                onChange={setStartDate}
                placeholder="Select start date"
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">End Date</Label>
              <DatePicker
                name="end_date"
                value={endDate}
                minDate={startDate}
                onChange={setEndDate}
                placeholder="Select end date"
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Pickup Time</Label>
              <TimePicker
                name="pickup_time"
                value={pickupTime}
                onChange={setPickupTime}
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Return Time</Label>
              <TimePicker
                name="return_time"
                value={returnTime}
                onChange={setReturnTime}
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Total Price (₱)</Label>
              <Input
                type="number"
                name="total_price"
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
                min={0}
                max={1000000}
                step="0.01"
                required
                className="rounded-lg"
              />
            </div>

            <div>
              <Label className="mb-1 block text-xs font-bold">Down Payment (₱)</Label>
              <Input
                type="number"
                name="down_payment"
                defaultValue={Number(booking.down_payment ?? 0)}
                min={0}
                max={1000000}
                step="0.01"
                required
                className="rounded-lg"
              />
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="mb-1 text-sm font-extrabold text-foreground">
              Update Documents / Verification
              <span className="ml-1.5 text-xs font-medium text-muted-foreground">(Optional)</span>
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Leave a field blank to keep the currently uploaded file.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <UploadField name="primary_id" label="Primary ID" document={documents.find((d) => d.key === "primary")} />
              <UploadField name="secondary_id" label="Secondary ID" document={documents.find((d) => d.key === "secondary")} />
              <UploadField name="proof_of_billing" label="Proof of Billing" document={documents.find((d) => d.key === "billing")} />
              <UploadField name="proof_of_payment" label="Proof of Payment" document={documents.find((d) => d.key === "payment")} />
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 border-t border-border pt-4">
            {isAdmin ? (
              <Button
                type="button"
                variant="destructive"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDeleteConfirmOpen(true);
                }}
                disabled={isSubmitting}
                className="w-full sm:w-auto gap-2 font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm cursor-pointer"
              >
                <Trash2 className="size-4" />
                Delete Booking
              </Button>
            ) : <div />}
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-lg px-4 font-semibold">
                  Cancel
                </Button>
              </DialogClose>
              <LoadingButton
                type="button"
                onClick={handleConfirmSaveClick}
                disabled={isSubmitting}
                loading={isSubmitting}
                loadingText="Saving Changes..."
                className="rounded-lg px-4 font-bold bg-[#ffcc00] text-black hover:bg-[#e6b800]"
              >
                Save Changes
              </LoadingButton>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>

      {isAdmin ? (
        <DeleteBookingDialog
          bookingId={booking.id}
          open={deleteConfirmOpen}
          onOpenChange={setDeleteConfirmOpen}
          redirectTo={source === "manual" ? "/admin/bookings_manual" : "/admin/bookings_online"}
        />
      ) : null}

      <PastDateConfirmDialog
        open={pastConfirmOpen}
        onOpenChange={setPastConfirmOpen}
        onConfirm={() => {
          pastConfirmedRef.current = true;
          setPastConfirmOpen(false);
          setTimeout(() => {
            formRef.current?.requestSubmit();
          }, 50);
        }}
        title="Past Date Booking Confirmation"
        message="This booking is set in the past. Are you sure you want to proceed?"
      />
    </Dialog>
  );
}

function UploadField({
  name,
  label,
  document,
}: {
  name: string;
  label: string;
  document?: BookingDocument;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <Label className="text-xs font-bold">{label}</Label>
        {document?.url ? <DocumentPreviewButton document={document} compact /> : null}
      </div>
      <Input
        type="file"
        name={name}
        accept="image/*,.pdf"
        className="cursor-pointer rounded-lg file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-xs file:font-semibold"
      />
    </div>
  );
}
