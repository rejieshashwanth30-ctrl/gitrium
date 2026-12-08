import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import {
  assessDefenseEligibility,
  retrieveRepositoryDefenseEvidence,
} from "@/lib/code-defense/evidenceRetriever";
import { generateDefenseQuestions } from "@/lib/code-defense/questionGenerator";
import {
  checkSessionRateLimit,
  DEFENSE_DURATION_SECONDS,
} from "@/lib/code-defense/security";

export const dynamic = "force-dynamic";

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
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const repositoryId =
      typeof body?.repositoryId === "string" ? body.repositoryId.trim() : "";

    if (!repositoryId) {
      return NextResponse.json(
        { error: "A valid repositoryId is required." },
        { status: 400 }
      );
    }

    // Ownership verification: strictly scope repository query to profile.id
    const evidence = await retrieveRepositoryDefenseEvidence(profile.id, repositoryId);
    if (!evidence) {
      return NextResponse.json(
        { error: "Repository not found or access denied." },
        { status: 404 }
      );
    }

    const eligibility = assessDefenseEligibility(evidence);
    if (!eligibility.eligible) {
      return NextResponse.json(
        {
          error:
            eligibility.reason ||
            "Complete repository analysis before starting Code Defense.",
          code: "REPOSITORY_NOT_ELIGIBLE",
        },
        { status: 400 }
      );
    }

    // Abuse & cost protection: active session limit + hourly cap + cooldown
    const rateCheck = await checkSessionRateLimit(profile.id);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: rateCheck.error,
          code: "RATE_LIMITED",
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        },
        { status: 429 }
      );
    }

    const { questions } = await generateDefenseQuestions(evidence);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + DEFENSE_DURATION_SECONDS * 1000);

    const createdSession = await prisma.codeDefenseSession.create({
      data: {
        userId: profile.id,
        repositoryId: evidence.repository.id,
        repositoryName: evidence.repository.name,
        repositoryFullName: evidence.repository.fullName,
        repositoryIsPrivate: evidence.repository.isPrivate,
        repositoryCommitSha: evidence.commitSha,
        analysisVersion: evidence.analysisVersion,
        startedAt: now,
        expiresAt,
        durationSeconds: DEFENSE_DURATION_SECONDS,
        status: "IN_PROGRESS",
        questions: {
          create: questions.map((q) => ({
            questionNumber: q.questionNumber,
            category: q.category,
            epistemicType: q.epistemicType,
            question: q.question,
            evidenceReferences: q.evidenceReferences as any,
          })),
        },
      },
      include: {
        questions: {
          orderBy: { questionNumber: "asc" },
          include: { answer: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      session: {
        id: createdSession.id,
        repositoryId: createdSession.repositoryId,
        repositoryName: createdSession.repositoryName,
        repositoryFullName: createdSession.repositoryFullName,
        repositoryIsPrivate: createdSession.repositoryIsPrivate,
        repositoryCommitSha: createdSession.repositoryCommitSha,
        analysisVersion: createdSession.analysisVersion,
        startedAt: createdSession.startedAt.toISOString(),
        expiresAt: createdSession.expiresAt.toISOString(),
        completedAt: null,
        durationSeconds: createdSession.durationSeconds,
        status: createdSession.status,
        verifiedReasoning: false,
        overallScore: 0,
        architectureScore: 0,
        reasoningScore: 0,
        evidenceAlignmentScore: 0,
        tradeoffScore: 0,
        repositoryUnderstandingScore: 0,
        summary: null,
        verifiedStrengths: [],
        areasToImprove: [],
        shareToken: createdSession.shareToken,
        isPubliclyShared: createdSession.isPubliclyShared,
        questions: createdSession.questions.map((q) => ({
          id: q.id,
          questionNumber: q.questionNumber,
          category: q.category,
          epistemicType: q.epistemicType,
          question: q.question,
          evidenceCount: Array.isArray(q.evidenceReferences) ? q.evidenceReferences.length : 1,
          answer: null,
        })),
      },
    });
  } catch (error) {
    console.error(
      "[Code Defense Session API] POST error:",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json(
      {
        error: "Code Defense is temporarily unavailable. Your repository data is safe.",
      },
      { status: 500 }
    );
  }
}
