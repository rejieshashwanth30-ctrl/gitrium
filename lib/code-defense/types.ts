export type DefenseEpistemicType = "FACT" | "INFERENCE";

export type DefenseQuestionCategory =
  | "Architecture"
  | "Technical Decision"
  | "Change / Trade-off";

export type AnswerClassification =
  | "understands_decision"
  | "partially_understands"
  | "does_not_know"
  | "inherited_implementation"
  | "conflicts_with_evidence";

export interface EvidenceReference {
  evidenceId: string;
  sourceType:
    | "Repository"
    | "Technology"
    | "Language"
    | "Commit"
    | "PullRequest"
    | "ProjectAnalysis"
    | "EvidenceGraphNode";
  label: string;
  detail: string;
  confidence: DefenseEpistemicType;
}

export interface RepositoryDefenseEvidence {
  repository: {
    id: string;
    userId: string;
    name: string;
    fullName: string;
    description: string;
    isPrivate: boolean;
    primaryLanguage: string;
    architectureType: string;
    complexity: string;
    commitCount: number;
    prCount: number;
    linesOfCode: number;
    testCoverageEstimate: string | null;
    documentationScore: number;
    analysisStatus: string;
    updatedAt: Date;
    pushedAt: Date | null;
  };
  languages: Array<{ name: string; percentage: number }>;
  technologies: Array<{ name: string; category: string; confidence: number }>;
  commits: Array<{
    sha: string;
    message: string;
    filesChanged: number;
    additions: number;
    deletions: number;
    primarySkill: string | null;
    authorDate: Date;
  }>;
  pullRequests: Array<{
    number: number;
    title: string;
    state: string;
    changedFiles: number;
    additions: number;
    deletions: number;
  }>;
  projectAnalysis: {
    complexityScore: number;
    modularityScore: number;
    testCoverage: string | null;
    architecturalPatterns: string[];
    analyzedAt: Date;
  } | null;
  commitSha: string;
  analysisVersion: string;
  factItems: EvidenceReference[];
  inferenceItems: EvidenceReference[];
  detectedTechNames: string[];
}

export interface DefenseQuestionDraft {
  questionNumber: number;
  category: DefenseQuestionCategory;
  epistemicType: DefenseEpistemicType;
  question: string;
  evidenceReferences: EvidenceReference[];
}

export interface AnswerEvaluationResult {
  classification: AnswerClassification;
  score: number;
  evaluation: string;
  evidenceAlignment: number;
  technicalUnderstanding: number;
  reasoning: number;
  tradeoffAwareness: number;
  specificity: number;
  provider: "gemini" | "openai" | "deterministic-engine";
}

export interface FinalDefenseAssessment {
  overallScore: number;
  architectureScore: number;
  reasoningScore: number;
  evidenceAlignmentScore: number;
  tradeoffScore: number;
  repositoryUnderstandingScore: number;
  verifiedReasoning: boolean;
  summary: string;
  verifiedStrengths: string[];
  areasToImprove: string[];
}
