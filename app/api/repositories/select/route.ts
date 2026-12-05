import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { computeUserSkills } from "@/lib/analysis/skillAnalysis";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";
import { z } from "zod";

export const dynamic = "force-dynamic";

const selectReposSchema = z.object({
  repositoryIds: z.array(z.string().min(1)).max(1000),
});

/**
 * GET /api/repositories/select
 * Returns the IDs of repositories currently selected for analysis.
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
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const selectedRepos = await prisma.repository.findMany({
      where: {
        userId: profile.id,
        isSelected: true,
      },
      select: { id: true, name: true, fullName: true },
    });

    return NextResponse.json({
      selectedIds: selectedRepos.map((r) => r.id),
      selectedCount: selectedRepos.length,
      repositories: selectedRepos,
    });
  } catch (error) {
    console.error("Repository selection GET error:", error);
    return NextResponse.json(
      { error: "Failed to fetch repository selection" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/repositories/select
 * Updates the repository selection scope for the authenticated user and
 * recomputes deterministic intelligence scoped strictly to the selected repositories.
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

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = selectReposSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "repositoryIds must be an array of valid repository IDs" },
        { status: 400 }
      );
    }

    const { repositoryIds } = parsed.data;

    // 1. Mark unselected repositories as isSelected = false
    await prisma.repository.updateMany({
      where: {
        userId: profile.id,
        id: { notIn: repositoryIds },
      },
      data: { isSelected: false },
    });

    // 2. Mark selected repositories as isSelected = true (IDOR safe: strictly scoped to userId)
    if (repositoryIds.length > 0) {
      await prisma.repository.updateMany({
        where: {
          userId: profile.id,
          id: { in: repositoryIds },
        },
        data: { isSelected: true },
      });
    }

    // 3. Recompute deterministic skills & integrity scoped strictly to selected repositories
    const updatedSkills = await computeUserSkills(profile.id, repositoryIds);
    const scopedRepos = await prisma.repository.findMany({
      where: { userId: profile.id, isSelected: true },
      select: {
        description: true,
        commitCount: true,
        prCount: true,
        technologies: { select: { name: true, category: true } },
      },
    });
    const integrity = computeIntegritySummaryFromRepos(scopedRepos);
    await prisma.developerAnalysis.upsert({
      where: { userId: profile.id },
      update: { overallIntegrityScore: integrity.overallScore, analyzedAt: new Date() },
      create: { userId: profile.id, overallIntegrityScore: integrity.overallScore, analyzedAt: new Date() },
    }).catch(() => {});

    // 4. Invalidate stale AI insights so next load reflects updated repository scope
    await prisma.aIInsight.deleteMany({ where: { userId: profile.id } }).catch(() => {});

    return NextResponse.json({
      success: true,
      selectedCount: scopedRepos.length,
      updatedSkillsCount: updatedSkills.length,
      repositoryIds,
    });
  } catch (error) {
    console.error("Repository selection POST error:", error);
    return NextResponse.json(
      { error: "Failed to update repository selection" },
      { status: 500 }
    );
  }
}

