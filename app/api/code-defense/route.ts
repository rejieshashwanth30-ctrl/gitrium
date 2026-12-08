import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { computeStateHash } from "@/lib/code-defense/security";

export const dynamic = "force-dynamic";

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

    const now = new Date();
    // Auto-expire any stale IN_PROGRESS sessions cleanly without dropping answers
    await prisma.codeDefenseSession.updateMany({
      where: {
        userId: profile.id,
        status: "IN_PROGRESS",
        expiresAt: { lt: now },
      },
      data: { status: "EXPIRED", completedAt: now },
    });

    const [repositories, sessions] = await Promise.all([
      prisma.repository.findMany({
        where: { userId: profile.id },
        orderBy: { lastActivity: "desc" },
        include: {
          technologies: { orderBy: { confidence: "desc" }, take: 6 },
          languages: { orderBy: { percentage: "desc" }, take: 3 },
          commits: { orderBy: { authorDate: "desc" }, take: 1, select: { sha: true } },
          projectAnalysis: { select: { id: true, analyzedAt: true, modularityScore: true } },
        },
      }),
      prisma.codeDefenseSession.findMany({
        where: { userId: profile.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          questions: {
            orderBy: { questionNumber: "asc" },
            include: { answer: true },
          },
        },
      }),
    ]);

    const mappedRepos = repositories.map((repo) => {
      const framework =
        repo.technologies.find((t) =>
          ["Framework", "Mobile", "Architecture"].includes(t.category)
        )?.name ||
        repo.technologies[0]?.name ||
        null;

      const hasCommits = repo.commitCount >= 1 || repo.commits.length >= 1;
      const hasStack =
        repo.technologies.length >= 1 ||
        repo.languages.length >= 1 ||
        Boolean(repo.projectAnalysis);
      const isCompleted = repo.analysisStatus === "completed";
      const eligible = isCompleted && hasCommits && hasStack;

      const coverageSignals =
        (hasCommits ? 1 : 0) +
        (repo.technologies.length > 0 ? 1 : 0) +
        (repo.languages.length > 0 ? 1 : 0) +
        (repo.projectAnalysis ? 1 : 0);

      const evidenceCoverage = !isCompleted
        ? "Analyzing"
        : !eligible
        ? "Insufficient"
        : coverageSignals >= 3
        ? "High Coverage"
        : "Verified Coverage";

      const repoSessions = sessions.filter((s) => s.repositoryId === repo.id);
      const inProgressSession = repoSessions.find((s) => s.status === "IN_PROGRESS");
      const latestFinished = repoSessions.find(
        (s) => s.status === "COMPLETED" || s.status === "EXPIRED"
      );

      let defenseStatus:
        | "Not attempted"
        | "Available"
        | "In progress"
        | "Completed"
        | "Verified Reasoning" = eligible ? "Available" : "Not attempted";

      if (inProgressSession) {
        defenseStatus = "In progress";
      } else if (latestFinished?.verifiedReasoning) {
        defenseStatus = "Verified Reasoning";
      } else if (latestFinished) {
        defenseStatus = "Completed";
      }

      const commitSha =
        repo.commits[0]?.sha ||
        computeStateHash([repo.id, String(repo.commitCount), repo.updatedAt.toISOString()]);

      return {
        id: repo.id,
        name: repo.name,
        fullName: repo.fullName,
        isPrivate: repo.isPrivate,
        primaryLanguage: repo.primaryLanguage || repo.languages[0]?.name || "Software",
        framework,
        commitCount: repo.commitCount,
        lastAnalyzedAt: (repo.projectAnalysis?.analyzedAt || repo.updatedAt).toISOString(),
        evidenceCoverage,
        verificationStatus: isCompleted ? "Verified" : "Pending Analysis",
        defenseStatus,
        eligible,
        ineligibleReason: eligible
          ? null
          : "Complete repository analysis before starting Code Defense.",
        activeSessionId: inProgressSession?.id || null,
        latestSessionId: latestFinished?.id || null,
        latestScore: latestFinished?.overallScore ?? null,
        verifiedReasoning: Boolean(latestFinished?.verifiedReasoning),
        commitShaShort: commitSha.slice(0, 7),
      };
    });

    return NextResponse.json({
      repositories: mappedRepos,
      sessions: sessions.map((s) => ({
        id: s.id,
        repositoryId: s.repositoryId,
        repositoryName: s.repositoryName,
        repositoryFullName: s.repositoryFullName,
        repositoryIsPrivate: s.repositoryIsPrivate,
        repositoryCommitSha: s.repositoryCommitSha,
        status: s.status,
        verifiedReasoning: s.verifiedReasoning,
        overallScore: s.overallScore,
        startedAt: s.startedAt.toISOString(),
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
        expiresAt: s.expiresAt.toISOString(),
        shareToken: s.shareToken,
        isPubliclyShared: s.isPubliclyShared,
        answeredCount: s.questions.filter((q) => Boolean(q.answer)).length,
        questionCount: s.questions.length,
      })),
    });
  } catch (error) {
    console.error("[Code Defense API] GET error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { error: "Failed to load Code Defense data." },
      { status: 500 }
    );
  }
}
