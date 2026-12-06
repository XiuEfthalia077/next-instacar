"use client";

import {
  AlertCircle,
  Bluetooth,
  Calendar,
  Camera,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileCheck,
  FileText,
  Fuel,
  Gauge,
  LogIn,
  MapPin,
  PhoneCall,
  QrCode,
  ShieldCheck,
  Snowflake,
  Truck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { AvailabilityCalendar } from "@/components/common/availability-calendar";
import { DatePicker } from "@/components/common/date-picker";
import { FileUploadDropzone } from "@/components/common/file-upload-dropzone";
import { LoadingButton } from "@/components/common/loading-button";
import { PastDateConfirmDialog } from "@/components/common/past-date-confirm-dialog";
import { TimePicker, getCurrentTime24 } from "@/components/common/time-picker";
import { CarImage } from "@/components/marketing/car-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { createBookingAction } from "@/lib/actions/bookings";
import { formatPeso } from "@/lib/constants";
import { OFFICIAL_RENTAL_AGREEMENT } from "@/lib/constants/rental-agreement";
import type { CarWithOwner } from "@/lib/data/cars";
import { formatDate, formatTime } from "@/lib/datetime";
import { getRateBreakdown, toTimestamp } from "@/lib/pricing";
import { carImageUrl, carImageUrls, siteAssetUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { createClient, getVerifiedClientUser } from "@/utils/supabase/client";

export type BlockedRange = {
  start: string;
  end: string;
  reason?: "Booked" | "Maintenance" | string;
};

type RentCarFlowDialogProps = {
  car: CarWithOwner;
  agreementHtml?: string;
  trigger?: React.ReactNode;
  blockedRanges?: BlockedRange[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  isLoggedIn?: boolean;
  initialStartDate?: string;
  initialEndDate?: string;
  initialPickupTime?: string;
  initialReturnTime?: string;
};

function CleanAgreementContent({ content }: { content: string }) {
  const blocks = React.useMemo(() => {
    if (!content) return [];
    let text = content
      .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, "\n\n### $1\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<p[^>]*>/gi, "\n")
      .replace(/<\/p>/gi, "\n")
      .replace(/<[^>]+>/g, "");

    text = text
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");

    return text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => {
        if (line.startsWith("### ")) {
          return {
            id: idx,
            type: "heading" as const,
            text: line.replace(/^###\s*/, ""),
          };
        }
        if (/^[I|V|X]+\.\s+/i.test(line)) {
          return {
            id: idx,
            type: "heading" as const,
            text: line,
          };
        }
        if (/^\d+\.\d+\.?\s+/i.test(line)) {
          return {
            id: idx,
            type: "clause" as const,
            text: line,
          };
        }
        return {
          id: idx,
          type: "paragraph" as const,
          text: line,
        };
      });
  }, [content]);

  return (
    <div className="space-y-3">
      {blocks.map((b) => {
        if (b.type === "heading") {
          return (
            <h4
              key={b.id}
              className="text-sm sm:text-base font-extrabold text-[#b38a00] dark:text-[#ffcc00] mt-5 mb-2 uppercase tracking-wide border-b border-border/40 pb-1"
            >
              {b.text}
            </h4>
          );
        }
        if (b.type === "clause") {
          return (
            <p
              key={b.id}
              className="text-xs sm:text-[13px] font-medium text-foreground/90 leading-relaxed pl-3 border-l-2 border-[#ffcc00]/40 my-1.5"
            >
              {b.text}
            </p>
          );
        }
        return (
          <p
            key={b.id}
            className="text-xs sm:text-[13px] text-foreground/80 leading-relaxed my-1.5"
          >
            {b.text}
          </p>
        );
      })}
    </div>
  );
}

export function RentCarFlowDialog({
  car,
  agreementHtml,
  trigger,
  blockedRanges = [],
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  isLoggedIn = true,
  initialStartDate,
  initialEndDate,
  initialPickupTime,
  initialReturnTime,
}: RentCarFlowDialogProps) {
  type FlowStep = "idle" | "agreement" | "form";
  const [flowStep, setFlowStep] = React.useState<FlowStep>("idle");
  const [readingTermsInForm, setReadingTermsInForm] = React.useState(false);
  const [qrModalOpen, setQrModalOpen] = React.useState(false);
  const [userLoggedIn, setUserLoggedIn] = React.useState(isLoggedIn);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [savedDocs, setSavedDocs] = React.useState<{
    primaryIdUrl?: string | null;
    secondaryIdUrl?: string | null;
    proofBillingUrl?: string | null;
    accountApproved?: boolean;
    accountStatus?: string | null;
    verificationRemarks?: string | null;
    profileLoaded?: boolean;
  }>({});

  React.useEffect(() => {
    setUserLoggedIn(isLoggedIn);
  }, [isLoggedIn]);

  const isModalOpen = flowStep !== "idle" || !!controlledOpen;

  const refreshAccountStatus = React.useCallback(async () => {
    try {
      const supabase = createClient();
      const user = await getVerifiedClientUser(supabase);

      if (!user) {
        setUserLoggedIn(false);
        setSavedDocs({ profileLoaded: true, accountApproved: false });
        return;
      }

      setUserLoggedIn(true);
      const { data: profile } = await supabase
        .from("users")
        .select(
          "primary_id_url, secondary_id_url, proof_of_billing_url, id_verified, account_status, account_verification_remarks, role",
        )
        .eq("auth_id", user.id)
        .maybeSingle();

      if (profile) {
        const approved =
          (profile.role && profile.role !== "user") ||
          profile.account_status === "APPROVED" ||
          (profile.account_status !== "REJECTED" && Boolean(profile.id_verified));

        setSavedDocs({
          primaryIdUrl: profile.primary_id_url,
          secondaryIdUrl: profile.secondary_id_url,
          proofBillingUrl: profile.proof_of_billing_url,
          accountApproved: Boolean(approved),
          accountStatus: profile.account_status ?? null,
          verificationRemarks: profile.account_verification_remarks ?? null,
          profileLoaded: true,
        });
      } else {
        setSavedDocs({ profileLoaded: true, accountApproved: false });
      }
    } catch {
      // Keep existing state on transient error
    }
  }, []);

  React.useEffect(() => {
    void refreshAccountStatus();
  }, [refreshAccountStatus]);

  React.useEffect(() => {
    if (isModalOpen) {
      void refreshAccountStatus();
    }
  }, [isModalOpen, refreshAccountStatus]);

  const isCheckingAccount = userLoggedIn && !savedDocs.profileLoaded;
  const isAccountUnapproved =
    userLoggedIn && Boolean(savedDocs.profileLoaded) && !savedDocs.accountApproved;
  const canProceedWithBooking =
    userLoggedIn && Boolean(savedDocs.profileLoaded) && Boolean(savedDocs.accountApproved);

  // Sync with external trigger (e.g. from gallery modal "Book This Vehicle")
  React.useEffect(() => {
    if (controlledOpen) {
      setFlowStep("agreement");
      controlledOnOpenChange?.(false);
    }
  }, [controlledOpen, controlledOnOpenChange]);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [step1TermsAccepted, setStep1TermsAccepted] = React.useState(false);
  const [agreedToTerms, setAgreedToTerms] = React.useState(false);
  const [proofOfPaymentFile, setProofOfPaymentFile] = React.useState<File | null>(null);
  const [pickupDatetime, setPickupDatetime] = React.useState("");
  const [returnDatetime, setReturnDatetime] = React.useState("");
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  const [pastConfirmOpen, setPastConfirmOpen] = React.useState(false);
  const [pastUnlocked, setPastUnlocked] = React.useState(false);
  const pastConfirmedRef = React.useRef(false);
  const formRef = React.useRef<HTMLFormElement>(null);

  const handleCloseAll = React.useCallback(() => {
    setIsSubmitting(false);
    setFlowStep("idle");
    setReadingTermsInForm(false);
    setStep1TermsAccepted(false);
    setAgreedToTerms(false);
    setProofOfPaymentFile(null);
    setCalendarOpen(false);
    setFormError(null);
  }, []);

  // Auto-close on navigation (only attach listeners while a dialog is open)
  React.useEffect(() => {
    if (!isModalOpen) return;
    const handleNavigationClose = () => {
      handleCloseAll();
    };
    window.addEventListener("popstate", handleNavigationClose);
    window.addEventListener("instacar:close-modals", handleNavigationClose);
    return () => {
      window.removeEventListener("popstate", handleNavigationClose);
      window.removeEventListener("instacar:close-modals", handleNavigationClose);
    };
  }, [isModalOpen, handleCloseAll]);

  const handleStartBooking = React.useCallback(() => {
    setStep1TermsAccepted(false);
    setAgreedToTerms(false);
    setFormError(null);
    setFlowStep("agreement");
  }, []);

  const carName = [car.brand, car.model].filter(Boolean).join(" ") || "Vehicle";
  const primaryCarPhoto =
    carImageUrls(car.image_path)[0]?.url || carImageUrl("default.png");
  const branchAddress = "Instacar Car Rental Services, Pandac, Pavia, Iloilo";
  const mapSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(branchAddress)}`;
  const qrUrl = siteAssetUrl("qr_code_payment.png");
  const CUSTOMER_DRAFT_KEY = `instacar_customer_rent_draft_${car.id}`;

  // Restore draft from localStorage when modal opens
  React.useEffect(() => {
    if (!isModalOpen) return;
    try {
      const saved = localStorage.getItem(CUSTOMER_DRAFT_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        if (d.pickupDatetime && !initialStartDate) setPickupDatetime(d.pickupDatetime);
        if (d.returnDatetime && !initialEndDate) setReturnDatetime(d.returnDatetime);
      }
    } catch {}
  }, [isModalOpen, CUSTOMER_DRAFT_KEY, initialStartDate, initialEndDate]);

  // Persist draft dates to localStorage on change
  React.useEffect(() => {
    if (!isModalOpen) return;
    try {
      localStorage.setItem(
        CUSTOMER_DRAFT_KEY,
        JSON.stringify({ pickupDatetime, returnDatetime }),
      );
    } catch {}
  }, [isModalOpen, CUSTOMER_DRAFT_KEY, pickupDatetime, returnDatetime]);

  // Initialize pickup & return times when modal opens or search-derived initial props change
  React.useEffect(() => {
    if (!isModalOpen) return;

    if (initialStartDate) {
      const pTime = initialPickupTime || "10:00";
      const newStart = `${initialStartDate}T${pTime}`;
      setPickupDatetime(newStart);

      if (initialEndDate) {
        const rTime = initialReturnTime || "10:00";
        setReturnDatetime(`${initialEndDate}T${rTime}`);
      } else {
        const startMs = Date.parse(newStart);
        if (!isNaN(startMs)) {
          const end = new Date(startMs + 24 * 3_600_000);
          const pad = (n: number) => String(n).padStart(2, "0");
          setReturnDatetime(
            `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}T${pad(end.getHours())}:${pad(end.getMinutes())}`,
          );
        }
      }
      return;
    }

    setPickupDatetime((prevStart) => {
      if (prevStart) return prevStart;
      const now = new Date();
      now.setHours(now.getHours() + 2);
      now.setMinutes(0);
      const pad = (n: number) => String(n).padStart(2, "0");
      const startStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

      setReturnDatetime((prevEnd) => {
        if (prevEnd) return prevEnd;
        const end = new Date(now.getTime() + 24 * 3_600_000);
        return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}T${pad(end.getHours())}:${pad(end.getMinutes())}`;
      });
      return startStr;
    });
  }, [isModalOpen, initialStartDate, initialEndDate, initialPickupTime, initialReturnTime]);

  // Automatic Pricing & Duration calculation (Section 6 rules via src/lib/pricing.ts)
  const { hours, calculatedPrice, rateType, startDate, endDate, pickupTime, returnTime } =
    React.useMemo(() => {
      if (!pickupDatetime || !returnDatetime) {
        const nowTime = getCurrentTime24();
        return {
          hours: 0,
          calculatedPrice: Number(car.price_10_hours ?? car.price_24_hours ?? 0),
          rateType: "10-Hour Rate",
          startDate: "",
          endDate: "",
          pickupTime: nowTime,
          returnTime: nowTime,
        };
      }

      const sDate = pickupDatetime.slice(0, 10);
      const eDate = returnDatetime.slice(0, 10);
      const pTime = pickupDatetime.slice(11, 16) || "00:00";
      const rTime = returnDatetime.slice(11, 16) || "00:00";

      const startMs = toTimestamp(sDate, `${pTime}:00`);
      const endMs = toTimestamp(eDate, `${rTime}:00`);

      if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
        return {
          hours: 0,
          calculatedPrice: Number(car.price_10_hours ?? car.price_24_hours ?? 0),
          rateType: "10-Hour Rate",
          startDate: sDate,
          endDate: eDate,
          pickupTime: pTime,
          returnTime: rTime,
        };
      }

      const totalHours = Math.round(((endMs - startMs) / 3_600_000) * 100) / 100;
      const breakdown = getRateBreakdown(totalHours, {
        price_10_hours: Number(car.price_10_hours ?? 0),
        price_12_hours: Number(car.price_12_hours ?? 0),
        price_24_hours: Number(car.price_24_hours ?? 0),
        ext_price_1_6: Number(car.ext_price_1_6 ?? 0),
        ext_price_7_10: Number(car.ext_price_7_10 ?? 0),
        ext_price_11_12: Number(car.ext_price_11_12 ?? 0),
        ext_price_13_24: Number(car.ext_price_13_24 ?? 0),
      });

      return {
        hours: totalHours,
        calculatedPrice: breakdown.total_price,
        rateType: breakdown.rate_type,
        startDate: sDate,
        endDate: eDate,
        pickupTime: pTime,
        returnTime: rTime,
      };
    }, [pickupDatetime, returnDatetime, car]);

  // Calendar overlap check
  const hasDateOverlap = React.useMemo(() => {
    if (!startDate || !endDate) return false;
    return blockedRanges.some((r) => r.start <= endDate && r.end >= startDate);
  }, [startDate, endDate, blockedRanges]);

  const handleConfirmBookingClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!canProceedWithBooking) {
      setFormError(
        !userLoggedIn
          ? "Please sign in with an approved InstaCar account to submit a booking."
          : "Your account must be verified and approved by InstaCar before you can book.",
      );
      return;
    }

    if (hours <= 0) {
      setFormError("Return date and time must be later than the pick-up date and time.");
      return;
    }

    if (hasDateOverlap) {
      setFormError("Selected dates overlap with an existing booking or maintenance schedule.");
      return;
    }

    if (!proofOfPaymentFile) {
      setFormError("Please upload your Proof of Downpayment before confirming your booking.");
      return;
    }

    if (!agreedToTerms) {
      setFormError(
        "Please check the Customer Agreement confirmation checkbox before confirming your booking.",
      );
      return;
    }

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
    try {
      localStorage.removeItem(CUSTOMER_DRAFT_KEY);
    } catch {}
    formRef.current?.requestSubmit();
  };

  const AccountGateBanner = () => {
    if (!userLoggedIn) {
      return (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-4.5 text-amber-700 dark:text-[#ffcc00] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-extrabold text-foreground text-sm">
                Sign In with an Approved Account Required
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Only logged-in customers with a <strong>VERIFIED / APPROVED</strong> InstaCar
                account can proceed with online vehicle booking.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffcc00] px-3.5 py-2 text-xs font-black text-black hover:bg-[#ffd633] transition"
            >
              <LogIn className="size-3.5" />
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold text-foreground hover:border-[#ffcc00] transition"
            >
              <UserPlus className="size-3.5" />
              Create Account
            </Link>
          </div>
        </div>
      );
    }

    if (isCheckingAccount) {
      return (
        <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          Checking your account verification status...
        </div>
      );
    }

    if (isAccountUnapproved) {
      const isRejected = savedDocs.accountStatus === "REJECTED";
      return (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs space-y-2">
          <p className="font-extrabold text-amber-900 dark:text-[#ffcc00] flex items-center gap-1.5 text-sm">
            <AlertCircle className="size-4 shrink-0" />
            {isRejected ? "Account Verification Action Required" : "Account Pending Verification"}
          </p>
          <p className="text-foreground/90 leading-relaxed">
            {isRejected
              ? "Your verification documents require replacement before you can book a vehicle."
              : "Your account registration and verification documents are currently pending review by InstaCar. You cannot book a vehicle until your account is verified/approved."}
          </p>
          {isRejected && savedDocs.verificationRemarks ? (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              Remarks: {savedDocs.verificationRemarks}
            </p>
          ) : null}
          <p className="text-foreground/90 leading-relaxed">
            For faster verification, please contact us:{" "}
            <strong>0991 590 7335 / 0917 554 0394</strong>.
          </p>
          <Link
            href="/user/profile?tab=documents"
            className="inline-flex items-center gap-1 font-extrabold text-amber-800 dark:text-[#ffcc00] underline"
          >
            Manage / Check My Documents →
          </Link>
        </div>
      );
    }

    return null;
  };

  return (
    <>
      {/* Trigger: Click starts Step 1 (Vehicle Details, Summary & Terms Acceptance) */}
      {trigger ? (
        <div
          onClick={handleStartBooking}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleStartBooking();
            }
          }}
          className="cursor-pointer"
        >
          {trigger}
        </div>
      ) : (
        <Button
          type="button"
          onClick={handleStartBooking}
          className="w-full gap-2 rounded-xl bg-[#ffcc00] py-2.5 font-bold text-black transition hover:bg-[#ffd633]"
        >
          <CheckCircle2 className="size-4" />
          Book Now
        </Button>
      )}

      {/* STEP 1: VEHICLE DETAILS, APPLICABLE RATE SUMMARY & TERMS ACCEPTANCE */}
      {flowStep === "agreement" ? (
      <Dialog
        open
        onOpenChange={(isOpen) => !isOpen && handleCloseAll()}
      >
        <DialogContent className="flex flex-col max-h-[92vh] w-[95vw] max-w-2xl sm:max-w-3xl overflow-hidden p-0 border-border bg-card text-card-foreground sm:rounded-2xl shadow-2xl">
          <DialogHeader className="border-b border-border/80 px-5 sm:px-6 py-4 bg-card shrink-0 pr-12 text-left">
            <DialogTitle className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold text-foreground">
              <FileCheck className="size-5 text-[#ffcc00]" />
              Review Vehicle, Rates &amp; Terms
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground font-medium">
              Step 1 of 2 — Review selected vehicle details, applicable rental rate, and accept
              InstaCar&apos;s Terms &amp; Conditions before continuing.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
            {/* Account Gate (if not logged in or not verified/approved) */}
            <AccountGateBanner />

            {/* Selected Vehicle Photo, Specs, Features & Rate Cards */}
            <div className="rounded-2xl border border-border/80 bg-muted/20 overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-5">
                <div className="relative aspect-[16/10] sm:aspect-auto sm:col-span-2 bg-black/70 overflow-hidden">
                  <CarImage
                    src={primaryCarPhoto}
                    alt={carName}
                    width={480}
                    height={300}
                    className="size-full object-cover"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white border border-white/20">
                    {car.type || "Standard"}
                  </span>
                </div>

                <div className="sm:col-span-3 p-3.5 sm:p-4 space-y-3">
                  <div>
                    <h3 className="text-base font-black text-foreground leading-tight">
                      {carName}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card px-2 py-0.5 font-semibold text-foreground">
                        <Gauge className="size-3 text-[#ffcc00]" />
                        {car.transmission || "Automatic"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card px-2 py-0.5 font-semibold text-foreground">
                        <Users className="size-3 text-[#ffcc00]" />
                        {car.capacity || 5} Seats
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-card px-2 py-0.5 font-semibold text-foreground">
                        <Fuel className="size-3 text-[#ffcc00]" />
                        {car.fuel_type || "Gasoline"}
                      </span>
                    </div>
                  </div>

                  {/* Included Vehicle Features Grid */}
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Included Vehicle Features
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold text-foreground">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card px-2 py-1">
                        <Snowflake className="size-3 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                        <span>Aircon</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card px-2 py-1">
                        <Bluetooth className="size-3 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                        <span>Bluetooth / CarPlay</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card px-2 py-1">
                        <Camera className="size-3 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                        <span>HD Backup Camera</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-card px-2 py-1">
                        <Gauge className="size-3 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                        <span>Unlimited Miles</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 10H / 12H / 24H Rate Cards */}
              <div className="grid grid-cols-3 gap-2 border-t border-border/70 bg-card/60 p-3">
                <div className="rounded-xl border border-border/70 bg-card px-2.5 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    10H Rate
                  </span>
                  <span className="text-xs sm:text-sm font-black text-foreground">
                    {formatPeso(car.price_10_hours)}
                  </span>
                </div>
                <div className="rounded-xl border border-border/70 bg-card px-2.5 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    12H Rate
                  </span>
                  <span className="text-xs sm:text-sm font-black text-foreground">
                    {formatPeso(car.price_12_hours)}
                  </span>
                </div>
                <div className="rounded-xl border border-[#ffcc00]/60 bg-[#ffcc00]/10 px-2.5 py-2 text-center">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#b38a00] dark:text-[#ffcc00]">
                    24H Rate
                  </span>
                  <span className="text-xs sm:text-sm font-black text-[#b38a00] dark:text-[#ffcc00]">
                    {formatPeso(car.price_24_hours)}
                  </span>
                </div>
              </div>
            </div>

            {/* Booking & Rate Summary */}
            <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-extrabold uppercase tracking-wider text-muted-foreground">
                <Clock className="size-3.5 text-[#ffcc00]" />
                <span>Booking &amp; Rate Summary</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Pick-up:</span>
                  <span className="font-semibold text-foreground text-right">
                    {startDate ? `${formatDate(startDate)} • ${formatTime(pickupTime)}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Return:</span>
                  <span className="font-semibold text-foreground text-right">
                    {endDate ? `${formatDate(endDate)} • ${formatTime(returnTime)}` : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Duration:</span>
                  <span className="font-bold text-foreground">
                    {hours > 0 ? `${hours.toFixed(1)} Hours` : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Applicable Rate:</span>
                  <span className="font-bold text-foreground text-right">{rateType}</span>
                </div>
              </div>
              <div className="pt-1.5 border-t border-border/60 flex items-center justify-between">
                <span className="font-extrabold text-foreground">Estimated Total:</span>
                <span className="text-base font-black text-[#b38a00] dark:text-[#ffcc00]">
                  {formatPeso(calculatedPrice)}
                </span>
              </div>
            </div>

            {/* Terms & Conditions */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Terms and Conditions"
              className="max-h-56 sm:max-h-64 overflow-y-auto overflow-x-hidden p-4 sm:p-5 rounded-xl border border-border/70 bg-muted/20 text-xs sm:text-[13px] leading-relaxed text-foreground/90 font-sans shadow-inner selection:bg-[#ffcc00] selection:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffcc00] [scrollbar-color:#52525b_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-neutral-600 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-neutral-500"
            >
              <CleanAgreementContent content={agreementHtml || OFFICIAL_RENTAL_AGREEMENT} />
            </div>
          </div>

          <div className="border-t border-border/80 px-5 sm:px-6 py-4 bg-card shrink-0 space-y-3">
            <label
              htmlFor="step1_agree_terms_cb"
              className="flex items-start gap-2.5 cursor-pointer text-xs font-bold text-foreground"
            >
              <input
                id="step1_agree_terms_cb"
                type="checkbox"
                checked={step1TermsAccepted}
                onChange={(e) => setStep1TermsAccepted(e.target.checked)}
                className="mt-0.5 size-4 rounded border-border text-[#ffcc00] focus:ring-[#ffcc00]"
              />
              <span>I Agree / Accept Terms &amp; Conditions</span>
            </label>

            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={handleCloseAll}
                className="text-xs font-bold text-muted-foreground hover:text-foreground transition-colors"
              >
                Decline &amp; Cancel
              </Button>
              <Button
                type="button"
                disabled={!step1TermsAccepted || !canProceedWithBooking}
                onClick={() => {
                  if (!step1TermsAccepted || !canProceedWithBooking) return;
                  setFlowStep("idle");
                  setTimeout(() => {
                    setFlowStep("form");
                  }, 150);
                }}
                className="h-10 px-5 rounded-xl bg-[#ffcc00] font-black text-xs sm:text-sm text-black shadow-md hover:bg-[#ffd633] transition-all disabled:opacity-50"
              >
                Reserve Now →
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      ) : null}

      {/* STEP 2: BOOK YOUR RENTAL — SUMMARY AT TOP, DATES, PICK-UP & DELIVERY, DOWNPAYMENT */}
      {flowStep === "form" ? (
      <Dialog open onOpenChange={(isOpen) => !isOpen && handleCloseAll()}>
        <DialogContent className="max-h-[92vh] w-[95vw] sm:max-w-2xl md:max-w-3xl overflow-y-auto border-border bg-card p-5 sm:p-7 text-card-foreground sm:rounded-2xl">
          <DialogHeader className="border-b border-border/80 pb-4 pr-8">
            <DialogTitle className="text-lg font-black tracking-tight text-foreground">
              Book Your Rental
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Step 2 of 2 — Review your booking summary, adjust dates/times if needed, and upload
              your Proof of Downpayment.
            </DialogDescription>
          </DialogHeader>

          <form
            ref={formRef}
            action={createBookingAction}
            onSubmit={(e) => {
              if (isSubmitting) {
                e.preventDefault();
                return;
              }
              if (!canProceedWithBooking || hours <= 0 || hasDateOverlap || !proofOfPaymentFile || !agreedToTerms) {
                e.preventDefault();
                return;
              }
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
              setIsSubmitting(true);
              try {
                localStorage.removeItem(CUSTOMER_DRAFT_KEY);
              } catch {}
            }}
            className="space-y-6 pt-2"
          >
            <input type="hidden" name="car_id" value={car.id} />
            <input type="hidden" name="start_date" value={startDate} />
            <input type="hidden" name="end_date" value={endDate} />
            <input type="hidden" name="pickup_time" value={pickupTime} />
            <input type="hidden" name="return_time" value={returnTime} />
            <input type="hidden" name="fulfillment_type" value="pickup" />
            <input type="hidden" name="delivery_address" value={branchAddress} />
            <input type="hidden" name="return_delivery_address" value={branchAddress} />
            <input type="hidden" name="agree_terms" value={agreedToTerms ? "1" : ""} />
            {savedDocs.primaryIdUrl ? (
              <input type="hidden" name="existing_primary_id" value={savedDocs.primaryIdUrl} />
            ) : null}
            {savedDocs.secondaryIdUrl ? (
              <input type="hidden" name="existing_secondary_id" value={savedDocs.secondaryIdUrl} />
            ) : null}
            {savedDocs.proofBillingUrl ? (
              <input type="hidden" name="existing_proof_of_billing" value={savedDocs.proofBillingUrl} />
            ) : null}

            {/* Account Gate if accessed without approved account */}
            <AccountGateBanner />

            {/* 1. BOOKING SUMMARY AT TOP OF STEP 2 */}
            <div className="rounded-2xl border border-border bg-muted/20 p-4 space-y-3 text-xs">
              <div className="flex items-center gap-3 pb-2.5 border-b border-border/70">
                <div className="w-20 h-14 rounded-xl overflow-hidden border border-border/70 bg-black/70 shrink-0">
                  <CarImage
                    src={primaryCarPhoto}
                    alt={carName}
                    width={160}
                    height={112}
                    className="size-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                    Booking Summary
                  </p>
                  <p className="text-sm font-black text-foreground truncate">{carName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {car.type || "Standard"} • {car.capacity || 5} Seats •{" "}
                    {car.transmission || "Automatic"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Pick-up Date &amp; Time:</span>
                  <span className="font-bold text-foreground text-right">
                    {startDate ? `${formatDate(startDate)} • ${formatTime(pickupTime)}` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Return Date &amp; Time:</span>
                  <span className="font-bold text-foreground text-right">
                    {endDate ? `${formatDate(endDate)} • ${formatTime(returnTime)}` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Total Rental Duration:</span>
                  <span className="font-bold text-foreground">
                    {hours > 0 ? `${hours.toFixed(1)} Hours` : "0.0 Hours"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Applicable Rental Rate:</span>
                  <span className="font-bold text-foreground text-right">{rateType}</span>
                </div>
              </div>

              <div className="border-t border-border/80 pt-2 flex items-center justify-between">
                <span className="text-sm font-extrabold text-foreground">
                  Total Rental Amount:
                </span>
                <span className="text-xl font-black text-[#b38a00] dark:text-[#ffcc00]">
                  {formatPeso(calculatedPrice)}
                </span>
              </div>
            </div>

            {/* 2. PICK-UP & RETURN DATE/TIME INPUTS + COLLAPSIBLE AVAILABILITY CALENDAR */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="pickup_date" className="text-xs font-bold text-foreground">
                    Pick-up Date
                  </Label>
                  <div className="mt-1">
                    <DatePicker
                      id="pickup_date"
                      name="pickup_date"
                      value={startDate}
                      onChange={(d) => {
                        const t = pickupTime || getCurrentTime24();
                        setPickupDatetime(`${d}T${t}`);
                      }}
                      placeholder="Select pick-up date"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="pickup_time" className="text-xs font-bold text-foreground">
                    Pick-up Time
                  </Label>
                  <div className="mt-1">
                    <TimePicker
                      id="pickup_time"
                      value={pickupTime}
                      onChange={(newTime) => {
                        const d = startDate || new Date().toISOString().slice(0, 10);
                        setPickupDatetime(`${d}T${newTime}`);
                      }}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="return_date" className="text-xs font-bold text-foreground">
                    Return Date
                  </Label>
                  <div className="mt-1">
                    <DatePicker
                      id="return_date"
                      name="return_date"
                      value={endDate}
                      minDate={startDate}
                      onChange={(d) => {
                        const t = returnTime || getCurrentTime24();
                        setReturnDatetime(`${d}T${t}`);
                      }}
                      placeholder="Select return date"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="return_time" className="text-xs font-bold text-foreground">
                    Return Time
                  </Label>
                  <div className="mt-1">
                    <TimePicker
                      id="return_time"
                      value={returnTime}
                      onChange={(newTime) => {
                        const d = endDate || startDate || new Date().toISOString().slice(0, 10);
                        setReturnDatetime(`${d}T${newTime}`);
                      }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setCalendarOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2 text-xs font-bold text-foreground hover:border-[#ffcc00] transition cursor-pointer"
                >
                  <Calendar className="size-3.5 text-[#b38a00] dark:text-[#ffcc00]" />
                  <span>View Availability Calendar</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 text-muted-foreground transition-transform",
                      calendarOpen && "rotate-180",
                    )}
                  />
                </button>

                {calendarOpen ? (
                  <div className="mt-3">
                    <AvailabilityCalendar
                      startDate={startDate}
                      endDate={endDate}
                      blockedRanges={blockedRanges}
                      allowPastDates={true}
                      pastUnlocked={pastUnlocked}
                      onUnlockPast={() => setPastUnlocked(true)}
                      onSelectRange={(startDay, endDay) => {
                        const nowTime = getCurrentTime24();
                        const pTime = pickupDatetime ? pickupDatetime.slice(11, 16) : nowTime;
                        const rTime = returnDatetime ? returnDatetime.slice(11, 16) : nowTime;
                        setPickupDatetime(`${startDay}T${pTime}`);
                        setReturnDatetime(`${endDay}T${rTime}`);
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </div>

            {/* 3. PICK-UP & DELIVERY (Self Pick-up default; Delivery arranged by contacting office) */}
            <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-xs">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black text-foreground">
                <MapPin className="size-4.5 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                <span>Pick-up &amp; Delivery</span>
              </div>

              {/* Self Pick-up (FREE) */}
              <div className="space-y-1.5 pl-1">
                <p className="text-xs sm:text-sm font-extrabold text-foreground">
                  Self Pick-up (FREE)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Please pick up your vehicle at our designated InstaCar office:
                </p>
                <a
                  href={mapSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#b38a00] dark:text-[#ffcc00] underline hover:opacity-85 transition"
                >
                  <MapPin className="size-3.5 shrink-0" />
                  <span>{branchAddress}</span>
                </a>
              </div>

              <div className="border-t border-border/70" />

              {/* Vehicle Delivery (Contact Office) */}
              <div className="space-y-2.5 pl-1">
                <div className="flex items-center gap-2">
                  <Truck className="size-4.5 text-[#b38a00] dark:text-[#ffcc00] shrink-0" />
                  <p className="text-xs sm:text-sm font-extrabold text-foreground">
                    Vehicle Delivery (Additional Fee)
                  </p>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Vehicle delivery to your preferred location is available for an additional fee:
                </p>
                <ul className="space-y-1 text-xs text-foreground/90 pl-4 list-disc">
                  <li>
                    <strong>Within Iloilo City:</strong> ₱300 – ₱500 per way (during office hours).
                  </li>
                  <li>
                    <strong>Outside Iloilo City:</strong> Additional charges apply depending on the
                    location and distance.
                  </li>
                </ul>

                <div className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs">
                  <PhoneCall className="size-4 text-[#b38a00] dark:text-[#ffcc00] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-muted-foreground leading-snug">
                      For delivery arrangements and exact quotations, please contact our team before
                      confirming your booking:
                    </p>
                    <p className="text-xs sm:text-sm font-black text-[#b38a00] dark:text-[#ffcc00]">
                      <a href="tel:09915907335" className="hover:underline">
                        0991 590 7335
                      </a>
                      {" / "}
                      <a href="tel:09175540394" className="hover:underline">
                        0917 554 0394
                      </a>
                    </p>
                  </div>
                </div>

                <p className="text-[11px] italic text-muted-foreground text-center">
                  Note: Vehicle delivery is subject to availability and confirmation.
                </p>
              </div>
            </div>

            {/* 4. CAR WASHING FEE NOTICE */}
            <div className="flex items-start gap-3 rounded-2xl border border-[#ffcc00]/60 bg-[#ffcc00]/10 p-3.5 sm:p-4 text-xs">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#ffcc00]/20 text-[#b38a00] dark:text-[#ffcc00]">
                <Truck className="size-5" />
              </div>
              <div className="space-y-0.5">
                <p className="font-black text-[#b38a00] dark:text-[#ffcc00] text-xs sm:text-sm">
                  Car Washing Fee
                </p>
                <p className="text-foreground/90 leading-relaxed">
                  A <strong>₱200.00</strong> washing fee will be charged if the vehicle is returned
                  not washed.
                </p>
              </div>
            </div>

            {/* 5. PROOF OF DOWNPAYMENT ONLY (No repeat ID or Proof of Billing uploads) */}
            <div className="space-y-3">
              {savedDocs.accountApproved ? (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 flex items-center gap-3">
                  <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0 text-xs">
                    <p className="font-extrabold text-foreground">
                      Verified Account — 2 Valid IDs &amp; Proof of Billing on File
                    </p>
                    <p className="text-muted-foreground">
                      Your identity documents are already verified. Only Proof of Downpayment is
                      required to complete your booking.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2 rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1">
                    <span>Proof of Downpayment</span>
                    <span className="text-rose-500 font-black">*</span>
                  </Label>
                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#ffcc00] bg-[#ffcc00]/10 px-2.5 py-1 text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] hover:bg-[#ffcc00]/20 transition cursor-pointer"
                  >
                    <QrCode className="size-3.5" />
                    <span>Scan QR: Tap to open</span>
                  </button>
                </div>
                <FileUploadDropzone
                  name="proof_of_payment"
                  accept="image/*,.pdf"
                  maxSizeMB={5}
                  required
                  onFileSelect={(selected) => {
                    setProofOfPaymentFile(selected);
                    if (selected) setFormError(null);
                  }}
                  helperText="JPG, PNG, WEBP, or PDF receipt / screenshot (Max 5MB)"
                />
                <div className="flex items-start gap-2 rounded-xl border border-[#ffcc00]/60 bg-[#ffcc00]/10 p-3 text-[11px] text-foreground/90">
                  <AlertCircle className="size-4 text-[#b38a00] dark:text-[#ffcc00] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-[#b38a00] dark:text-[#ffcc00]">Note:</strong> A minimum
                    downpayment of at least{" "}
                    <strong className="text-[#b38a00] dark:text-[#ffcc00]">₱500.00</strong> is
                    required. The downpayment is{" "}
                    <strong className="text-[#b38a00] dark:text-[#ffcc00]">non-refundable</strong>{" "}
                    in case of cancellation or change of schedule.
                  </p>
                </div>
              </div>
            </div>

            {/* 6. CUSTOMER AGREEMENT CHECKBOX & SUBMIT */}
            <div className="space-y-4 pt-2 border-t border-border/80">
              {/* CUSTOMER AGREEMENT CHECKBOX (Section 11 exact wording) */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <FileText className="size-4 text-[#ffcc00]" />
                    <span>Customer Agreement</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReadingTermsInForm(true)}
                    className="text-xs font-bold text-[#b38a00] dark:text-[#ffcc00] hover:underline cursor-pointer"
                  >
                    View Full Agreement
                  </button>
                </div>

                <div className="flex items-start gap-2.5">
                  <input
                    id="agree_terms_cb"
                    type="checkbox"
                    required
                    checked={agreedToTerms}
                    onChange={(e) => {
                      setAgreedToTerms(e.target.checked);
                      if (e.target.checked) setFormError(null);
                    }}
                    className="mt-0.5 size-4 rounded border-border text-[#ffcc00] focus:ring-[#ffcc00]"
                  />
                  <label
                    htmlFor="agree_terms_cb"
                    className="cursor-pointer text-xs font-medium text-foreground leading-relaxed"
                  >
                    I confirm that the information and documents I provided are correct. I have read
                    and agree to InstaCar&apos;s Terms &amp; Conditions, rental policies, and
                    payment requirements.
                  </label>
                </div>
              </div>

              {hasDateOverlap && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>
                    Selected dates overlap with an existing booking or maintenance schedule. Please
                    select available green dates.
                  </span>
                </div>
              )}

              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <LoadingButton
                type="button"
                onClick={handleConfirmBookingClick}
                disabled={
                  !canProceedWithBooking ||
                  hours <= 0 ||
                  hasDateOverlap ||
                  isSubmitting
                }
                loading={isSubmitting}
                loadingText="Submitting Booking..."
                className="w-full rounded-xl bg-[#ffcc00] py-3 text-sm font-black uppercase tracking-wide text-black hover:bg-[#ffd633] transition"
              >
                Confirm Booking
              </LoadingButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      ) : null}

      {/* PAYMENT QR CODE MODAL */}
      {qrModalOpen ? (
      <Dialog open onOpenChange={setQrModalOpen}>
        <DialogContent className="max-w-xs border-border bg-card p-6 text-card-foreground sm:rounded-2xl text-center">
          <div className="flex flex-col items-center space-y-4">
            <div className="rounded-xl bg-[#ffcc00] p-2 text-black flex items-center justify-center">
              <QrCode className="size-6" />
            </div>

            <div>
              <h3 className="text-base font-extrabold text-foreground">Payment QR Code</h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Scan this QR Code using GCash / Maya / Banking app to send your downpayment.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-white p-3 shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrUrl} alt="Payment QR Code" className="size-48 object-contain" />
            </div>

            <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-400">
              Take a screenshot of your payment receipt after scanning
            </div>

            <Button
              type="button"
              variant="secondary"
              onClick={() => setQrModalOpen(false)}
              className="w-full rounded-xl font-bold"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      ) : null}

      {/* Auxiliary Reader Dialog (if user clicks 'View Full Agreement' while inside Step 2) */}
      {readingTermsInForm ? (
      <Dialog open onOpenChange={setReadingTermsInForm}>
        <DialogContent className="flex flex-col max-h-[85vh] max-w-2xl sm:max-w-3xl overflow-hidden p-0 border-border bg-card text-card-foreground sm:rounded-2xl shadow-2xl">
          <DialogHeader className="border-b border-border/80 px-6 py-4 bg-card shrink-0 pr-14 text-left">
            <DialogTitle className="flex items-center gap-2 text-base font-extrabold text-foreground">
              <FileCheck className="size-4 text-[#ffcc00]" />
              Official Car Rental Agreement
            </DialogTitle>
          </DialogHeader>
          <div
            tabIndex={0}
            role="region"
            aria-label="Terms and Conditions"
            className="flex-1 overflow-y-auto p-6 m-4 rounded-xl border border-border/70 bg-muted/20 text-xs sm:text-[13px] leading-relaxed text-foreground/90 font-sans focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffcc00] [scrollbar-color:#52525b_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-neutral-600 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-neutral-500"
          >
            <CleanAgreementContent content={agreementHtml || OFFICIAL_RENTAL_AGREEMENT} />
          </div>
          <div className="border-t border-border/80 px-6 py-3 bg-card shrink-0 flex justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReadingTermsInForm(false)}
              className="rounded-xl text-xs font-semibold"
            >
              Back to Form
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      ) : null}

      {/* PAST DATE CONFIRMATION MODAL */}
      {pastConfirmOpen ? (
      <PastDateConfirmDialog
        open
        onOpenChange={setPastConfirmOpen}
        onConfirm={() => {
          pastConfirmedRef.current = true;
          setPastConfirmOpen(false);
          setIsSubmitting(true);
          try {
            localStorage.removeItem(CUSTOMER_DRAFT_KEY);
          } catch {}
          setTimeout(() => {
            formRef.current?.requestSubmit();
          }, 50);
        }}
        title="Past Date Booking Confirmation"
        message="This booking is set in the past. Are you sure you want to proceed?"
      />
      ) : null}
    </>
  );
}
