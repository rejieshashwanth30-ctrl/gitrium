import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile, invalidateUserProfileCache } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

/**
 * POST /api/github/disconnect
 * Disconnects the user's GitHub OAuth link by clearing the stored encrypted token
 * and GitHubAccount record so the user (or another user) can cleanly reconnect.
 * When { purgeVault: true } is supplied, also clears all derived repositories,
 * skills, contributions, graph nodes, reports, and sync runs for this user.
 */
export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await ensureUserProfile(user);
    if (!profile) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }

    let purgeVault = false;
    try {
      const body = await request.json();
      purgeVault = Boolean(body?.purgeVault);
    } catch {
      // Empty body defaults to disconnect without deleting historical evidence unless requested
    }

    await prisma.$transaction(async (tx) => {
      // Always remove GitHubAccount credentials and reset connection flags
      await tx.gitHubAccount.deleteMany({
        where: { userId: profile.id },
      });

      await tx.userProfile.update({
        where: { id: profile.id },
        data: {
          githubConnected: false,
          githubUsername: null,
          updatedAt: new Date(),
        },
      });

      await tx.aIInsight.deleteMany({
        where: { userId: profile.id },
      });

      if (purgeVault) {
        await tx.repository.deleteMany({ where: { userId: profile.id } });
        await tx.skill.deleteMany({ where: { userId: profile.id } });
        await tx.contribution.deleteMany({ where: { userId: profile.id } });
        await tx.report.deleteMany({ where: { userId: profile.id } });
        await tx.evidenceGraphNode.deleteMany({ where: { userId: profile.id } });
        await tx.evidenceGraphEdge.deleteMany({ where: { userId: profile.id } });
        await tx.developerAnalysis.deleteMany({ where: { userId: profile.id } });
        await tx.syncRun.deleteMany({ where: { userId: profile.id } });
      }
    });

    invalidateUserProfileCache(user.id);
    invalidateUserProfileCache(profile.id);

    return NextResponse.json({
      success: true,
      purgedVault: purgeVault,
      message: purgeVault
        ? "GitHub disconnected and all indexed vault evidence deleted."
        : "GitHub account disconnected. Reconnect anytime to resume synchronization.",
    });
  } catch (error) {
    console.error("[GitHub Disconnect API] Error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to disconnect GitHub account" },
      { status: 500 }
    );
  }
}
