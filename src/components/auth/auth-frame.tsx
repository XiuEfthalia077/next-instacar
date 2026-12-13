import { ShieldLock } from "lucide-react";

import { InstaCarLogo } from "@/components/common/instacar-logo";

/**
 * Shared shell of the standalone auth pages.
 *
 * Port of the `.login-container` / `.login-box` / `.register-box` blocks of
 * `car-rental/login.php` and `car-rental/register.php`:
 * a centered dark card with the yellow car logo and the InstaCar wordmark.
 */
export function AuthFrame({
  children,
  variant = "login",
  showLogo = true,
  pageClassName = "",
}: {
  children: React.ReactNode;
  /** `forgot` swaps the logo for the shield used by the legacy page. */
  variant?: "login" | "register" | "forgot" | "reset";
  /** The legacy reset page shows the wordmark only. */
  showLogo?: boolean;
  pageClassName?: string;
}) {
  const boxClass =
    variant === "register"
      ? "auth-box auth-box-register"
      : variant === "reset"
        ? "auth-box auth-box-reset"
        : "auth-box";

  return (
    <div className={`auth-page ${pageClassName}`}>
      <div className={`${boxClass} text-center`}>
        {showLogo && variant === "forgot" ? (
          <div className="auth-brand-logo">
            <ShieldLock className="mx-auto h-14 w-14" aria-hidden />
          </div>
        ) : null}

        <h1 className="auth-brand-name flex justify-center">
          <InstaCarLogo
            tone="dark"
            showTagline={true}
            className="h-10 w-auto"
          />
          <span className="sr-only">InstaCar</span>
        </h1>

        {children}
      </div>
    </div>
  );
}
