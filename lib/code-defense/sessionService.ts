import { prisma } from "@/lib/db/prisma";
import { retrieveRepositoryDefenseEvidence } from "./evidenceRetriever";
import { computeFinalDefenseAssessment } from "./evaluator";

export interface PublicDefenseVerificationDTO {
  shareToken: string;
  repositoryLabel: string;
  isPrivateRepository: boolean;
  commitShaShort: string;
  analysisVersion: string;
  verifiedReasoning: boolean;
  overallScore: number;
  architectureScore: number;
  reasoningScore: number;
  evidenceAlignmentScore: number;
  tradeoffScore: number;
  repositoryUnderstandingScore: number;
  summary: string;
  verifiedStrengths: string[];
  completedAt: string | null;
}

/**
 * Finalizes an active Code Defense session and persists deterministic assessment metrics
 * from all submitted answers without losing partial work on expiration or early completion.
 */
export async function finalizeDefenseSession(
  sessionId: string,
  userId: string,
  finalStatus: "COMPLETED" | "EXPIRED" = "COMPLETED"
) {
  const session = await prisma.codeDefenseSession.findFirst({
    where: { id: sessionId, userId },
    include: {
      questions: {
        orderBy: { questionNumber: "asc" },
        include: { answer: true },
      },
    },
  });

  if (!session) return null;

  const evidence = await retrieveRepositoryDefenseEvidence(userId, session.repositoryId);
  const assessment = evidence
    ? computeFinalDefenseAssessment(session.questions, evidence)
    : {
        overallScore: 0,
        architectureScore: 0,
        reasoningScore: 0,
        evidenceAlignmentScore: 0,
        tradeoffScore: 0,
        repositoryUnderstandingScore: 0,
        verifiedReasoning: false,
        summary: `Gitrium Defense Assessment for ${session.repositoryName} at commit ${session.repositoryCommitSha.slice(0, 7)}.`,
        verifiedStrengths: [],
        areasToImprove: ["Repository evidence could not be reloaded for final scoring."],
      };

  const now = new Date();
  const actualDuration = Math.min(
    session.durationSeconds,
    Math.max(1, Math.round((now.getTime() - new Date(session.startedAt).getTime()) / 1000))
  );

  const updated = await prisma.codeDefenseSession.update({
    where: { id: session.id },
    data: {
      status: finalStatus,
      completedAt: now,
      durationSeconds: actualDuration,
      overallScore: assessment.overallScore,
      architectureScore: assessment.architectureScore,
      reasoningScore: assessment.reasoningScore,
      evidenceAlignmentScore: assessment.evidenceAlignmentScore,
      tradeoffScore: assessment.tradeoffScore,
      repositoryUnderstandingScore: assessment.repositoryUnderstandingScore,
      verifiedReasoning: assessment.verifiedReasoning,
      summary: assessment.summary,
      verifiedStrengths: assessment.verifiedStrengths,
      areasToImprove: assessment.areasToImprove,
    },
    include: {
      questions: {
        orderBy: { questionNumber: "asc" },
        include: { answer: true },
      },
    },
  });

  return updated;
}

/**
 * Checks if an IN_PROGRESS session has elapsed past expiresAt and finalizes it safely,
 * preserving all submitted answers.
 */
export async function syncSessionExpiration(sessionId: string, userId: string) {
  const existing = await prisma.codeDefenseSession.findFirst({
    where: { id: sessionId, userId },
    include: {
      questions: {
        orderBy: { questionNumber: "asc" },
        include: { answer: true },
      },
    },
  });

  if (!existing) return null;

  if (existing.status === "IN_PROGRESS" && Date.now() >= new Date(existing.expiresAt).getTime()) {
    return finalizeDefenseSession(existing.id, userId, "EXPIRED");
  }

  return existing;
}

/**
 * Checks whether the repository's latest analyzed commit changed after the session began.
 */
export async function checkCommitLockMismatch(
  userId: string,
  repositoryId: string,
  lockedCommitSha: string
): Promise<{ changed: boolean; currentCommitSha: string | null }> {
  const latestCommit = await prisma.commit.findFirst({
    where: {
      repositoryId,
      repository: { userId },
    },
    orderBy: { authorDate: "desc" },
    select: { sha: true },
  });

  if (!latestCommit) {
    return { changed: false, currentCommitSha: null };
  }

  return {
    changed: latestCommit.sha !== lockedCommitSha,
    currentCommitSha: latestCommit.sha,
  };
}

/**
 * Builds a strict privacy-safe verification summary for public sharing.
 * Never exposes answers, raw evidence nodes, secrets, or private repository filenames/names.
 */
export function serializePublicDefenseVerification(session: {
  shareToken: string;
  repositoryName: string;
  repositoryIsPrivate: boolean;
  repositoryCommitSha: string;
  analysisVersion: string;
  verifiedReasoning: boolean;
  overallScore: number;
  architectureScore: number;
  reasoningScore: number;
  evidenceAlignmentScore: number;
  tradeoffScore: number;
  repositoryUnderstandingScore: number;
  summary: string | null;
  verifiedStrengths: string[];
  completedAt: Date | null;
}): PublicDefenseVerificationDTO {
  const isPrivate = Boolean(session.repositoryIsPrivate);
  const safeStrengths = isPrivate
    ? session.verifiedStrengths.map((s) =>
        session.repositoryName ? s.split(session.repositoryName).join("Verified Repository") : s
      )
    : session.verifiedStrengths;

  const safeSummary = isPrivate
    ? `Gitrium Defense Assessment completed against a private repository at commit ${session.repositoryCommitSha.slice(
        0,
        7
      )} (${session.overallScore}/100).`
    : session.summary ||
      `Gitrium Defense Assessment completed for ${session.repositoryName} at commit ${session.repositoryCommitSha.slice(
        0,
        7
      )} (${session.overallScore}/100).`;

  return {
    shareToken: session.shareToken,
    repositoryLabel: isPrivate ? "Private Repository (Verified Scope)" : session.repositoryName,
    isPrivateRepository: isPrivate,
    commitShaShort: session.repositoryCommitSha.slice(0, 7),
    analysisVersion: session.analysisVersion,
    verifiedReasoning: session.verifiedReasoning,
    overallScore: session.overallScore,
    architectureScore: session.architectureScore,
    reasoningScore: session.reasoningScore,
    evidenceAlignmentScore: session.evidenceAlignmentScore,
    tradeoffScore: session.tradeoffScore,
    repositoryUnderstandingScore: session.repositoryUnderstandingScore,
    summary: safeSummary,
    verifiedStrengths: safeStrengths,
    completedAt: session.completedAt ? session.completedAt.toISOString() : null,
  };
}
