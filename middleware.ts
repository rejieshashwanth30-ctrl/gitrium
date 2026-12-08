import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/repositories",
  "/contributions",
  "/skills",
  "/evidence",
  "/integrity",
  "/analysis",
  "/code-defense",
  "/career",
  "/reports",
  "/settings",
  "/github-connect",
  "/select-repositories",
];

const AUTH_PAGES = ["/login", "/signup"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. Fast-path: Let API routes perform their own direct authentication without duplicate middleware session roundtrips
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // 1b. If OAuth provider/Supabase ever falls back to Site URL `/` with an auth code or error,
  // forward straight into /auth/callback so session exchange, GitHub sync, and /dashboard redirect still run.
  if (
    pathname === "/" &&
    (request.nextUrl.searchParams.has("code") ||
      request.nextUrl.searchParams.has("error") ||
      request.nextUrl.searchParams.has("token_hash"))
  ) {
    const callbackUrl = new URL(`/auth/callback${request.nextUrl.search}`, request.url);
    return NextResponse.redirect(callbackUrl);
  }

  // 2. Refresh Supabase auth session and update cookies for pages
  const { supabaseResponse, user } = await updateSession(request);

  // 2. Exact match for own profile: /profile is protected, but /profile/:username is public
  const isOwnProfile = pathname === "/profile";
  const isProtected =
    isOwnProfile ||
    PROTECTED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

  // 3. Handle unauthenticated access to protected routes
  if (isProtected && !user) {
    const redirectUrl = new URL("/login", request.url);
    redirectUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // 4. Handle authenticated users visiting login/signup
  const isAuthPage = AUTH_PAGES.includes(pathname);
  if (isAuthPage && user) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - PWA service worker & manifest
     * - public files (images, logos, svg, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|manifest\\.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

