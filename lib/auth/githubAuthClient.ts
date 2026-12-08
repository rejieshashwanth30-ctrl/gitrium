/**
 * ADYK Gitrium — GitHub OAuth Client Helper
 * Connects GitHub through Supabase Auth with appropriate scopes (read:user, user:email, repo),
 * ensuring the OAuth flow, scopes, and session tokens are properly established.
 * Supports active session identity linking and forces fresh consent to avoid stale/revoked token reuse.
 */

import { createClient } from "@/utils/supabase/client";

function normalizeAuthNextPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed === "/" ||
    trimmed === "/login" ||
    trimmed === "/signup" ||
    trimmed === "/select-repositories"
  ) {
    return "/dashboard";
  }
  return trimmed;
}

export async function initiateGitHubConnect(callbackPath = "/dashboard"): Promise<void> {
  const origin = window.location.origin;
  const safeNext = normalizeAuthNextPath(callbackPath);
  // Store intended post-auth route in a short-lived cookie so /auth/callback can stay
  // clean without query-param allowlist mismatches in Supabase redirecting back to `/`.
  if (typeof document !== "undefined") {
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `gitrium_oauth_next=${encodeURIComponent(safeNext)}; Path=/; SameSite=Lax; Max-Age=600${secureFlag}`;
  }
  const redirectTo = `${origin}/auth/callback`;
  const scopes = "read:user user:email repo";

  const supabase = createClient();

  // 1. Check if user already has an active Supabase session
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.user) {
      // User is already authenticated: attempt identity linking first
      const { data: linkData, error: linkError } = await supabase.auth.linkIdentity({
        provider: "github",
        options: {
          redirectTo,
          scopes,
        },
      });

      if (!linkError && linkData?.url) {
        window.location.href = linkData.url;
        return;
      }

      if (linkError) {
        const lowerMsg = linkError.message.toLowerCase();
        if (lowerMsg.includes("already") || lowerMsg.includes("identity_already_exists")) {
          throw new Error(
            "This GitHub account is already linked to another Gitrium user. Please sign in directly with GitHub or use a different GitHub account."
          );
        }
        console.warn("[OAuth Client] linkIdentity notice, falling back to signInWithOAuth:", linkError.message);
      }
    }
  } catch (err) {
    console.warn("[OAuth Client] Session check fallback:", err);
  }

  // 2. Standard OAuth sign-in with forced consent to ensure GitHub issues a fresh access token
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo,
        scopes,
        queryParams: {
          prompt: "consent",
        },
      },
    });

    if (!error && data?.url) {
      window.location.href = data.url;
      return;
    }

    if (error) {
      console.error("[OAuth Client] signInWithOAuth returned error:", error.message);
    }
  } catch (supabaseErr) {
    console.warn("[OAuth Client] Supabase OAuth client initiation fallback:", supabaseErr);
  }

  // 3. Fallback to server route
  window.location.href = `/api/auth/github?next=${encodeURIComponent(safeNext)}`;
}
