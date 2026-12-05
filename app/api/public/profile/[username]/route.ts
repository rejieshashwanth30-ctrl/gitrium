import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/profile/[username]
 * Public read-only profile endpoint for /profile/:username.
 * Strictly strips private fields (email, accessToken, Supabase UID) and excludes isPrivate repositories.
 */
export async function GET(
  _request: Request,
  { params }: { params: { username: string } }
) {
  try {
    const rawUsername = decodeURIComponent(params.username || "").trim();
    if (!rawUsername) {
      return NextResponse.json({ error: "Username required" }, { status: 400 });
    }

    const profile = await prisma.userProfile.findFirst({
      where: {
        OR: [
          { username: { equals: rawUsername, mode: "insensitive" } },
          { githubUsername: { equals: rawUsername, mode: "insensitive" } },
        ],
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        location: true,
        company: true,
        website: true,
        githubUsername: true,
        githubConnected: true,
        isVerified: true,
      },
    });

    if (!profile) {
      return NextResponse.json({ error: "Public profile not found" }, { status: 404 });
    }

    // Strictly include ONLY public repositories (isPrivate: false)
    let publicRepos = await prisma.repository.findMany({
      where: {
        userId: profile.id,
        isPrivate: false,
        isSelected: true,
      },
      select: {
        id: true,
        name: true,
        fullName: true,
        description: true,
        primaryLanguage: true,
        commitCount: true,
        prCount: true,
        stars: true,
        createdAt: true,
        updatedAt: true,
        technologies: {
          select: { id: true, name: true, category: true },
        },
        commits: {
          select: { authorDate: true },
        },
        pullRequests: {
          select: { id: true, createdAt: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    if (publicRepos.length === 0) {
      publicRepos = await prisma.repository.findMany({
        where: {
          userId: profile.id,
          isPrivate: false,
        },
        select: {
          id: true,
          name: true,
          fullName: true,
          description: true,
          primaryLanguage: true,
          commitCount: true,
          prCount: true,
          stars: true,
          createdAt: true,
          updatedAt: true,
          technologies: {
            select: { id: true, name: true, category: true },
          },
          commits: {
            select: { authorDate: true },
          },
          pullRequests: {
            select: { id: true, createdAt: true },
          },
        },
        orderBy: { updatedAt: "desc" },
      });
    }

    const publicTechNames = new Set(
      publicRepos.flatMap((r) => [
        (r.primaryLanguage || "").toLowerCase(),
        ...(r.technologies || []).map((t) => t.name.toLowerCase()),
      ]).filter(Boolean)
    );

    const allSkills = await prisma.skill.findMany({
      where: { userId: profile.id },
      select: {
        id: true,
        name: true,
        category: true,
        proficiencyScore: true,
        evidenceStrength: true,
        evidenceCount: true,
        projectCount: true,
      },
      orderBy: { proficiencyScore: "desc" },
    });

    const publicSkills = allSkills.filter((s) =>
      publicTechNames.has(s.name.toLowerCase())
    );

    // Build public 364-day contribution heatmap
    const activityDateMap: Record<string, number> = {};
    let totalCommits = 0;
    let totalPRs = 0;

    for (const repo of publicRepos) {
      totalCommits += repo.commitCount || repo.commits.length;
      totalPRs += repo.prCount || repo.pullRequests.length;
      for (const c of repo.commits) {
        const k = new Date(c.authorDate).toISOString().slice(0, 10);
        activityDateMap[k] = (activityDateMap[k] || 0) + 1;
      }
      for (const pr of repo.pullRequests) {
        const k = new Date(pr.createdAt).toISOString().slice(0, 10);
        activityDateMap[k] = (activityDateMap[k] || 0) + 1;
      }
    }

    const now = new Date();
    const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const heatmapDays: Array<{ date: string; count: number; level: number }> = [];
    let windowContributions = 0;

    for (let i = 363; i >= 0; i--) {
      const dateStr = new Date(todayUtcMs - i * ONE_DAY_MS).toISOString().slice(0, 10);
      const count = activityDateMap[dateStr] || 0;
      windowContributions += count;
      let level = 0;
      if (count >= 6) level = 4;
      else if (count >= 4) level = 3;
      else if (count >= 2) level = 2;
      else if (count >= 1) level = 1;
      heatmapDays.push({ date: dateStr, count, level });
    }

    let streak = 0;
    for (let i = heatmapDays.length - 1; i >= 0; i--) {
      if (heatmapDays[i].count > 0) {
        streak++;
      } else if (i === heatmapDays.length - 1) {
        continue;
      } else {
        break;
      }
    }

    return NextResponse.json({
      profile: {
        displayName: profile.displayName,
        username: profile.username,
        githubUsername: profile.githubUsername || profile.username,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        location: profile.location,
        company: profile.company,
        website: profile.website,
        isVerified: profile.isVerified,
        githubConnected: profile.githubConnected,
      },
      repositories: publicRepos.map((r) => ({
        id: r.id,
        name: r.name,
        fullName: r.fullName,
        description: r.description,
        primaryLanguage: r.primaryLanguage,
        commitCount: r.commitCount,
        prCount: r.prCount,
        stars: r.stars,
      })),
      skills: publicSkills,
      contributions: {
        totalCommits,
        totalPRs,
        totalContributions: totalCommits + totalPRs,
        windowContributions,
        currentStreak: streak,
        heatmapDays,
        distribution: [],
        repositoriesCount: publicRepos.length,
      },
    });
  } catch (error) {
    console.error("Public profile API error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to fetch public developer profile" },
      { status: 500 }
    );
  }
}
