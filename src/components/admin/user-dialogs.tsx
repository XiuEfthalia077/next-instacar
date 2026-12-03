"use client";

import { useId, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  History,
  Pencil,
  ShieldCheck,
  Trash,
  UserPlus,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FileViewModal } from "@/components/common/file-view-modal";
import { LoadingButton } from "@/components/common/loading-button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  deleteUserAction,
  reviewUserDocumentAction,
  saveUserAction,
  toggleUserVerificationAction,
} from "@/lib/actions/users";
import type {
  AccountVerificationStatus,
  DocumentReviewStatus,
  UserDocumentRevision,
  UserDocumentType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Add / edit / delete dialogs for the admin user directory.
 *
 * The legacy page (`car-rental/pages/admin/users.php`) rendered a Bootstrap
 * modal per user and posted to `process/user_actions.php`; the same fields,
 * labels and copy are kept here with the shadcn dialog primitives.
 */

export type BranchOption = { id: number; name: string };

export type UserFormValues = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  branchId: number | null;
};

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function PasswordField({
  required = false,
  placeholder,
  hint,
}: {
  required?: boolean;
  placeholder: string;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <Label htmlFor={inputId} className="text-xs font-bold">
          Password
        </Label>
        {hint ? (
          <span className="text-[0.72rem] font-normal text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </div>

      <div className="relative">
        <Input
          id={inputId}
          type={visible ? "text" : "password"}
          name="password"
          required={required}
          placeholder={placeholder}
          autoComplete="new-password"
          className="rounded-lg pr-10"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function BranchField({
  branches,
  defaultValue,
}: {
  branches: BranchOption[];
  defaultValue?: number | null;
}) {
  const [value, setValue] = useState(
    defaultValue ? String(defaultValue) : "none",
  );
  const selectId = useId();

  return (
    <div>
      <Label htmlFor={selectId} className="mb-1 block text-xs font-bold">
        Branch
      </Label>
      <input
        type="hidden"
        name="branch_id"
        value={value === "none" ? "" : value}
      />
      <Select value={value} onValueChange={setValue}>
        <SelectTrigger id={selectId} className="w-full rounded-lg">
          <SelectValue placeholder="— No Branch —" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">— No Branch —</SelectItem>
          {branches.map((branch) => (
            <SelectItem key={branch.id} value={String(branch.id)}>
              {branch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function AddUserDialog({
  role,
  branches,
}: {
  role: string;
  branches: BranchOption[];
}) {
  const roleLabel = capitalize(role);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" className="gap-2 font-bold">
          <UserPlus className="size-4" />
          Add New {roleLabel}
        </Button>
      </DialogTrigger>

      <DialogContent className="rounded-2xl p-6 sm:p-8 sm:max-w-lg">
        <DialogHeader className="border-b border-border/70 pb-3 pr-8">
          <DialogTitle className="text-lg font-bold">
            New {roleLabel}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Create a new {role} account.
          </DialogDescription>
        </DialogHeader>

        <form action={saveUserAction} className="space-y-4">
          <input type="hidden" name="role" value={role} />

          <div>
            <Label htmlFor="new-user-name" className="mb-1 block text-xs font-bold">
              Full Name
            </Label>
            <Input
              id="new-user-name"
              type="text"
              name="name"
              placeholder="John Doe"
              required
              className="rounded-lg"
            />
          </div>

          <div>
            <Label htmlFor="new-user-email" className="mb-1 block text-xs font-bold">
              Email Address
            </Label>
            <Input
              id="new-user-email"
              type="email"
              name="email"
              placeholder="name@example.com"
              required
              className="rounded-lg"
            />
          </div>

          <PasswordField required placeholder="••••••••" />

          <div>
            <Label htmlFor="new-user-phone" className="mb-1 block text-xs font-bold">
              Phone Number
            </Label>
            <Input
              id="new-user-phone"
              type="text"
              name="phone"
              placeholder="09123456789"
              className="rounded-lg"
            />
          </div>

          <BranchField branches={branches} />

          <DialogFooter className="gap-2 border-t border-border pt-4">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                className="rounded-lg px-4 font-semibold"
              >
                Close
              </Button>
            </DialogClose>
            <LoadingButton type="submit" loadingText="Saving..." className="rounded-lg px-4 font-bold">
              Save Account
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditUserDialog({
  role,
  user,
  branches,
  trigger,
}: {
  role: string;
  user: UserFormValues;
  branches: BranchOption[];
  trigger?: React.ReactNode;
}) {
  const roleLabel = capitalize(role);

  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg border-border bg-slate-100 px-3 font-semibold text-slate-700 hover:bg-slate-200 dark:bg-muted dark:text-foreground dark:hover:bg-muted/80"
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="rounded-2xl p-6 sm:p-8 sm:max-w-lg">
        <DialogHeader className="border-b border-border/70 pb-3 pr-8">
          <DialogTitle className="text-lg font-bold">
            Edit {roleLabel}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Update the account details of {user.name}.
          </DialogDescription>
        </DialogHeader>

        <form action={saveUserAction} className="space-y-4">
          <input type="hidden" name="id" value={user.id} />
          <input type="hidden" name="role" value={role} />

          <div>
            <Label htmlFor={`edit-user-name-${user.id}`} className="mb-1 block text-xs font-bold">
              Full Name
            </Label>
            <Input
              id={`edit-user-name-${user.id}`}
              type="text"
              name="name"
              defaultValue={user.name}
              required
              className="rounded-lg"
            />
          </div>

          <div>
            <Label htmlFor={`edit-user-email-${user.id}`} className="mb-1 block text-xs font-bold">
              Email Address
            </Label>
            <Input
              id={`edit-user-email-${user.id}`}
              type="email"
              name="email"
              defaultValue={user.email}
              required
              className="rounded-lg"
            />
          </div>

          <div>
            <Label htmlFor={`edit-user-phone-${user.id}`} className="mb-1 block text-xs font-bold">
              Phone Number
            </Label>
            <Input
              id={`edit-user-phone-${user.id}`}
              type="text"
              name="phone"
              defaultValue={user.phone ?? ""}
              className="rounded-lg"
            />
          </div>

          <PasswordField
            placeholder="New password (optional)"
            hint="Leave blank to keep current"
          />

          <BranchField branches={branches} defaultValue={user.branchId} />

          <DialogFooter className="gap-2 border-t border-border pt-4">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                className="rounded-lg px-4 font-semibold"
              >
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton type="submit" loadingText="Updating..." className="rounded-lg px-4 font-bold">
              Update Account
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteUserDialog({
  role,
  user,
  trigger,
}: {
  role: string;
  user: { id: number; name: string };
  trigger?: React.ReactNode;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={cn(
              "rounded-lg border-rose-200 px-3 font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700",
              "dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40",
            )}
          >
            <Trash className="size-3.5" />
            Delete
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="rounded-2xl p-6 sm:p-8 sm:max-w-md">
        <DialogHeader className="border-b border-border/70 pb-3 pr-8">
          <DialogTitle className="text-lg font-bold">Delete user?</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete this user?{" "}
            <span className="font-semibold text-foreground">{user.name}</span>{" "}
            will lose access to the portal.
          </DialogDescription>
        </DialogHeader>

        <form action={deleteUserAction}>
          <input type="hidden" name="id" value={user.id} />
          <input type="hidden" name="role" value={role} />

          <DialogFooter className="gap-2">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                className="rounded-lg px-4 font-semibold"
              >
                Cancel
              </Button>
            </DialogClose>
            <LoadingButton
              type="submit"
              variant="destructive"
              loadingText="Deleting..."
              className="rounded-lg px-4 font-bold"
            >
              Delete
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* View Customer Documents & Verification Dialog                     */
/* ------------------------------------------------------------------ */

export type CustomerDocProfile = {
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

function formatDocDate(iso: string | null | undefined): string {
  if (!iso) return "On file";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function DocStatusBadge({ status }: { status: DocumentReviewStatus | "MISSING" }) {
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
        Rejected / For Replacement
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

export function ViewCustomerDocumentsDialog({
  customer,
  returnTo,
}: {
  customer: CustomerDocProfile;
  returnTo?: string;
}) {
  const [open, setOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    url: string;
    fileName?: string;
  } | null>(null);

  const isVerified =
    customer.account_status === "APPROVED" || Boolean(customer.id_verified);
  const isRejectedAccount = customer.account_status === "REJECTED";
  const hasAnyDoc = Boolean(
    customer.primary_id_url ||
      customer.secondary_id_url ||
      customer.proof_of_billing_url,
  );
  const revisions = customer.revisions ?? [];
  const signedUrls = customer.signedUrls ?? {};

  const docSlots: Array<{
    type: UserDocumentType;
    label: string;
    legacyUrl?: string | null;
  }> = [
    {
      type: "primary_id",
      label: "Valid ID 1 (Primary ID / Driver's License)",
      legacyUrl: customer.primary_id_url,
    },
    {
      type: "secondary_id",
      label: "Valid ID 2 (Secondary Government ID)",
      legacyUrl: customer.secondary_id_url,
    },
    {
      type: "proof_of_billing",
      label: "Proof of Billing",
      legacyUrl: customer.proof_of_billing_url,
    },
  ];

  const slotStates = docSlots.map((slot) => {
    const docRevs = revisions
      .filter((r) => r.doc_type === slot.type)
      .sort((a, b) => b.version - a.version);
    const current = docRevs.find((r) => r.is_current) ?? null;
    const history = current ? docRevs.filter((r) => r.id !== current.id) : docRevs;
    const effectiveStatus: DocumentReviewStatus | "MISSING" = current
      ? current.status
      : slot.legacyUrl
        ? isVerified
          ? "APPROVED"
          : "PENDING_REVIEW"
        : "MISSING";
    const filePath = current?.file_path || slot.legacyUrl || null;
    const viewUrl = filePath ? signedUrls[filePath] ?? null : null;
    const fileName =
      current?.file_name || (slot.legacyUrl ? slot.legacyUrl.split("/").pop() : null);

    return {
      ...slot,
      current,
      history,
      effectiveStatus,
      filePath,
      viewUrl,
      fileName,
    };
  });

  const allThreeApproved = slotStates.every(
    (s) => Boolean(s.filePath) && s.effectiveStatus === "APPROVED",
  );

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={cn(
              "h-8 gap-1.5 rounded-lg text-xs font-bold transition",
              isVerified
                ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                : isRejectedAccount
                  ? "border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                  : hasAnyDoc
                    ? "border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                    : "border-border text-muted-foreground",
            )}
          >
            <ShieldCheck className="size-3.5" />
            <span>
              {isVerified
                ? "Verified"
                : isRejectedAccount
                  ? "Action Needed"
                  : hasAnyDoc
                    ? "Review Docs"
                    : "Documents"}
            </span>
          </Button>
        </DialogTrigger>

        <DialogContent className="rounded-2xl p-6 sm:p-7 sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-border/70 pb-3 pr-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold">
                  Customer Documents &amp; Verification
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {customer.name} ({customer.email})
                </DialogDescription>
              </div>
              <span
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-black uppercase tracking-wider",
                  isVerified
                    ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                    : isRejectedAccount
                      ? "bg-rose-500/20 text-rose-600 dark:text-rose-400"
                      : hasAnyDoc
                        ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                        : "bg-muted text-muted-foreground",
                )}
              >
                {isVerified
                  ? "VERIFIED / APPROVED"
                  : isRejectedAccount
                    ? "REJECTED"
                    : hasAnyDoc
                      ? "PENDING VERIFICATION"
                      : "No Docs On File"}
              </span>
            </div>
          </DialogHeader>

          {isRejectedAccount && customer.account_verification_remarks ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs">
              <p className="font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 text-[10px]">
                Account Verification Remarks
              </p>
              <p className="mt-0.5 text-foreground">{customer.account_verification_remarks}</p>
            </div>
          ) : null}

          <div className="space-y-4 py-2">
            {slotStates.map((slot) => (
              <div
                key={slot.type}
                className={cn(
                  "rounded-xl border bg-card p-4 space-y-3",
                  slot.effectiveStatus === "REJECTED"
                    ? "border-rose-500/50"
                    : "border-border",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <FileText className="size-4 text-[#ffcc00] shrink-0" />
                      <span>{slot.label}</span>
                    </span>
                    {slot.fileName ? (
                      <p className="mt-1 text-[11px] text-muted-foreground truncate">
                        File: <span className="font-semibold text-foreground">{slot.fileName}</span>
                        {" • "}
                        Uploaded: <span className="font-semibold text-foreground">{formatDocDate(slot.current?.uploaded_at)}</span>
                        {slot.current ? ` (v${slot.current.version})` : ""}
                      </p>
                    ) : null}
                  </div>
                  <DocStatusBadge status={slot.effectiveStatus} />
                </div>

                {slot.filePath ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                      <span className="truncate max-w-[260px] font-mono text-[11px] text-foreground">
                        {slot.fileName}
                      </span>
                      {slot.viewUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              title: `${customer.name} — ${slot.label}`,
                              url: slot.viewUrl!,
                              fileName: slot.fileName ?? undefined,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ffcc00] px-3 py-1.5 text-[11px] font-black text-black hover:bg-[#ffd633] transition cursor-pointer"
                        >
                          <Eye className="size-3.5" />
                          View Document
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-muted-foreground">
                          Preview unavailable
                        </span>
                      )}
                    </div>

                    {slot.current?.admin_remarks ? (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-lg px-2.5 py-1.5">
                        Last Remark: {slot.current.admin_remarks}
                      </p>
                    ) : null}

                    {/* Individual Document Review Form */}
                    <form action={reviewUserDocumentAction} className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
                      <input type="hidden" name="user_id" value={customer.id} />
                      <input type="hidden" name="revision_id" value={slot.current?.id ?? 0} />
                      <input type="hidden" name="doc_type" value={slot.type} />
                      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}

                      <Input
                        type="text"
                        name="admin_remarks"
                        defaultValue={slot.current?.admin_remarks ?? ""}
                        placeholder="Remarks / comments (included in email if rejected)..."
                        className="h-8 rounded-lg text-xs bg-background"
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        <LoadingButton
                          type="submit"
                          name="decision"
                          value="APPROVED"
                          size="sm"
                          className="h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 text-[11px] font-bold"
                        >
                          Approve
                        </LoadingButton>
                        <LoadingButton
                          type="submit"
                          name="decision"
                          value="PENDING_REVIEW"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-lg px-2.5 text-[11px] font-bold"
                        >
                          Pending Review
                        </LoadingButton>
                        <LoadingButton
                          type="submit"
                          name="decision"
                          value="REJECTED"
                          size="sm"
                          variant="destructive"
                          className="h-7 rounded-lg px-2.5 text-[11px] font-bold"
                        >
                          Reject / For Replacement
                        </LoadingButton>
                      </div>
                    </form>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Customer has not uploaded this document yet.
                  </p>
                )}

                {/* Revision History */}
                {slot.history.length > 0 ? (
                  <details className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs">
                    <summary className="flex cursor-pointer items-center gap-1.5 font-bold text-muted-foreground hover:text-foreground select-none">
                      <History className="size-3.5 text-[#b38a00] dark:text-[#ffcc00]" />
                      Revision History ({slot.history.length} previous submission{slot.history.length > 1 ? "s" : ""})
                    </summary>
                    <div className="mt-2 space-y-1.5 border-t border-border/60 pt-2">
                      {slot.history.map((rev) => {
                        const revUrl = signedUrls[rev.file_path];
                        return (
                          <div
                            key={rev.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-foreground truncate text-[11px]">
                                v{rev.version} — {rev.file_name}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                Uploaded: {formatDocDate(rev.uploaded_at)}
                              </p>
                              {rev.admin_remarks ? (
                                <p className="text-[10px] text-rose-600 dark:text-rose-300">
                                  Remark: {rev.admin_remarks}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {revUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `${customer.name} — ${slot.label} (v${rev.version})`,
                                      url: revUrl,
                                      fileName: rev.file_name,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[10px] font-bold hover:border-[#ffcc00] cursor-pointer"
                                >
                                  <Eye className="size-3" />
                                  View
                                </button>
                              ) : null}
                              <DocStatusBadge status={rev.status} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                ) : null}
              </div>
            ))}
          </div>

          {/* Account Approval / Rejection Footer */}
          <div className="space-y-3 border-t border-border/70 pt-4">
            {!isVerified && !allThreeApproved ? (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="size-3.5 shrink-0" />
                Approve all 3 required documents above before approving the customer account.
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-xl text-xs font-semibold">
                  Close
                </Button>
              </DialogClose>

              <div className="flex flex-wrap items-center gap-2">
                {!isVerified ? (
                  <>
                    <form action={toggleUserVerificationAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="user_id" value={customer.id} />
                      <input type="hidden" name="verified" value="false" />
                      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
                      <Input
                        type="text"
                        name="remarks"
                        placeholder="Account rejection remarks (optional)"
                        className="h-8 w-48 rounded-lg text-xs"
                      />
                      <LoadingButton
                        type="submit"
                        variant="outline"
                        className="h-8 rounded-xl border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold"
                      >
                        Reject Account
                      </LoadingButton>
                    </form>

                    <form action={toggleUserVerificationAction}>
                      <input type="hidden" name="user_id" value={customer.id} />
                      <input type="hidden" name="verified" value="true" />
                      {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
                      <LoadingButton
                        type="submit"
                        disabled={!allThreeApproved}
                        className="h-8 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 text-xs font-black disabled:opacity-50"
                      >
                        <CheckCircle2 className="size-3.5 mr-1" />
                        Approve Account
                      </LoadingButton>
                    </form>
                  </>
                ) : (
                  <form action={toggleUserVerificationAction} className="flex items-center gap-2">
                    <input type="hidden" name="user_id" value={customer.id} />
                    <input type="hidden" name="verified" value="false" />
                    {returnTo && <input type="hidden" name="return_to" value={returnTo} />}
                    <Input
                      type="text"
                      name="remarks"
                      placeholder="Reason for revoking (optional)"
                      className="h-8 w-48 rounded-lg text-xs"
                    />
                    <LoadingButton
                      type="submit"
                      variant="outline"
                      className="h-8 rounded-xl border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-bold"
                    >
                      Revoke Verification
                    </LoadingButton>
                  </form>
                )}
              </div>
            </div>
          </div>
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
