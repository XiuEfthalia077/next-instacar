"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  XCircle,
  ZoomIn,
} from "lucide-react";

import { FileViewModal } from "@/components/common/file-view-modal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyCustomerDocumentsAction } from "@/lib/actions/users";
import {
  verificationTargetHref,
  type DashboardNotification,
} from "@/lib/notifications";
import type {
  AccountVerificationStatus,
  DocumentReviewStatus,
  UserDocumentRevision,
  UserDocumentType,
  UserRole,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type LoadedCustomerDocs = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  id_verified?: boolean | null;
  account_status?: AccountVerificationStatus | null;
  account_verification_remarks?: string | null;
  primary_id_url?: string | null;
  secondary_id_url?: string | null;
  proof_of_billing_url?: string | null;
  revisions?: UserDocumentRevision[];
  signedUrls?: Record<string, string>;
};

const DOC_SLOTS: Array<{
  type: UserDocumentType;
  label: string;
  field: "primary_id_url" | "secondary_id_url" | "proof_of_billing_url";
}> = [
  { type: "primary_id", label: "Valid ID 1", field: "primary_id_url" },
  { type: "secondary_id", label: "Valid ID 2", field: "secondary_id_url" },
  {
    type: "proof_of_billing",
    label: "Proof of Billing",
    field: "proof_of_billing_url",
  },
];

function isPdfPath(urlOrName: string | null | undefined): boolean {
  if (!urlOrName) return false;
  return urlOrName.toLowerCase().split("?")[0].endsWith(".pdf");
}

function SlotStatusPill({ status }: { status: DocumentReviewStatus | "MISSING" }) {
  if (status === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3" />
        Approved
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
        <XCircle className="size-3" />
        Rejected
      </span>
    );
  }
  if (status === "PENDING_REVIEW") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
        <Clock className="size-3" />
        Pending Review
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
      Not Uploaded
    </span>
  );
}

