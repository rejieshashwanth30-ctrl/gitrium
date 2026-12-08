import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import {
  checkCommitLockMismatch,
  finalizeDefenseSession,
  syncSessionExpiration,
} from "@/lib/code-defense/sessionService";

export const dynamic = "force-dynamic";

function formatSessionResponse(
  session: any,
  commitLock: { changed: boolean; currentCommitSha: string | null }
) {
  const isFinished = session.status === "COMPLETED" || session.status === "EXPIRED";

  return {
    id: session.id,
    repositoryId: session.repositoryId,
    repositoryName: session.repositoryName,
    repositoryFullName: session.repositoryFullName,
    repositoryIsPrivate: session.repositoryIsPrivate,
    repositoryCommitSha: session.repositoryCommitSha,
    analysisVersion: session.analysisVersion,
    commitChangedDuringSession: commitLock.changed,
    latestRepositoryCommitSha: commitLock.currentCommitSha,
    startedAt: session.startedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    completedAt: session.completedAt ? session.completedAt.toISOString() : null,
    durationSeconds: session.durationSeconds,
    status: session.status,
    verifiedReasoning: session.verifiedReasoning,
    overallScore: session.overallScore,
    architectureScore: session.architectureScore,
    reasoningScore: session.reasoningScore,
    evidenceAlignmentScore: session.evidenceAlignmentScore,
    tradeoffScore: session.tradeoffScore,
    repositoryUnderstandingScore: session.repositoryUnderstandingScore,
    summary: session.summary,
    verifiedStrengths: session.verifiedStrengths || [],
    areasToImprove: session.areasToImprove || [],
    shareToken: session.shareToken,
    isPubliclyShared: session.isPubliclyShared,
    questions: session.questions.map((q: any) => ({
      id: q.id,
      questionNumber: q.questionNumber,
      category: q.category,
      epistemicType: q.epistemicType,
      question: q.question,
      evidenceCount: Array.isArray(q.evidenceReferences) ? q.evidenceReferences.length : 1,
      // Reveal detailed evidence references after question is answered or session completed
      evidenceReferences: isFinished || q.answer ? q.evidenceReferences : undefined,
      answer: q.answer
        ? {
            id: q.answer.id,
            answer: q.answer.answer,
            classification: q.answer.classification,
            score: q.answer.score,
            evaluation: q.answer.evaluation,
            evidenceAlignment: q.answer.evidenceAlignment,
            technicalUnderstanding: q.answer.technicalUnderstanding,
            reasoning: q.answer.reasoning,
            tradeoffAwareness: q.answer.tradeoffAwareness,
            specificity: q.answer.specificity,
            answeredAt: q.answer.answeredAt.toISOString(),
          }
        : null,
    })),
  };
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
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

    // Strict IDOR protection: session must belong to authenticated profile.id
    const session = await syncSessionExpiration(params.id, profile.id);
    if (!session) {
      return NextResponse.json({ error: "Code Defense session not found." }, { status: 404 });
    }

    const commitLock = await checkCommitLockMismatch(
      profile.id,
      session.repositoryId,
      session.repositoryCommitSha
    );

    return NextResponse.json({
      session: formatSessionResponse(session, commitLock),
    });
  } catch (error) {
    console.error(
      "[Code Defense Session IDOR/GET] error:",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json({ error: "Failed to load Code Defense session." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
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

    const existing = await prisma.codeDefenseSession.findFirst({
      where: { id: params.id, userId: profile.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Code Defense session not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    let session = existing;

    if (body?.action === "complete" || body?.action === "expire") {
      if (existing.status === "IN_PROGRESS") {
        const finalized = await finalizeDefenseSession(
          existing.id,
          profile.id,
          body.action === "expire" ? "EXPIRED" : "COMPLETED"
        );
        if (finalized) session = finalized;
      }
    }

    if (typeof body?.isPubliclyShared === "boolean") {
      session = await prisma.codeDefenseSession.update({
        where: { id: existing.id },
        data: { isPubliclyShared: body.isPubliclyShared },
      });
    }

    const reloaded = await prisma.codeDefenseSession.findFirst({
      where: { id: existing.id, userId: profile.id },
      include: {
        questions: {
          orderBy: { questionNumber: "asc" },
          include: { answer: true },
        },
      },
    });

    const commitLock = await checkCommitLockMismatch(
      profile.id,
      existing.repositoryId,
      existing.repositoryCommitSha
    );

    return NextResponse.json({
      success: true,
      session: formatSessionResponse(reloaded || session, commitLock),
    });
  } catch (error) {
    console.error(
      "[Code Defense Session PATCH] error:",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json({ error: "Failed to update Code Defense session." }, { status: 500 });
  }
}
