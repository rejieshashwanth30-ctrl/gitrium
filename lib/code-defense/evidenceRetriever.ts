import { prisma } from "@/lib/db/prisma";
import { computeStateHash, sanitizeUntrustedText } from "./security";
import { EvidenceReference, RepositoryDefenseEvidence } from "./types";

export interface DefenseEligibilityResult {
  eligible: boolean;
  reason?: string;
  evidenceCoverage: string;
  factCount: number;
  inferenceCount: number;
}

/**
 * Assesses whether a repository has sufficient verified Gitrium evidence to run Code Defense.
 * Never allows starting against an unindexed or still-syncing repository.
 */
export function assessDefenseEligibility(
  evidence: RepositoryDefenseEvidence | null
): DefenseEligibilityResult {
  if (!evidence) {
    return {
      eligible: false,
      reason: "Complete repository analysis before starting Code Defense.",
      evidenceCoverage: "Unavailable",
      factCount: 0,
      inferenceCount: 0,
    };
  }

  const { repository, technologies, languages, commits, projectAnalysis, factItems, inferenceItems } =
    evidence;

  if (repository.analysisStatus !== "completed") {
    return {
      eligible: false,
      reason: "Complete repository analysis before starting Code Defense.",
      evidenceCoverage: "Analyzing",
      factCount: factItems.length,
      inferenceCount: inferenceItems.length,
    };
  }

  const hasCommits = repository.commitCount >= 1 || commits.length >= 1;
  const hasStackEvidence =
    technologies.length >= 1 || languages.length >= 1 || Boolean(projectAnalysis);

  if (!hasCommits || !hasStackEvidence || factItems.length < 2) {
    return {
      eligible: false,
      reason: "Complete repository analysis before starting Code Defense.",
      evidenceCoverage: "Insufficient",
      factCount: factItems.length,
      inferenceCount: inferenceItems.length,
    };
  }

  const coverageScore =
    (hasCommits ? 1 : 0) +
    (technologies.length > 0 ? 1 : 0) +
    (languages.length > 0 ? 1 : 0) +
    (projectAnalysis ? 1 : 0);

  return {
    eligible: true,
    evidenceCoverage: coverageScore >= 3 ? "High Coverage" : "Verified Coverage",
    factCount: factItems.length,
    inferenceCount: inferenceItems.length,
  };
}

/**
 * Retrieves real verified repository evidence for a single repository owned by userId.
 */