export function NotificationVerificationModal({
  open,
  onOpenChange,
  notification,
  role,
  onResolved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notification: DashboardNotification | null;
  role: UserRole;
  onResolved?: (notification: DashboardNotification) => void;
}) {
  const router = useRouter();
  const [fetchState, setFetchState] = useState<{
    userId: number;
    customer: LoadedCustomerDocs | null;
    error: string | null;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    fileName?: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const remarksInputRef = useRef<HTMLInputElement>(null);

  const userId = notification?.userId;
  const activeFetch = userId && fetchState?.userId === userId ? fetchState : null;
  const loading = Boolean(open && userId && !activeFetch);
  const customer = activeFetch?.customer ?? null;
  const loadError = activeFetch?.error ?? null;

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        setFetchState(null);
        setActionError(null);
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange],
  );

  useEffect(() => {
    const closeOnNav = () => handleOpenChange(false);
    window.addEventListener("instacar:close-modals", closeOnNav);
    return () => window.removeEventListener("instacar:close-modals", closeOnNav);
  }, [handleOpenChange]);

  useEffect(() => {
    if (!open || !userId) return;

    const controller = new AbortController();

    fetch(`/api/admin/users/${userId}/documents`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as {
          customer?: LoadedCustomerDocs;
          error?: string;
        };
        if (!res.ok || !body.customer) {
          throw new Error(body.error || "Failed to load customer verification details.");
        }
        setFetchState({ userId, customer: body.customer, error: null });
        setActionError(null);
        setRemarks(body.customer.account_verification_remarks ?? "");
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setFetchState({
          userId,
          customer: null,
          error:
            err instanceof Error
              ? err.message
              : "Unable to load customer documents.",
        });
        setActionError(null);
        setRemarks("");
      });

    return () => controller.abort();
  }, [open, userId]);

  const displayName =
    customer?.name || notification?.customerName || "Customer";
  const displayEmail = customer?.email || notification?.customerEmail || "—";
  const displayPhone = customer?.phone?.trim() || "No phone provided";

  const isVerified =
    customer?.account_status === "APPROVED" || Boolean(customer?.id_verified);
  const isRejected = customer?.account_status === "REJECTED";
  const hasAnyDoc = Boolean(
    customer?.primary_id_url ||
      customer?.secondary_id_url ||
      customer?.proof_of_billing_url,
  );
  const hasAllThreeDocs = Boolean(
    customer?.primary_id_url &&
      customer?.secondary_id_url &&
      customer?.proof_of_billing_url,
  );

  const revisions = customer?.revisions ?? [];
  const signedUrls = customer?.signedUrls ?? {};

  const slotStates = DOC_SLOTS.map((slot) => {
    const docRevs = revisions
      .filter((r) => r.doc_type === slot.type)
      .sort((a, b) => b.version - a.version);
    const current = docRevs.find((r) => r.is_current) ?? docRevs[0] ?? null;
    const legacyUrl = customer?.[slot.field] ?? null;
    const filePath = current?.file_path || legacyUrl || null;
    const viewUrl = filePath ? signedUrls[filePath] ?? null : null;
    const fileName =
      current?.file_name ||
      (legacyUrl ? legacyUrl.split("/").pop() ?? null : null);
    const effectiveStatus: DocumentReviewStatus | "MISSING" = current
      ? current.status
      : legacyUrl
        ? isVerified
          ? "APPROVED"
          : "PENDING_REVIEW"
        : "MISSING";

    return {
      ...slot,
      current,
      filePath,
      viewUrl,
      fileName,
      effectiveStatus,
    };
  });

  const queueHref = verificationTargetHref(
    role,
    customer?.email ?? notification?.customerEmail ?? undefined,
  );
  const queueLinkLabel =
    role === "staff" ? "Open in Customers Page" : "Open in Users Page";

  const handleDecision = (decision: "APPROVED" | "REJECTED") => {
    if (!notification || !userId) return;
    setActionError(null);

    if (decision === "REJECTED" && !remarks.trim()) {
      setActionError(
        "Please enter rejection remarks so the customer knows what to update.",
      );
      remarksInputRef.current?.focus();
      return;
    }

    startTransition(async () => {
      const result = await verifyCustomerDocumentsAction({
        userId,
        decision,
        remarks: decision === "REJECTED" ? remarks.trim() : null,
      });

      if (!result.ok) {
        setActionError(result.error);
        return;
      }

      onResolved?.(notification);
      window.dispatchEvent(
        new CustomEvent("instacar:urgent-notification-resolved", {
          detail: { userId, id: notification.id },
        }),
      );
      handleOpenChange(false);
      router.refresh();
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="rounded-2xl p-5 sm:p-6 sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-border/70 pb-3 pr-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <ShieldCheck className="size-5 text-[#ffcc00] shrink-0" />
                  <span>Customer Account Verification</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Review submitted identification documents and verify or reject this account.
                </DialogDescription>
              </div>

              {customer && (
                <span
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-black uppercase tracking-wider",
                    isVerified
                      ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      : isRejected
                        ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                        : hasAnyDoc
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          : "bg-muted text-muted-foreground",
                  )}
                >
                  {isVerified
                    ? "VERIFIED / APPROVED"
                    : isRejected
                      ? "REJECTED"
                      : hasAnyDoc
                        ? "PENDING VERIFICATION"
                        : "NO DOCS ON FILE"}
                </span>
              )}
            </div>
          </DialogHeader>

          {/* Customer Profile Summary */}
          <div className="rounded-xl border border-border bg-muted/30 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <UserRound className="size-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Customer
                </p>
                <p className="font-bold text-foreground truncate" title={displayName}>
                  {displayName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Mail className="size-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Email
                </p>
                <p className="font-semibold text-foreground truncate" title={displayEmail}>
                  {displayEmail}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <Phone className="size-4 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Phone
                </p>
                <p className="font-semibold text-foreground truncate" title={displayPhone}>
                  {displayPhone}
                </p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="size-6 animate-spin text-[#ffcc00]" />
              <p className="mt-2.5 text-xs font-semibold text-muted-foreground">
                Loading verification documents…
              </p>
            </div>
          ) : loadError ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="size-4 shrink-0" />
                {loadError}
              </p>
              <Link
                href={queueHref}
                onClick={() => handleOpenChange(false)}
                className="inline-flex items-center gap-1 font-bold underline"
              >
                {queueLinkLabel}
                <ExternalLink className="size-3" />
              </Link>
            </div>
          ) : (
            <>
              {isRejected && customer?.account_verification_remarks ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs">
                  <p className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Previous Rejection Remarks
                  </p>
                  <p className="mt-0.5 text-foreground">
                    {customer.account_verification_remarks}
                  </p>
                </div>
              ) : null}

              {/* 3 Document Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {slotStates.map((slot) => {
                  const isPdf = isPdfPath(slot.fileName || slot.viewUrl);
                  return (
                    <div
                      key={slot.type}
                      className={cn(
                        "flex flex-col justify-between rounded-xl border bg-card p-3 space-y-2.5",
                        slot.effectiveStatus === "REJECTED"
                          ? "border-rose-500/50"
                          : "border-border",
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <span className="text-xs font-bold text-foreground leading-tight">
                            {slot.label}
                          </span>
                        </div>
                        <SlotStatusPill status={slot.effectiveStatus} />
                      </div>

                      {slot.viewUrl ? (
                        <div className="space-y-2">
                          {isPdf ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${displayName} — ${slot.label}`,
                                  url: slot.viewUrl!,
                                  fileName: slot.fileName ?? undefined,
                                })
                              }
                              className="group relative flex h-28 w-full flex-col items-center justify-center rounded-lg border border-border bg-muted/40 p-2 text-center hover:border-[#ffcc00] transition cursor-pointer"
                            >
                              <FileText className="size-8 text-rose-500" />
                              <span className="mt-1.5 text-[11px] font-bold text-foreground truncate max-w-full px-1">
                                {slot.fileName || "PDF Document"}
                              </span>
                              <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#8a6a00] dark:text-[#ffcc00]">
                                <ZoomIn className="size-3" />
                                Click to preview
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${displayName} — ${slot.label}`,
                                  url: slot.viewUrl!,
                                  fileName: slot.fileName ?? undefined,
                                })
                              }
                              className="group relative block h-28 w-full overflow-hidden rounded-lg border border-border bg-black/5 hover:border-[#ffcc00] transition cursor-pointer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={slot.viewUrl}
                                alt={`${displayName} ${slot.label}`}
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-1 text-[10px] font-bold text-white opacity-90 group-hover:opacity-100">
                                <ZoomIn className="size-3" />
                                Zoom / View
                              </span>
                            </button>
                          )}

                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${displayName} — ${slot.label}`,
                                  url: slot.viewUrl!,
                                  fileName: slot.fileName ?? undefined,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-[#ffcc00] px-2.5 py-1 text-[11px] font-black text-black hover:bg-[#ffd633] transition cursor-pointer"
                            >
                              <ZoomIn className="size-3" />
                              View
                            </button>
                            <a
                              href={slot.viewUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition"
                            >
                              <ExternalLink className="size-3" />
                              Open
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-2 text-center text-[11px] text-muted-foreground">
                          {slot.filePath
                            ? "Preview unavailable"
                            : "Not uploaded yet"}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Remarks + Validation Notice */}
              <div className="space-y-2 border-t border-border/70 pt-3">
                {!hasAllThreeDocs && !isVerified ? (
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertCircle className="size-3.5 shrink-0" />
                    All 3 required documents (Valid ID 1, Valid ID 2, Proof of Billing) must be uploaded before approving.
                  </p>
                ) : null}

                <div>
                  <Label
                    htmlFor="notif-verify-remarks"
                    className="mb-1 block text-xs font-bold"
                  >
                    Remarks{" "}
                    <span className="font-normal text-muted-foreground">
                      (required when rejecting; emailed to customer)
                    </span>
                  </Label>
                  <Input
                    ref={remarksInputRef}
                    id="notif-verify-remarks"
                    type="text"
                    value={remarks}
                    onChange={(e) => {
                      setRemarks(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                    placeholder="e.g. Valid ID 2 is blurry — please upload a clearer photo"
                    disabled={isPending}
                    className="h-9 rounded-lg text-xs"
                  />
                </div>

                {actionError ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5"
                  >
                    <AlertCircle className="size-3.5 shrink-0" />
                    {actionError}
                  </p>
                ) : null}
              </div>

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/70 pt-3">
                <Link
                  href={queueHref}
                  onClick={() => handleOpenChange(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8a6a00] hover:underline dark:text-[#ffcc00]"
                >
                  <span>{queueLinkLabel}</span>
                  <ExternalLink className="size-3.5" />
                </Link>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleOpenChange(false)}
                    className="h-9 rounded-xl text-xs font-semibold"
                  >
                    Close
                  </Button>

                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isPending}
                    onClick={() => handleDecision("REJECTED")}
                    className="h-9 rounded-xl text-xs font-bold"
                  >
                    {isPending ? (
                      <Loader2 className="size-3.5 mr-1 animate-spin" />
                    ) : (
                      <XCircle className="size-3.5 mr-1" />
                    )}
                    Reject
                  </Button>

                  <Button
                    type="button"
                    disabled={isPending || !hasAllThreeDocs || isVerified}
                    onClick={() => handleDecision("APPROVED")}
                    className="h-9 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 text-xs font-black disabled:opacity-50"
                  >
                    {isPending ? (
                      <Loader2 className="size-3.5 mr-1 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-3.5 mr-1" />
                    )}
                    {isVerified ? "Already Verified" : "Approve / Verify Account"}
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <FileViewModal
        open={Boolean(previewDoc)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPreviewDoc(null);
        }}
        title={previewDoc?.title ?? "Document Preview"}
        fileUrl={previewDoc?.url ?? null}
        fileName={previewDoc?.fileName}
      />
    </>
  );
}
