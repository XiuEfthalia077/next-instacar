import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const createClient = () =>
  createBrowserClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookieOptions: {
        secure:
          typeof window !== "undefined"
            ? window.location.protocol === "https:"
            : process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      },
    },
  );

function isStaleAuthError(error: { status?: number; name?: string } | null | undefined) {
  if (!error) return false;
  return (
    error.status === 401 ||
    error.status === 403 ||
    error.status === 400 ||
    error.name === "AuthApiError"
  );
}

/**
 * Resolves the verified browser user and clears stale `sb-*-auth-token*`
 * cookies/storage locally when Supabase returns a 401/403 AuthApiError.
 */
export async function getVerifiedClientUser(supabase: ReturnType<typeof createClient>) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    if (isStaleAuthError(sessionError)) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    return null;
  }

  if (!session) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    if (isStaleAuthError(error)) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    return null;
  }

  return user;
}
