import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";

export const dynamic = "force-dynamic";

/**
 * GET /api/integrity
 * Computes deterministic integrity score and detailed signal dimensions
 * strictly based on real repositories, commits, and PRs in the user's active scope.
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

    let repositories = await prisma.repository.findMany({
      where: {
        userId: profile.id,
        isSelected: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
        commitCount: true,
        prCount: true,
        technologies: { select: { name: true, category: true } },
      },
    });

    if (repositories.length === 0) {
      repositories = await prisma.repository.findMany({
        where: { userId: profile.id },
        select: {
          id: true,
          name: true,
          description: true,
          commitCount: true,
          prCount: true,
          technologies: { select: { name: true, category: true } },
        },
      });
    }

    const repositoriesCount = repositories.length;
    const totalCommits = repositories.reduce((sum, r) => sum + (r.commitCount || 0), 0);
    const totalPRs = repositories.reduce((sum, r) => sum + (r.prCount || 0), 0);
    const summary = computeIntegritySummaryFromRepos(repositories);
    const activeProjectsCount = repositories.filter((r) => (r.commitCount || 0) > 0).length || repositoriesCount;

    return NextResponse.json({
      overallScore: summary.overallScore,
      evidenceStrength: summary.evidenceStrength,
      evidenceDescription: summary.evidenceDescription,
      signals: summary.signals,
      repositoriesCount,
      totalCommits,
      totalPRs,
      verifiedSignalsCount: summary.verifiedSignalsCount,
      activeProjectsCount,
    });
  } catch (error) {
    console.error("Integrity API error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to compute integrity signals" },
      { status: 500 }
    );
  }
}

