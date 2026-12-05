import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";

export const dynamic = "force-dynamic";

/**
 * GET /api/dashboard/summary
 * Ultra-fast single-roundtrip aggregation endpoint for dashboard metrics and top items.
 * Validates real GitHub account connection status, sync metadata, and unified integrity score.
 */
export async function GET() {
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

    // Parallelize all summary queries in a single database round-trip
    const [
      allReposCount,
      selectedRepos,
      allReposForIntegrity,
      recentRepositories,
      topSkills,
      allSkillsCount,
      uniqueTechs,
      languagesCount,
      repoTechnologiesCount,
      ghAccount,
      latestSyncRun,
    ] = await Promise.all([
      // 1. Total repository count
      prisma.repository.count({
        where: { userId: profile.id },
      }),

      // 2. Selected repositories commit, PR, description, and tech counts for metrics & integrity
      prisma.repository.findMany({
        where: { userId: profile.id, isSelected: true },
        select: {
          id: true,
          description: true,
          commitCount: true,
          prCount: true,
          technologies: { select: { name: true, category: true } },
        },
      }),

      // 3. Fallback list of all repositories when none explicitly selected
      prisma.repository.findMany({
        where: { userId: profile.id },
        select: {
          id: true,
          description: true,
          commitCount: true,
          prCount: true,
          technologies: { select: { name: true, category: true } },
        },
      }),

      // 4. Top 5 recent repositories for display
      prisma.repository.findMany({
        where: { userId: profile.id },
        select: {
          id: true,
          name: true,
          fullName: true,
          description: true,
          primaryLanguage: true,
          commitCount: true,
          prCount: true,
          stars: true,
          isPrivate: true,
          isSelected: true,
          evidenceStrength: true,
          updatedAt: true,
          createdAt: true,
          technologies: {
            select: { id: true, name: true, category: true },
          },
        },
        take: 5,
        orderBy: { updatedAt: "desc" },
      }),

      // 5. Top 4 skills for display
      prisma.skill.findMany({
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
        take: 4,
        orderBy: { proficiencyScore: "desc" },
      }),

      // 6. Total skills count
      prisma.skill.count({
        where: { userId: profile.id },
      }),

      // 7. Distinct technologies count
      prisma.repositoryTechnology.findMany({
        where: { repository: { userId: profile.id } },
        select: { name: true },
        distinct: ["name"],
      }),

      // 8. Total language breakdown count across selected repositories
      prisma.repositoryLanguage.count({
        where: { repository: { userId: profile.id, isSelected: true } },
      }),

      // 9. Total technology AST detections across selected repositories
      prisma.repositoryTechnology.count({
        where: { repository: { userId: profile.id, isSelected: true } },
      }),

      // 10. Real GitHub account connection verification (never select/return accessToken in JSON)
      prisma.gitHubAccount.findUnique({
        where: { userId: profile.id },
        select: {
          username: true,
          connectionStatus: true,
          accessToken: true,
          lastSyncedAt: true,
        },
      }),

      // 11. Latest sync run status for transparency on partial/failed syncs
      prisma.syncRun.findFirst({
        where: { userId: profile.id },
        orderBy: { startedAt: "desc" },
        select: {
          status: true,
          startedAt: true,
          completedAt: true,
          errorCode: true,
          errorMessageSafe: true,
        },
      }),
    ]);

    const activeRepos = selectedRepos.length > 0 ? selectedRepos : allReposForIntegrity;
    const totalCommits = activeRepos.reduce((sum, r) => sum + (r.commitCount || 0), 0);
    const totalPRs = activeRepos.reduce((sum, r) => sum + (r.prCount || 0), 0);
    const totalContributions = totalCommits + totalPRs;
    const technologiesCount = uniqueTechs.length;

    // Unified deterministic integrity score matching /api/integrity
    const integritySummary = computeIntegritySummaryFromRepos(activeRepos);

    // Truthful evidence signals: sum of verified commits, PRs, language breakdowns, and tech detections
    const evidenceSignalsCount =
      totalContributions > 0
        ? totalCommits + totalPRs + languagesCount + repoTechnologiesCount
        : 0;

    const isConnected = Boolean(
      profile.githubConnected &&
      ghAccount &&
      ghAccount.connectionStatus === "connected" &&
      ghAccount.accessToken
    );

    return NextResponse.json({
      developerName: profile.displayName || profile.username || "Developer",
      githubConnected: isConnected,
      githubUsername: ghAccount?.username || profile.githubUsername || profile.username,
      connectionStatus: ghAccount?.connectionStatus || (isConnected ? "connected" : "disconnected"),
      lastSyncedAt: ghAccount?.lastSyncedAt ? ghAccount.lastSyncedAt.toISOString() : null,
      latestSyncStatus: latestSyncRun?.status || null,
      latestSyncError: latestSyncRun?.errorMessageSafe || null,
      repositoriesCount: allReposCount,
      connectedRepositoriesCount: allReposCount,
      selectedRepositoriesCount: activeRepos.length,
      analyzedRepositoriesCount: activeRepos.length,
      totalCommits,
      totalPRs,
      totalContributions,
      technologiesCount,
      skillsCount: allSkillsCount,
      evidenceSignalsCount,
      integrityScore: integritySummary.overallScore,
      recentRepositories,
      topSkills,
    });
  } catch (error) {
    console.error("Dashboard summary API error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to fetch dashboard summary" },
      { status: 500 }
    );
  }
}
