"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileText, Loader2, Phone, X } from "lucide-react";

import { GoogleButton } from "@/components/auth/google-button";
import { PasswordField } from "@/components/auth/password-field";
import { FileUploadDropzone } from "@/components/common/file-upload-dropzone";
import { LoadingButton } from "@/components/common/loading-button";
import { signUpAction } from "@/lib/actions/auth";
import { IDLE_STATE } from "@/lib/action-state";

/**
 * 2-step Registration & Account Verification wizard:
 * Step 1 (Create Account): Full Name, Email (Login Username), Mobile Number, Password, Confirm Password.
 * Step 2 (Account Verification): 2 Valid IDs + 1 Proof of Billing + Terms acceptance.
 * Confirmation: Exact Section 3 Pending Verification submission notice.
 */
export function RegisterForm() {
  const [state, formAction, isPending] = useActionState(signUpAction, IDLE_STATE);
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [step1Checking, setStep1Checking] = useState(false);
  const [dismissedServerError, setDismissedServerError] = useState<string | null>(null);

  // Form input state to preserve inputs on validation failure
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Required verification documents (Task 2: 2 Valid IDs + 1 Proof of Billing)
  const [hasPrimaryId, setHasPrimaryId] = useState(false);
  const [hasSecondaryId, setHasSecondaryId] = useState(false);
  const [hasBilling, setHasBilling] = useState(false);

  // Real-time email check state
  const [emailChecking, setEmailChecking] = useState(false);
  const [emailExists, setEmailExists] = useState(false);

  // Password validation checks (Regex: at least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character)
  const hasMinLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);

  const isPasswordValid =
    hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial;

  const passwordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;
  const isValidEmailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim().toLowerCase());

  // Real-time debounced email uniqueness verification
  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      return;
    }

    const timer = setTimeout(async () => {
      setEmailChecking(true);
      try {
        const res = await fetch(`/api/auth/check-email?email=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          setEmailExists(Boolean(data.exists));
        } else {
          setEmailExists(false);
        }
      } catch {
        setEmailExists(false);
      } finally {
        setEmailChecking(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [email]);

  const handleNextStep = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setStep1Error("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!isValidEmailFormat) {
      setStep1Error("Please enter a valid active email address.");
      return;
    }
    if (emailExists) {
      setStep1Error("This email address is already registered. Please sign in or use another.");
      return;
    }

    if (emailChecking) {
      setStep1Checking(true);
      try {
        const res = await fetch(`/api/auth/check-email?email=${encodeURIComponent(trimmedEmail)}`);
        if (res.ok) {
          const data = (await res.json()) as { exists?: boolean; valid?: boolean };
          if (data.valid === false) {
            setStep1Error("Please enter a valid active email address.");
            return;
          }
          if (data.exists) {
            setEmailExists(true);
            setStep1Error("This email address is already registered. Please sign in or use another.");
            return;
          }
        }
      } catch {
        // Non-blocking fallback: server signUpAction still validates uniqueness on Step 2 submit.
      } finally {
        setStep1Checking(false);
        setEmailChecking(false);
      }
    }

    if (trimmedPhone.length < 7) {
      setStep1Error("Please enter a valid mobile number.");
      return;
    }
    if (!isPasswordValid) {
      setStep1Error("Please satisfy all password requirements before continuing.");
      return;
    }
    if (!passwordsMatch) {
      setStep1Error("Passwords do not match.");
      return;
    }
    setStep1Error(null);
    setRegStep(2);
  };

  const handleStep1Submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleNextStep();
  };

  const handleStep2Submit = (e: React.FormEvent<HTMLFormElement>) => {
    if (regStep !== 2 || !hasPrimaryId || !hasSecondaryId || !hasBilling || !termsAccepted) {
      e.preventDefault();
    }
  };

  const showStep1ServerError =
    Boolean(state.error) &&
    regStep === 1 &&
    state.error !== dismissedServerError &&
    !/verification document|valid id|proof of billing|terms of service/i.test(state.error ?? "");

  const canSubmit =
    !isPending &&
    !emailChecking &&
    !emailExists &&
    isPasswordValid &&
    passwordsMatch &&
    termsAccepted &&
    hasPrimaryId &&
    hasSecondaryId &&
    hasBilling &&
    name.trim().length >= 2 &&
    phone.trim().length >= 7;

  // Dedicated Pending Verification Confirmation View (Screen 4 & PDF Section 3)
  if (state.success) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-emerald-500/40 bg-card p-6 text-center shadow-md space-y-4"
      >
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-8" />
        </div>
        <h2 className="text-lg font-black text-foreground">
          Registration Submitted!
        </h2>
        <p className="text-xs sm:text-sm text-foreground font-semibold leading-relaxed">
          Your account registration and verification documents have been successfully submitted and are now pending review by InstaCar.
        </p>
        <div className="rounded-xl border border-[#ffcc00]/50 bg-[#ffcc00]/10 p-3.5 text-xs text-amber-950 dark:text-[#ffcc00] space-y-1.5">
          <p className="font-medium leading-relaxed">
            For faster account verification and approval, we highly recommend contacting our admin or staff to follow up on your account submission.
          </p>
          <p className="flex items-center justify-center gap-1.5 font-black">
            <Phone className="size-3.5 shrink-0" />
            <span>0991 590 7335 / 0917 554 0394</span>
          </p>
        </div>
        <p className="text-[11px] text-muted-foreground">
          We also sent an email verification link to <strong className="text-foreground">{email}</strong>. Please verify your email address before logging in.
        </p>
        <div className="pt-2 grid grid-cols-2 gap-2.5">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-[#ffcc00] px-4 py-3 text-sm font-black text-black shadow-sm hover:bg-[#ffd633] transition"
          >
            Go to Login
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl border border-border bg-background px-4 py-3 text-sm font-bold text-foreground hover:bg-muted transition"
          >
            Ok
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="text-start">
      {/* 2-Step Wizard Indicator */}
      <div className="mb-4 flex items-center gap-2 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setRegStep(1)}
          className={`flex-1 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
            regStep === 1
              ? "border-[#ffcc00] bg-[#ffcc00]/15 text-foreground"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <span className="block text-[10px] uppercase tracking-wider opacity-80">Step 1</span>
          <span>Create Account</span>
        </button>
        <div className="h-0.5 w-3 bg-border shrink-0" />
        <div
          className={`flex-1 rounded-xl border px-3 py-2 text-left transition ${
            regStep === 2
              ? "border-[#ffcc00] bg-[#ffcc00]/15 text-foreground"
              : "border-border bg-muted/30 text-muted-foreground"
          }`}
        >
          <span className="block text-[10px] uppercase tracking-wider opacity-80">Step 2</span>
          <span>Account Verification</span>
        </div>
      </div>

      {/* STEP 1: Create Account (isolated form so Enter / Next never submits Step 2 prematurely) */}
      <form
        onSubmit={handleStep1Submit}
        noValidate
        className={regStep === 1 ? "space-y-3" : "hidden"}
      >
        <div>
          <label htmlFor="register-name" className="auth-form-label text-xs font-bold">
            Full Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (step1Error) setStep1Error(null);
              if (state.error) setDismissedServerError(state.error);
            }}
            className="auth-form-control"
            placeholder="John Doe"
            autoComplete="name"
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="register-email" className="auth-form-label text-xs font-bold">
              Active Email Address (Login Username) <span className="text-rose-500">*</span>
            </label>
            {emailChecking ? (
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Checking...
              </span>
            ) : null}
          </div>
          <input
            id="register-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setEmail(nextEmail);
              const trimmedNext = nextEmail.trim().toLowerCase();
              if (!trimmedNext || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedNext)) {
                setEmailExists(false);
                setEmailChecking(false);
              } else {
                setEmailChecking(true);
              }
              if (step1Error) setStep1Error(null);
              if (state.error) setDismissedServerError(state.error);
            }}
            className={`auth-form-control ${
              emailExists ? "border-red-500 focus:border-red-500 focus:ring-red-500/20" : ""
            }`}
            placeholder="JohnDoe@example.com"
            autoComplete="email"
            required
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Serves as your official InstaCar login username and receives verification notices.
          </p>
          {emailExists ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-400 font-medium">
              <X className="size-3.5" /> Email already registered. Please sign in or use another.
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-phone" className="auth-form-label text-xs font-bold">
            Mobile Number <span className="text-rose-500">*</span>
          </label>
          <input
            id="register-phone"
            name="phone"
            type="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (step1Error) setStep1Error(null);
              if (state.error) setDismissedServerError(state.error);
            }}
            className="auth-form-control"
            placeholder="09123456789"
            autoComplete="tel"
            required
          />
        </div>

        <div>
          <label htmlFor="register-password" className="auth-form-label text-xs font-bold">
            Password <span className="text-rose-500">*</span>
          </label>
          <PasswordField
            id="register-password"
            name="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (step1Error) setStep1Error(null);
              if (state.error) setDismissedServerError(state.error);
            }}
            autoComplete="new-password"
          />

          {/* Real-time Password Requirements Checklist */}
          {password.length > 0 ? (
            <div className="mt-2 rounded-lg border border-border/80 bg-muted/40 p-2.5 text-[11px] space-y-1">
              <p className="font-semibold text-muted-foreground mb-1 text-[11px]">
                Password Requirements:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                <span
                  className={`flex items-center gap-1.5 transition-colors ${
                    hasMinLength ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-muted-foreground"
                  }`}
                >
                  {hasMinLength ? <Check className="size-3" /> : <span className="size-3 text-center leading-3">•</span>}
                  At least 8 characters
                </span>
                <span
                  className={`flex items-center gap-1.5 transition-colors ${
                    hasUpper ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-muted-foreground"
                  }`}
                >
                  {hasUpper ? <Check className="size-3" /> : <span className="size-3 text-center leading-3">•</span>}
                  1 uppercase letter (A-Z)
                </span>
                <span
                  className={`flex items-center gap-1.5 transition-colors ${
                    hasLower ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-muted-foreground"
                  }`}
                >
                  {hasLower ? <Check className="size-3" /> : <span className="size-3 text-center leading-3">•</span>}
                  1 lowercase letter (a-z)
                </span>
                <span
                  className={`flex items-center gap-1.5 transition-colors ${
                    hasNumber ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-muted-foreground"
                  }`}
                >
                  {hasNumber ? <Check className="size-3" /> : <span className="size-3 text-center leading-3">•</span>}
                  1 number (0-9)
                </span>
                <span
                  className={`col-span-1 sm:col-span-2 flex items-center gap-1.5 transition-colors ${
                    hasSpecial ? "text-emerald-500 dark:text-emerald-400 font-medium" : "text-muted-foreground"
                  }`}
                >
                  {hasSpecial ? <Check className="size-3" /> : <span className="size-3 text-center leading-3">•</span>}
                  1 special character (!@#$%^&*...)
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mb-1">
          <label
            htmlFor="register-confirm-password"
            className="auth-form-label text-xs font-bold"
          >
            Confirm Password <span className="text-rose-500">*</span>
          </label>
          <PasswordField
            id="register-confirm-password"
            name="confirm_password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (step1Error) setStep1Error(null);
              if (state.error) setDismissedServerError(state.error);
            }}
            autoComplete="new-password"
          />
          {passwordsMismatch ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-red-400 font-medium">
              <X className="size-3.5" /> Passwords do not match.
            </p>
          ) : passwordsMatch ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-emerald-500 dark:text-emerald-400 font-medium">
              <Check className="size-3.5" /> Passwords match.
            </p>
          ) : null}
        </div>

        {step1Error ? (
          <p
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs sm:text-sm text-red-600 dark:text-red-300"
          >
            {step1Error}
          </p>
        ) : null}

        {showStep1ServerError ? (
          <p
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs sm:text-sm text-red-600 dark:text-red-300"
          >
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={step1Checking}
          className="btn-register w-full h-auto py-3 font-black inline-flex items-center justify-center gap-2 rounded-xl bg-[#ffcc00] text-black hover:bg-[#ffd633] transition cursor-pointer disabled:opacity-60"
        >
          {step1Checking ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>Checking...</span>
            </>
          ) : (
            <>
              <span>Next</span>
              <ArrowRight className="size-4" />
            </>
          )}
        </button>

        <div className="divider text-xs text-muted-foreground my-2.5">OR</div>

        <GoogleButton label="Sign up with Google" showDisclaimer={false} />
      </form>

      {/* STEP 2: Account Verification (Screen 3 — Server Action runs strictly here) */}
      <form
        action={formAction}
        onSubmit={handleStep2Submit}
        className={regStep === 2 ? "space-y-3.5" : "hidden"}
      >
        <input type="hidden" name="name" value={name} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="phone" value={phone} />
        <input type="hidden" name="password" value={password} />
        <input type="hidden" name="confirm_password" value={confirmPassword} />
        <div className="flex items-start justify-between gap-2 rounded-2xl border border-border/80 bg-muted/20 p-3.5">
          <div className="flex items-start gap-2.5">
            <FileText className="size-4 text-[#b38a00] dark:text-[#ffcc00] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-black text-foreground">
                Account Verification
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Upload your requirements for account approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRegStep(1)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-bold text-foreground hover:border-[#ffcc00] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="size-3" />
            Back
          </button>
        </div>

        <FileUploadDropzone
          name="primary_id"
          label="Valid ID 1 (Driver's License / Gov ID)"
          accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
          maxSizeMB={5}
          required
          helperText="JPG, PNG, WEBP, or PDF (max 5MB)"
          onFileSelect={(f) => setHasPrimaryId(Boolean(f))}
        />

        <FileUploadDropzone
          name="secondary_id"
          label="Valid ID 2 (Passport, UMID, National ID)"
          accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
          maxSizeMB={5}
          required
          helperText="JPG, PNG, WEBP, or PDF (max 5MB)"
          onFileSelect={(f) => setHasSecondaryId(Boolean(f))}
        />

        <FileUploadDropzone
          name="proof_of_billing"
          label="Proof of Billing (Utility / Internet / Bank)"
          accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
          maxSizeMB={5}
          required
          helperText="JPG, PNG, WEBP, or PDF (max 5MB)"
          onFileSelect={(f) => setHasBilling(Boolean(f))}
        />

        <p className="text-[11px] font-medium text-muted-foreground">
          Accepted formats: JPG, PNG, PDF (Max 5MB each)
        </p>

        {state.error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs sm:text-sm text-red-600 dark:text-red-300 space-y-1"
          >
            <p>{state.error}</p>
            <button
              type="button"
              onClick={() => setRegStep(1)}
              className="text-xs font-bold underline cursor-pointer"
            >
              ← Review Step 1 details
            </button>
          </div>
        ) : null}

        <div>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              id="register-terms"
              name="terms_accepted"
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 size-4 rounded border-[#444] bg-[#1a1a1a] text-[#ffcc00] focus:ring-[#ffcc00]/30 cursor-pointer accent-[#ffcc00]"
              required
            />
            <span className="text-xs text-muted-foreground leading-relaxed">
              I agree to the{" "}
              <Link
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#ffcc00] hover:underline"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#ffcc00] hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
        </div>

        <LoadingButton
          type="submit"
          name="submit"
          loading={isPending}
          loadingText="Submitting..."
          disabled={!canSubmit || isPending}
          className="btn-register w-full h-auto py-3 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Submit for Verification
        </LoadingButton>
      </form>
    </div>
  );
}
