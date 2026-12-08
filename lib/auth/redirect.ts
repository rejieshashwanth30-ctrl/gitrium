export const OAUTH_NEXT_COOKIE = "gitrium_oauth_next";

const DISALLOWED_POST_AUTH_PATHS = new Set([
  "/",
  "/login",
  "/signup",
  "/select-repositories",
]);

/**
 * Sanitizes an internal redirect target after authentication or GitHub OAuth.
 * Prevents open redirects and never returns authenticated users to `/` or auth entry pages.
 */
export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback = "/dashboard"
): string {
  const safeFallback =
    fallback.startsWith("/") && !fallback.startsWith("//") && !fallback.startsWith("/\\")
      ? fallback
      : "/dashboard";

  if (!rawPath) return safeFallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return safeFallback;
  }

  try {
    const parsed = new URL(trimmed, "http://gitrium.local");
    if (parsed.origin !== "http://gitrium.local") {
      return safeFallback;
    }
    if (DISALLOWED_POST_AUTH_PATHS.has(parsed.pathname)) {
      return safeFallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return safeFallback;
  }
}

export function extractSafeNextFromCookie(cookieValue: string | undefined): string | null {
  if (!cookieValue) return null;
  try {
    const decoded = decodeURIComponent(cookieValue);
    return sanitizeRedirectPath(decoded, "/dashboard");
  } catch {
    return null;
  }
}
