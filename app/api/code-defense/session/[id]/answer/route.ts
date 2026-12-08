import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { retrieveRepositoryDefenseEvidence } from "@/lib/code-defense/evidenceRetriever";
import { evaluateDefenseAnswer } from "@/lib/code-defense/evaluator";
import { validateDefenseAnswerText } from "@/lib/code-defense/security";
import {
  checkCommitLockMismatch,
  finalizeDefenseSession,
} from "@/lib/code-defense/sessionService";
import { EvidenceReference } from "@/lib/code-defense/types";

export const dynamic = "force-dynamic";

export async function POST(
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

    const session = await prisma.codeDefenseSession.findFirst({
      where: { id: params.id, userId: profile.id },
      include: {
        questions: {
          orderBy: { questionNumber: "asc" },
          include: { answer: true },
        },
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Code Defense session not found." },
        { status: 404 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const questionId = typeof body?.questionId === "string" ? body.questionId.trim() : "";

    // Verify question belongs strictly to this session & authenticated user
    const targetQuestion = session.questions.find((q) => q.id === questionId);
    if (!targetQuestion) {
      return NextResponse.json(
        { error: "Question does not belong to this defense session." },
        { status: 404 }
      );
    }

    // Idempotent protection against network retry duplicates: if already saved, return safely
    if (targetQuestion.answer) {
      const completedAll = session.questions.every((q) => Boolean(q.answer));
      return NextResponse.json({
        success: true,
        alreadySubmitted: true,
        answer: {
          ...targetQuestion.answer,
          answeredAt: targetQuestion.answer.answeredAt.toISOString(),
        },
        sessionCompleted: session.status !== "IN_PROGRESS" || completedAll,
      });
    }

    // Enforce timer expiration (allow 5s network transmission grace period while preserving prior answers)
    const graceMs = 5_000;
    if (
      session.status !== "IN_PROGRESS" ||
      Date.now() > new Date(session.expiresAt).getTime() + graceMs
    ) {
      if (session.status === "IN_PROGRESS") {
        await finalizeDefenseSession(session.id, profile.id, "EXPIRED");
      }
      return NextResponse.json(
        {
          error: "Your defense session expired. Any previous answers have been saved.",
          code: "SESSION_EXPIRED",
        },
        { status: 410 }
      );
    }

    const validation = validateDefenseAnswerText(body?.answer);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const evidence = await retrieveRepositoryDefenseEvidence(
      profile.id,
      session.repositoryId
    );
    if (!evidence) {
      return NextResponse.json(
        { error: "Complete repository analysis before continuing Code Defense." },
        { status: 400 }
      );
    }

    const evidenceRefs = Array.isArray(targetQuestion.evidenceReferences)
      ? (targetQuestion.evidenceReferences as unknown as EvidenceReference[])
      : [];

    const evaluation = await evaluateDefenseAnswer(
      {
        category: targetQuestion.category,
        question: targetQuestion.question,
        evidenceReferences: evidenceRefs,
      },
      validation.answer,
      evidence
    );

    const savedAnswer = await prisma.codeDefenseAnswer.create({
      data: {
        questionId: targetQuestion.id,
        answer: validation.answer,
        classification: evaluation.classification,
        score: evaluation.score,
        evaluation: evaluation.evaluation,
        evidenceAlignment: evaluation.evidenceAlignment,
        technicalUnderstanding: evaluation.technicalUnderstanding,
        reasoning: evaluation.reasoning,
        tradeoffAwareness: evaluation.tradeoffAwareness,
        specificity: evaluation.specificity,
      },
    });

    const answeredCount =
      session.questions.filter((q) => Boolean(q.answer)).length + 1;
    const allAnswered = answeredCount >= session.questions.length;
    const finishEarly = Boolean(body?.completeEarly);

    let updatedSession: any = null;
    if (allAnswered || finishEarly) {
      updatedSession = await finalizeDefenseSession(session.id, profile.id, "COMPLETED");
    }

    const commitLock = await checkCommitLockMismatch(
      profile.id,
      session.repositoryId,
      session.repositoryCommitSha
    );

    return NextResponse.json({
      success: true,
      answer: {
        id: savedAnswer.id,
        classification: savedAnswer.classification,
        score: savedAnswer.score,
        evaluation: savedAnswer.evaluation,
        evidenceAlignment: savedAnswer.evidenceAlignment,
        technicalUnderstanding: savedAnswer.technicalUnderstanding,
        reasoning: savedAnswer.reasoning,
        tradeoffAwareness: savedAnswer.tradeoffAwareness,
        specificity: savedAnswer.specificity,
        answeredAt: savedAnswer.answeredAt.toISOString(),
      },
      sessionCompleted: Boolean(updatedSession),
      commitChangedDuringSession: commitLock.changed,
    });
  } catch (error) {
    console.error(
      "[Code Defense Answer API] POST error:",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json(
      {
        error: "Unable to evaluate your answer right now. Please retry submitting.",
      },
      { status: 500 }
    );
  }
}
