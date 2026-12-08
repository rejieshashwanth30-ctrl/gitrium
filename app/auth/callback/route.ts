import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile, invalidateUserProfileCache } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { decryptToken, encryptToken } from "@/lib/security/encryption";
import { verifyGitHubAccessToken } from "@/lib/github/verifyToken";

export const dynamic = "force-dynamic";

/**
 * GET /auth/callback
 * Handles OAuth callback from Supabase / GitHub.
 * Verifies the GitHub access token against GitHub API, persists encrypted account,
 * registers initial SyncRun (PENDING), and redirects safely.
 */
export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const code = searchParams.get("code");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  // Safe redirect path validation (protect against open redirects and never return auth users to `/`)
  const cookieHeader = request.headers.get("cookie") || "";
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)gitrium_oauth_next=([^;]+)/);
  let cookieNext: string | null = null;
  if (cookieMatch?.[1]) {
    try {
      cookieNext = decodeURIComponent(cookieMatch[1]);
    } catch {
      cookieNext = null;
    }
  }
  const hasExplicitNext = Boolean(searchParams.get("next") || cookieNext);
  const rawNext = searchParams.get("next") || cookieNext || "/dashboard";
  const isSafeInternalNext =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.startsWith("/\\") &&
    rawNext !== "/" &&
    rawNext !== "/login" &&
    rawNext !== "/signup" &&
    rawNext !== "/select-repositories";
  const next = isSafeInternalNext ? rawNext : "/dashboard";

  const redirectAndClearOAuthCookie = (targetUrl: string) => {
    const res = NextResponse.redirect(targetUrl);
    res.cookies.set("gitrium_oauth_next", "", { path: "/", maxAge: 0, sameSite: "lax" });
    return res;
  };

  // 1. Handle token_hash / OTP confirmation links (direct email signup confirmations)
  if (tokenHash && type) {
    try {
      console.log(`[AUTH_CALLBACK] [${requestId}] Verifying email OTP token_hash (type: ${type})...`);
      const supabase = createClient();
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: type as any,
      });

      if (!verifyError && data.user) {
        console.log(`[AUTH_CALLBACK] [${requestId}] Email OTP verified for user ${data.user.id}`);
        await ensureUserProfile(data.user);
        return NextResponse.redirect(`${origin}/github-connect?confirmed=true&email_verified=true`);
      }

      console.error(`[AUTH_CALLBACK] [${requestId}] verifyOtp error:`, verifyError?.message);
      const desc = encodeURIComponent(verifyError?.message || "Invalid or expired confirmation link");
      return NextResponse.redirect(`${origin}/login?error=CONFIRMATION_LINK_INVALID&error_description=${desc}`);
    } catch (otpErr: any) {
      console.error(`[AUTH_CALLBACK] [${requestId}] verifyOtp exception:`, otpErr);
      return NextResponse.redirect(`${origin}/login?error=CONFIRMATION_FAILED`);
    }
  }

  // 2. Handle cancelled authorization or OAuth error from provider
  if (error) {
    console.warn(`[GITHUB_OAUTH] [${requestId}] Provider error: ${error} - ${errorDescription}`);
    const errorCode = error === "access_denied" ? "access_denied" : "OAUTH_PROVIDER_ERROR";
    const descParam = encodeURIComponent(errorDescription || error);
    return NextResponse.redirect(
      `${origin}/github-connect?error=${errorCode}&error_description=${descParam}&request_id=${requestId}`
    );
  }

  // 2. Exchange authorization code for Supabase session
  if (code) {
    try {
      console.log(`[GITHUB_OAUTH] [${requestId}] Exchanging authorization code for session...`);
      const supabase = createClient();
      const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

      if (exchangeError || !data.user) {
        console.error(`[GITHUB_OAUTH] [${requestId}] Code exchange failed:`, exchangeError?.message);
        const desc = encodeURIComponent(exchangeError?.message || "OAuth code exchange failed");
        return NextResponse.redirect(
          `${origin}/github-connect?error=OAUTH_CODE_EXCHANGE_FAILED&error_description=${desc}&request_id=${requestId}`
        );
      }

      console.log(`[GITHUB_OAUTH] [${requestId}] Session established for Supabase user ${data.user.id}`);
      const profile = await ensureUserProfile(data.user);
      if (!profile) {
        console.error(`[GITHUB_OAUTH] [${requestId}] Could not resolve UserProfile for user:`, data.user.id);
        return NextResponse.redirect(
          `${origin}/github-connect?error=SUPABASE_SESSION_MISSING&error_description=Could+not+resolve+authenticated+user+profile&request_id=${requestId}`
        );
      }

      const providerToken = data.session?.provider_token;

      // 3. Verify the token directly with GitHub API before persisting
      if (providerToken) {
        console.log(`[GITHUB_OAUTH] [${requestId}] Verifying provider_token with GitHub API GET /user...`);
        const verification = await verifyGitHubAccessToken(providerToken);

        if (verification.valid && verification.user) {
          console.log(`[GITHUB_OAUTH] [${requestId}] Verified GitHub identity @${verification.user.login} (ID: ${verification.user.id})`);

          // Safe ownership check: prevent taking over an active account bound to another user
          const existingAccount = await prisma.gitHubAccount.findUnique({
            where: { githubId: verification.user.id },
          });

          if (existingAccount && existingAccount.userId !== profile.id) {
            console.warn(`[GITHUB_OAUTH] [${requestId}] GitHub ID ${verification.user.id} is already linked to another profile`);
            return NextResponse.redirect(
              `${origin}/github-connect?error=GITHUB_ACCOUNT_ALREADY_LINKED&error_description=This+GitHub+account+is+already+linked+to+another+Gitrium+user.&request_id=${requestId}`
            );
          }

          const encryptedToken = encryptToken(providerToken);
          const grantedScope =
            verification.scopes && verification.scopes.length > 0
              ? verification.scopes.join(",")
              : "read:user,user:email,repo";

          // Atomic transaction: upsert account, update user profile, and record pending SyncRun
          await prisma.$transaction(async (tx) => {
            await tx.gitHubAccount.upsert({
              where: { userId: profile.id },
              update: {
                githubId: verification.user!.id,
                username: verification.user!.login,
                profileUrl: `https://github.com/${verification.user!.login}`,
                avatarUrl: verification.user!.avatarUrl || null,
                accessToken: encryptedToken,
                scope: grantedScope,
                connectionStatus: "connected",
                updatedAt: new Date(),
              },
              create: {
                userId: profile.id,
                githubId: verification.user!.id,
                username: verification.user!.login,
                profileUrl: `https://github.com/${verification.user!.login}`,
                avatarUrl: verification.user!.avatarUrl || null,
                accessToken: encryptedToken,
                scope: grantedScope,
                connectionStatus: "connected",
              },
            });

            await tx.userProfile.update({
              where: { id: profile.id },
              data: {
                githubConnected: true,
                githubUsername: verification.user!.login,
                avatarUrl: verification.user!.avatarUrl || profile.avatarUrl,
                updatedAt: new Date(),
              },
            });

            const pendingSync = await tx.syncRun.create({
              data: {
                userId: profile.id,
                status: "PENDING",
              },
            });
            return pendingSync;
          });

          invalidateUserProfileCache(data.user.id);
          invalidateUserProfileCache(profile.id);

          // Automatically bootstrap repository metadata immediately during OAuth callback
          // so the user lands directly on /dashboard with repositories populated (no manual sync needed).
          try {
            const { bootstrapUserRepositories, syncUserGitHubData } = await import("@/lib/ingestion/githubIngestion");
            const bootstrap = await bootstrapUserRepositories(profile.id, providerToken);
            if (bootstrap.bootstrappedCount > 0 && bootstrap.bootstrappedCount <= 5) {
              await Promise.race([
                syncUserGitHubData(profile.id, providerToken).then(async () => {
                  const { computeUserSkills } = await import("@/lib/analysis/skillAnalysis");
                  await computeUserSkills(profile.id).catch(() => {});
                }),
                new Promise((resolve) => setTimeout(resolve, 3500)),
              ]);
            }
          } catch (bootstrapErr) {
            console.warn(`[GITHUB_OAUTH] [${requestId}] Auto-bootstrap deferred to dashboard:`, bootstrapErr);
          }

          console.log(`[GITHUB_OAUTH] [${requestId}] Successfully connected @${verification.user.login}. Redirecting to ${next}`);
          return redirectAndClearOAuthCookie(`${origin}${next}`);
        } else {
          console.error(`[GITHUB_OAUTH] [${requestId}] Token verification failed: ${verification.error}`);
          const errCategory =
            verification.error === "RATE_LIMITED"
              ? "GITHUB_RATE_LIMITED"
              : verification.error === "EXPIRED"
              ? "GITHUB_TOKEN_EXPIRED"
              : "GITHUB_TOKEN_INVALID";
          const desc = encodeURIComponent(verification.errorMessage || "Token validation failed");
          return NextResponse.redirect(
            `${origin}/github-connect?error=${errCategory}&error_description=${desc}&request_id=${requestId}`
          );
        }
      } else {
        // Provider token was not attached in this session exchange.
        // This occurs when:
        // A) The user clicked an EMAIL SIGNUP CONFIRMATION link
        // B) The user signed in via magic link or password recovery
        // C) OAuth returned without a fresh GitHub provider_token
        console.log(`[AUTH_CALLBACK] [${requestId}] No provider_token in session exchange. Verifying stored connection for user ${profile.id}...`);

        const existingAccount = await prisma.gitHubAccount.findUnique({
          where: { userId: profile.id },
        });

        if (existingAccount?.accessToken && existingAccount.connectionStatus === "connected") {
          const decrypted = decryptToken(existingAccount.accessToken);
          const recheck = await verifyGitHubAccessToken(decrypted);
          if (recheck.valid) {
            // Ensure returning users also have fresh repository metadata or pending auto-sync trigger
            try {
              const { shouldAutoSyncUser, bootstrapUserRepositories } = await import("@/lib/ingestion/githubIngestion");
              const check = await shouldAutoSyncUser(profile.id);
              if (check.needed) {
                await bootstrapUserRepositories(profile.id, decrypted);
                if (check.reason !== "PENDING") {
                  await prisma.syncRun.create({
                    data: { userId: profile.id, status: "PENDING" },
                  }).catch(() => {});
                }
              }
            } catch (err) {
              console.warn(`[AUTH_CALLBACK] [${requestId}] Returning auto-sync bootstrap notice:`, err);
            }
            console.log(`[AUTH_CALLBACK] [${requestId}] Existing connected GitHub token verified. Redirecting to ${next}`);
            return redirectAndClearOAuthCookie(`${origin}${next}`);
          }
          // Stored token is no longer valid — mark disconnected and prompt reconnect
          await prisma.gitHubAccount.update({
            where: { userId: profile.id },
            data: { connectionStatus: "expired", accessToken: null, updatedAt: new Date() },
          });
          await prisma.userProfile.update({
            where: { id: profile.id },
            data: { githubConnected: false, updatedAt: new Date() },
          });
          invalidateUserProfileCache(data.user.id);
          return NextResponse.redirect(
            `${origin}/github-connect?error=GITHUB_TOKEN_EXPIRED&request_id=${requestId}`
          );
        }

        // If OAuth finished for dashboard/select-repositories without a GitHub token, prompt GitHub connection cleanly
        if ((next === "/dashboard" || next === "/select-repositories") && hasExplicitNext) {
          return redirectAndClearOAuthCookie(
            `${origin}/github-connect?error=GITHUB_TOKEN_MISSING&request_id=${requestId}`
          );
        }

        // Email confirmed / session verified: redirect to GitHub connect step cleanly
        console.log(`[AUTH_CALLBACK] [${requestId}] Session verified. Redirecting to github-connect.`);
        return redirectAndClearOAuthCookie(`${origin}/github-connect?confirmed=true&email_verified=true`);
      }
    } catch (err: any) {
      console.error(`[GITHUB_OAUTH] [${requestId}] Unexpected error during callback processing:`, {
        code: err?.code,
        message: err?.message,
      });

      let errCategory = "OAUTH_CALLBACK_ERROR";
      let safeMessage = "Unexpected error during authorization callback.";
      if (err?.code === "P2021") {
        errCategory = "DATABASE_SCHEMA_MISSING";
        safeMessage = "Database schema is not initialized.";
      } else if (err?.code === "P1001") {
        errCategory = "DATABASE_UNREACHABLE";
        safeMessage = "Unable to reach PostgreSQL database.";
      } else if (err?.code === "P1008") {
        errCategory = "DATABASE_TIMEOUT";
        safeMessage = "Database connection timed out.";
      } else if (err?.code === "P1000") {
        errCategory = "DATABASE_AUTH_FAILED";
        safeMessage = "Database authentication failed.";
      }

      const desc = encodeURIComponent(safeMessage);
      return NextResponse.redirect(
        `${origin}/github-connect?error=${errCategory}&error_description=${desc}&request_id=${requestId}`
      );
    }
  }

  // 4. Fallback for returning sessions without code
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const profile = await ensureUserProfile(user);
      if (profile) {
        const ghAcc = await prisma.gitHubAccount.findUnique({
          where: { userId: profile.id },
        });
        if (ghAcc?.connectionStatus === "connected" && ghAcc.accessToken) {
          return NextResponse.redirect(`${origin}${next}`);
        }
      }
    }

    return NextResponse.redirect(`${origin}/github-connect`);
  } catch (err) {
    console.error(`[GITHUB_OAUTH] [${requestId}] General callback fallback error:`, err);
    return NextResponse.redirect(`${origin}/github-connect`);
  }
}