export async function retrieveRepositoryDefenseEvidence(
  userId: string,
  repositoryId: string
): Promise<RepositoryDefenseEvidence | null> {
  const repo = await prisma.repository.findFirst({
    where: { id: repositoryId, userId },
    include: {
      languages: { orderBy: { percentage: "desc" } },
      technologies: { orderBy: { confidence: "desc" } },
      commits: {
        orderBy: { authorDate: "desc" },
        take: 12,
      },
      pullRequests: {
        orderBy: { createdAt: "desc" },
        take: 6,
      },
      projectAnalysis: true,
    },
  });

  if (!repo) return null;

  const commitSha =
    repo.commits[0]?.sha ||
    computeStateHash([
      repo.id,
      String(repo.commitCount),
      repo.updatedAt.toISOString(),
    ]);

  const analysisVersion = computeStateHash([
    commitSha,
    String(repo.commitCount),
    String(repo.prCount),
    String(repo.technologies.length),
    repo.projectAnalysis?.analyzedAt?.toISOString() || repo.updatedAt.toISOString(),
  ]);

  const factItems: EvidenceReference[] = [];
  const inferenceItems: EvidenceReference[] = [];

  factItems.push({
    evidenceId: `repo:${repo.id}`,
    sourceType: "Repository",
    label: `Repository ${repo.name}`,
    detail: `${repo.commitCount} commits, ${repo.prCount} pull requests, primary language ${
      repo.primaryLanguage || "Unspecified"
    }${repo.architectureType ? `, architecture: ${sanitizeUntrustedText(repo.architectureType, 80)}` : ""}.`,
    confidence: "FACT",
  });

  repo.languages.slice(0, 4).forEach((lang) => {
    factItems.push({
      evidenceId: `lang:${lang.name}`,
      sourceType: "Language",
      label: `Language: ${lang.name} (${Math.round(lang.percentage)}%)`,
      detail: `${lang.name} accounts for ${lang.percentage.toFixed(1)}% of detected code bytes.`,
      confidence: "FACT",
    });
  });

  repo.technologies.slice(0, 8).forEach((tech) => {
    factItems.push({
      evidenceId: `tech:${tech.name}`,
      sourceType: "Technology",
      label: `${tech.category}: ${tech.name}`,
      detail: `Verified ${tech.category.toLowerCase()} dependency ${tech.name} (confidence ${Math.round(
        tech.confidence * 100
      )}%).`,
      confidence: "FACT",
    });
  });

  const meaningfulCommits = repo.commits
    .map((c) => ({
      ...c,
      cleanMsg: sanitizeUntrustedText(c.message.split("\n")[0], 140),
    }))
    .filter((c) => c.cleanMsg.length > 4);

  meaningfulCommits.slice(0, 4).forEach((c) => {
    factItems.push({
      evidenceId: `commit:${c.sha.slice(0, 10)}`,
      sourceType: "Commit",
      label: `Commit ${c.sha.slice(0, 7)}: "${c.cleanMsg}"`,
      detail: `Modified ${c.filesChanged} files (+${c.additions}/-${c.deletions} lines).`,
      confidence: "FACT",
    });
  });

  repo.pullRequests.slice(0, 3).forEach((pr) => {
    factItems.push({
      evidenceId: `pr:${pr.number}`,
      sourceType: "PullRequest",
      label: `PR #${pr.number}: "${sanitizeUntrustedText(pr.title, 120)}"`,
      detail: `State: ${pr.state}, ${pr.changedFiles} files changed (+${pr.additions}/-${pr.deletions}).`,
      confidence: "FACT",
    });
  });

  if (repo.projectAnalysis) {
    factItems.push({
      evidenceId: `analysis:${repo.projectAnalysis.id}`,
      sourceType: "ProjectAnalysis",
      label: `Structural Analysis (Modularity ${repo.projectAnalysis.modularityScore}/100)`,
      detail: `Complexity score ${repo.projectAnalysis.complexityScore}/100${
        repo.projectAnalysis.architecturalPatterns.length > 0
          ? `; patterns: ${repo.projectAnalysis.architecturalPatterns.slice(0, 4).join(", ")}`
          : ""
      }.`,
      confidence: "FACT",
    });
  }

  // Multi-signal INFERENCE items (never UNKNOWN, always supported by 2+ facts)
  if (repo.technologies.length >= 2) {
    const techList = repo.technologies
      .slice(0, 4)
      .map((t) => t.name)
      .join(", ");
    inferenceItems.push({
      evidenceId: `inf:stack-${repo.id}`,
      sourceType: "Technology",
      label: `Multi-layer stack (${techList})`,
      detail: `Based on the structure Gitrium found (${techList}), the repository separates responsibilities across distinct technical layers.`,
      confidence: "INFERENCE",
    });
  }

  if (repo.commitCount >= 5) {
    inferenceItems.push({
      evidenceId: `inf:evolution-${repo.id}`,
      sourceType: "Commit",
      label: `Iterative evolution (${repo.commitCount} commits)`,
      detail: `Based on ${repo.commitCount} recorded commits, the codebase evolved across multiple iterations rather than a single commit dump.`,
      confidence: "INFERENCE",
    });
  }

  const detectedTechNames = Array.from(
    new Set([
      ...repo.technologies.map((t) => t.name),
      ...repo.languages.map((l) => l.name),
      ...(repo.primaryLanguage ? [repo.primaryLanguage] : []),
    ])
  );

  return {
    repository: {
      id: repo.id,
      userId: repo.userId,
      name: repo.name,
      fullName: repo.fullName,
      description: sanitizeUntrustedText(repo.description, 400),
      isPrivate: repo.isPrivate,
      primaryLanguage: repo.primaryLanguage || repo.languages[0]?.name || "Software",
      architectureType: sanitizeUntrustedText(repo.architectureType, 120) || "Modular Architecture",
      complexity: repo.complexity,
      commitCount: repo.commitCount,
      prCount: repo.prCount,
      linesOfCode: repo.linesOfCode,
      testCoverageEstimate: repo.testCoverageEstimate,
      documentationScore: repo.documentationScore,
      analysisStatus: repo.analysisStatus,
      updatedAt: repo.updatedAt,
      pushedAt: repo.pushedAt,
    },
    languages: repo.languages.map((l) => ({ name: l.name, percentage: l.percentage })),
    technologies: repo.technologies.map((t) => ({
      name: t.name,
      category: t.category,
      confidence: t.confidence,
    })),
    commits: repo.commits.map((c) => ({
      sha: c.sha,
      message: sanitizeUntrustedText(c.message, 200),
      filesChanged: c.filesChanged,
      additions: c.additions,
      deletions: c.deletions,
      primarySkill: c.primarySkill,
      authorDate: c.authorDate,
    })),
    pullRequests: repo.pullRequests.map((p) => ({
      number: p.number,
      title: sanitizeUntrustedText(p.title, 160),
      state: p.state,
      changedFiles: p.changedFiles,
      additions: p.additions,
      deletions: p.deletions,
    })),
    projectAnalysis: repo.projectAnalysis
      ? {
          complexityScore: repo.projectAnalysis.complexityScore,
          modularityScore: repo.projectAnalysis.modularityScore,
          testCoverage: repo.projectAnalysis.testCoverage,
          architecturalPatterns: repo.projectAnalysis.architecturalPatterns,
          analyzedAt: repo.projectAnalysis.analyzedAt,
        }
      : null,
    commitSha,
    analysisVersion,
    factItems,
    inferenceItems,
    detectedTechNames,
  };
}
