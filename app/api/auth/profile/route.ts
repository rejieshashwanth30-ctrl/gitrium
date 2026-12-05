import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile, invalidateUserProfileCache } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1, "Display name cannot be empty").max(100).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  company: z.string().trim().max(120).nullable().optional(),
  location: z.string().trim().max(120).nullable().optional(),
  website: z.string().trim().max(200).nullable().optional(),
});

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await ensureUserProfile(user);
    if (!profile) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }

    // Verify real GitHub account connection status from database (never expose accessToken!)
    const ghAccount = await prisma.gitHubAccount.findUnique({
      where: { userId: profile.id },
      select: {
        id: true,
        username: true,
        profileUrl: true,
        avatarUrl: true,
        publicRepos: true,
        totalCommits: true,
        totalPRs: true,
        followers: true,
        following: true,
        accountAgeYears: true,
        connectionStatus: true,
        accessToken: true,
        lastSyncedAt: true,
        updatedAt: true,
      },
    });

    const isConnected = Boolean(
      profile.githubConnected &&
      ghAccount &&
      ghAccount.connectionStatus === "connected" &&
      ghAccount.accessToken
    );

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
      },
      profile: {
        ...profile,
        githubConnected: isConnected,
        githubUsername: ghAccount?.username || profile.githubUsername,
        avatarUrl: ghAccount?.avatarUrl || profile.avatarUrl,
        connectionStatus: ghAccount?.connectionStatus || (isConnected ? "connected" : "disconnected"),
        lastSyncedAt: ghAccount?.lastSyncedAt || null,
        githubAccountStats: ghAccount
          ? {
              profileUrl: ghAccount.profileUrl,
              publicRepos: ghAccount.publicRepos,
              totalCommits: ghAccount.totalCommits,
              totalPRs: ghAccount.totalPRs,
              followers: ghAccount.followers,
              following: ghAccount.following,
              accountAgeYears: ghAccount.accountAgeYears,
              lastSyncedAt: ghAccount.lastSyncedAt,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("Profile API error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await ensureUserProfile(user);
    if (!profile) {
      return NextResponse.json({ error: "Profile unavailable" }, { status: 503 });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = updateProfileSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile data" },
        { status: 400 }
      );
    }

    const updateData: Record<string, string | null> = {};
    if (parsed.data.displayName !== undefined) updateData.displayName = parsed.data.displayName;
    if (parsed.data.bio !== undefined) updateData.bio = parsed.data.bio;
    if (parsed.data.company !== undefined) updateData.company = parsed.data.company;
    if (parsed.data.location !== undefined) updateData.location = parsed.data.location;
    if (parsed.data.website !== undefined) updateData.website = parsed.data.website;

    const updated = await prisma.userProfile.update({
      where: { id: profile.id },
      data: updateData,
    });

    invalidateUserProfileCache(user.id);

    return NextResponse.json({
      success: true,
      profile: updated,
    });
  } catch (error) {
    console.error("Profile PATCH error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
