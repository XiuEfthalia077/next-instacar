import { NextResponse } from "next/server";
import { checkRateLimit, getTrustedClientIp } from "@/lib/rate-limit";

/**
 * Validates email format without exposing whether an account exists in
 * public.users (prevents unauthenticated email enumeration).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const email = (searchParams.get("email") ?? "").trim().toLowerCase();

  const ip = getTrustedClientIp(request.headers);
  const rateLimit = checkRateLimit(`check_email_${ip}`, {
    interval: 60_000,
    maxRequests: 20,
  });

  if (!rateLimit.success) {
    return NextResponse.json(
      { exists: false, valid: false, error: "Rate limit exceeded" },
      { status: 429 },
    );
  }

  const valid = Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email));
  return NextResponse.json({
    exists: false,
    valid,
  });
}
