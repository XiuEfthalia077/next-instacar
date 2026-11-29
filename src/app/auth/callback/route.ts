import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { ROLE_HOME } from "@/lib/constants";
import { resolveTrustedOrigin } from "@/lib/security";
import { getAdminClient } from "@/lib/supabase-admin";
import type { UserRole } from "@/lib/types";

/**
 * OAuth callback — the Google sign-in return leg.
 *
 * Supports all environments:
 *   - Local development (localhost)
 *   - Vercel Preview Deployments (*.vercel.app)
 *   - Custom / Production domain (instacar.vercel.app)
 *
 * Correctly resolves the forwarded origin and links existing customer/admin/operator
 * accounts matched by email address without constraint conflicts.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? "";

  // Derive trusted external origin (only allow configured/known hosts, never arbitrary x-forwarded-host)
  const origin = resolveTrustedOrigin(
    requestUrl.origin,
    request.headers.get("x-forwarded-host"),
    request.headers.get("x-forwarded-proto"),
    {
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      vercelUrl: process.env.VERCEL_URL,
      nodeEnv: process.env.NODE_ENV,
    },
  );

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=missing_oauth_code", origin),
    );
  }

  const sessionCookies: {
    name: string;
    value: string;
    options?: CookieOptions;
  }[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          sessionCookies.push(...cookiesToSet);
        },
      },
    },
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL(`/login?error=${encodeURIComponent(error.message)}`, origin),
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return NextResponse.redirect(
      new URL("/login?error=missing_session", origin),
    );
  }

  const email = user.email.toLowerCase().trim();
  const db = getAdminClient() ?? supabase;

  // 1. Look up profile by auth_id
  let { data: profile } = await db
    .from("users")
    .select("id, role, auth_id, email, terms_accepted_at, terms_version")
    .eq("auth_id", user.id)
    .maybeSingle();

  // 2. If not linked by auth_id, check for an existing account with the same email
  if (!profile) {
    const { data: existingByEmail } = await db
      .from("users")
      .select("id, role, auth_id, email, terms_accepted_at, terms_version")
      .eq("email", email)
      .maybeSingle();

    const nowIso = new Date().toISOString();

    if (existingByEmail) {
      // Never overwrite an existing auth_id belonging to a different identity
      if (existingByEmail.auth_id && existingByEmail.auth_id !== user.id) {
        await supabase.auth.signOut();
        return NextResponse.redirect(
          new URL("/login?error=account_already_linked", origin),
        );
      }

      const emailVerified = Boolean(
        user.email_confirmed_at || user.user_metadata?.email_verified,
      );
      if (!emailVerified) {
        await supabase.auth.signOut();
        return NextResponse.redirect(
          new URL("/login?error=unverified_oauth_email", origin),
        );
      }

      // Link only an unclaimed (auth_id IS NULL) account to this verified OAuth identity
      const { data: linked } = await db
        .from("users")
        .update({
          auth_id: user.id,
          is_verified: true,
          terms_accepted_at: existingByEmail.terms_accepted_at || nowIso,
          terms_version: existingByEmail.terms_version || "v1.0",
        })
        .eq("id", existingByEmail.id)
        .is("auth_id", null)
        .select("id, role, auth_id, email, terms_accepted_at, terms_version")
        .maybeSingle();

      if (!linked) {
        await supabase.auth.signOut();
        return NextResponse.redirect(
          new URL("/login?error=account_already_linked", origin),
        );
      }

      profile = linked;
    } else {
      // 3. Brand new account: create a new profile with role "user" and terms accepted via Google click
      const displayName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        email.split("@")[0];
      const phone = user.user_metadata?.phone || null;

      const { data: newProfile, error: insertError } = await db
        .from("users")
        .insert({
          auth_id: user.id,
          name: displayName,
          email,
          phone,
          role: "user",
          is_verified: true,
          terms_accepted_at: nowIso,
          terms_version: "v1.0",
        })
        .select("id, role, auth_id, email, terms_accepted_at, terms_version")
        .maybeSingle();

      if (!insertError && newProfile) {
        profile = newProfile;
      } else {
        // Fallback to security-definer helper if insert encountered issues
        const { data: fallbackProfile } = await supabase.rpc("ensure_user_profile", {
          p_auth_id: user.id,
          p_name: displayName,
          p_email: email,
          p_phone: phone || "",
        });
        if (fallbackProfile) {
          profile = fallbackProfile;
        }
      }
    }
  }

  const role = (profile?.role as UserRole) || "user";
  const target =
    next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
      ? next
      : ROLE_HOME[role] || "/user/dashboard";

  const response = NextResponse.redirect(new URL(target, origin));

  sessionCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, {
      ...options,
      sameSite: "lax",
      secure: origin.startsWith("https:"),
      path: "/",
    });
  });

  return response;
}
