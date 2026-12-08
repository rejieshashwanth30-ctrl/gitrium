import {
  DeveloperProfile,
  Repository,
  Skill,
  SkillEvidence,
  IntegritySignal,
  AnalysisReport,
  CareerMatch,
  EvidenceStrength,
} from "@/types";
import { StructuredAIInsights } from "@/lib/intelligence/aiLayer";

export interface ContributionData {
  totalCommits: number;
  totalPRs: number;
  totalContributions: number;
  windowContributions?: number;
  currentStreak: number;
  heatmapDays: Array<{ date: string; count: number; level: number }>;
  distribution: Array<{
    id: string;
    name: string;
    fullName: string;
    primaryLanguage: string | null;
    commitCount: number;
    prCount: number;
    percentage: number;
  }>;
  repositoriesCount: number;
}

export interface DashboardSummaryData {
  developerName: string;
  githubConnected: boolean;
  githubUsername: string;
  connectionStatus?: string;
  lastSyncedAt?: string | null;
  latestSyncStatus?: string | null;
  latestSyncError?: string | null;
  repositoriesCount: number;
  totalCommits: number;
  totalPRs: number;
  totalContributions: number;
  technologiesCount: number;
  skillsCount: number;
  evidenceSignalsCount: number;
  integrityScore: number;
  recentRepositories: Repository[];
  topSkills: Skill[];
}

export interface IGitriumService {
  getProfile(): Promise<DeveloperProfile | null>;
  getDashboardSummary(): Promise<DashboardSummaryData | null>;
  getRepositories(query?: string, language?: string): Promise<Repository[]>;
  getRepositoryById(id: string): Promise<Repository | null>;
  getSkills(): Promise<Skill[]>;
  getSkillEvidence(skillId: string): Promise<SkillEvidence | null>;
  getIntegritySignals(): Promise<IntegritySignal[]>;
  getCareerMatches(): Promise<CareerMatch[]>;
  getAnalysisReport(id: string): Promise<AnalysisReport | null>;
  getContributions(): Promise<ContributionData | null>;
  getEvidenceGraph(): Promise<any | null>;
  searchRepositories(query: string, language?: string): Promise<Repository[]>;
  triggerGitHubSync(): Promise<{ success: boolean; message: string }>;
  selectRepositories(repositoryIds: string[]): Promise<{ success: boolean; selectedCount: number }>;
  generateReport(repositoryId?: string, repositoryIds?: string[]): Promise<{ success: boolean; reportId: string }>;
  getAIInsights(forceRefresh?: boolean): Promise<StructuredAIInsights | null>;
  clearCache(prefix?: string): void;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

class ProductionGitriumApiService implements IGitriumService {
  private cache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Promise<any>>();
  private readonly DEFAULT_TTL = 30_000; // 30 seconds
  private activeUserId: string | null = null;

  private getCached<T>(key: string): T | null {
    const namespacedKey = this.activeUserId ? `${this.activeUserId}:${key}` : key;
    const entry = this.cache.get(namespacedKey);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > this.DEFAULT_TTL) {
      this.cache.delete(namespacedKey);
      return null;
    }
    return entry.data;
  }

  private setCache<T>(key: string, data: T) {
    const namespacedKey = this.activeUserId ? `${this.activeUserId}:${key}` : key;
    this.cache.set(namespacedKey, { data, timestamp: Date.now() });
  }

  public clearCache(prefix?: string) {
    if (prefix) {
      const matchPrefix = this.activeUserId ? `${this.activeUserId}:${prefix}` : prefix;
      this.cache.forEach((_, key) => {
        if (key.startsWith(matchPrefix) || key.startsWith(prefix)) {
          this.cache.delete(key);
        }
      });
    } else {
      this.cache.clear();
    }
    this.inFlight.clear();
  }

  private async fetchWithCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
    const namespacedKey = this.activeUserId ? `${this.activeUserId}:${key}` : key;
    const cached = this.getCached<T>(key);
    if (cached !== null) {
      return cached;
    }

    if (this.inFlight.has(namespacedKey)) {
      return this.inFlight.get(namespacedKey) as Promise<T>;
    }

    const promise = fetcher()
      .then((data) => {
        if (data !== null && data !== undefined) {
          this.setCache(key, data);
        }
        return data;
      })
      .finally(() => {
        this.inFlight.delete(namespacedKey);
      });

    this.inFlight.set(namespacedKey, promise);
    return promise;
  }

  async getProfile(): Promise<DeveloperProfile | null> {
    return this.fetchWithCache("profile", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/auth/profile", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.profile) {
              const p = data.profile;
              if (p.id) {
                if (this.activeUserId && this.activeUserId !== p.id) {
                  // User switched: purge all cached data from previous user immediately
                  this.clearCache();
                }
                this.activeUserId = p.id;
              }
              const ghStats = p.githubAccountStats;
              return {
                user: {
                  id: p.id,
                  name: p.displayName || p.username || "Developer",
                  username: p.username || "developer",
                  email: p.email || "",
                  avatarUrl: p.avatarUrl || "",
                  bio: p.bio || "",
                  location: p.location || "",
                  website: p.website || "",
                  company: p.company || "",
                  isVerified: Boolean(p.isVerified),
                  tier: (p.tier as "Free" | "Pro" | "Enterprise") || "Free",
                  createdAt: p.createdAt || "",
                  joinedDate: p.createdAt ? p.createdAt.slice(0, 10) : "",
                },
                github: {
                  id: p.id,
                  userId: p.id,
                  username: p.githubUsername || "",
                  profileUrl: p.githubUsername ? `https://github.com/${p.githubUsername}` : "",
                  avatarUrl: p.avatarUrl || "",
                  publicRepos: ghStats?.publicRepos || 0,
                  totalCommits: ghStats?.totalCommits || 0,
                  totalPRs: ghStats?.totalPRs || 0,
                  followers: ghStats?.followers || 0,
                  following: ghStats?.following || 0,
                  accountAgeYears: ghStats?.accountAgeYears || 0,
                  connectionStatus: p.githubConnected ? "connected" : "disconnected",
                  lastSyncedAt: p.lastSyncedAt || ghStats?.lastSyncedAt || "",
                },
                evidenceScore: 0,
                evidenceStrength: "Moderate Evidence",
                keyStats: {
                  repositories: 0,
                  commits: ghStats?.totalCommits || 0,
                  pullRequests: ghStats?.totalPRs || 0,
                  projects: 0,
                  skillsVerified: 0,
                  evidenceDataPoints: 0,
                },
                metrics: {
                  totalContributions: (ghStats?.totalCommits || 0) + (ghStats?.totalPRs || 0),
                  repositoriesCount: 0,
                  technologiesCount: 0,
                  skillsCount: 0,
                  overallIntegrityScore: 0,
                  evidenceSignalsCount: 0,
                },
                skills: [],
                topProjects: [],
                integritySignals: [],
                careerMatches: [],
                recentActivity: [],
              };
            }
          }
        }
      } catch (e) {
        console.warn("Profile API query error:", e);
      }
      return null;
    });
  }

  async getDashboardSummary(): Promise<DashboardSummaryData | null> {
    return this.fetchWithCache("dashboard_summary", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/dashboard/summary", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            return {
              developerName: data.developerName || "Developer",
              githubConnected: !!data.githubConnected,
              githubUsername: data.githubUsername || "developer",
              connectionStatus: data.connectionStatus || (data.githubConnected ? "connected" : "disconnected"),
              lastSyncedAt: data.lastSyncedAt || null,
              latestSyncStatus: data.latestSyncStatus || null,
              latestSyncError: data.latestSyncError || null,
              repositoriesCount: data.repositoriesCount || 0,
              totalCommits: data.totalCommits || 0,
              totalPRs: data.totalPRs || 0,
              totalContributions: data.totalContributions || 0,
              technologiesCount: data.technologiesCount || 0,
              skillsCount: data.skillsCount || 0,
              evidenceSignalsCount: data.evidenceSignalsCount || 0,
              integrityScore: typeof data.integrityScore === "number" ? data.integrityScore : 0,
              recentRepositories: (data.recentRepositories || []).map((r: any) => ({
                id: r.id,
                name: r.name,
                fullName: r.fullName,
                description: r.description || "Repository indexed from GitHub",
                isPrivate: r.isPrivate,
                isFork: false,
                primaryLanguage: r.primaryLanguage || "Unknown",
                technologies: (r.technologies || []).map((t: any) => ({
                  id: t.id,
                  name: t.name,
                  category: t.category,
                  color: "#159A72",
                })),
                stars: r.stars || 0,
                forks: 0,
                watchers: 0,
                openIssues: 0,
                lastActivity: r.updatedAt || r.createdAt || "",
                createdAt: r.createdAt || "",
                commitCount: r.commitCount || 0,
                prCount: r.prCount || 0,
                linesOfCode: 0,
                complexity: "Moderate" as const,
                evidenceStrength: r.evidenceStrength || "Moderate Evidence",
                architectureType: "Modular Architecture",
                testCoverageEstimate: "N/A",
                documentationScore: 0,
                analysisStatus: "completed" as const,
                isSelected: r.isSelected ?? true,
              })),
              topSkills: (data.topSkills || []).map((s: any) => ({
                id: s.id,
                name: s.name,
                category: s.category,
                proficiencyScore: s.proficiencyScore,
                evidenceStrength: s.evidenceStrength,
                evidenceCount: s.evidenceCount,
                projectCount: s.projectCount,
                confidence: 90,
                lastObserved: new Date().toISOString(),
                relatedTechnologies: [],
                evidenceSummary: "",
              })),
            };
          }
        }
      } catch (e) {
        console.warn("Dashboard summary API query error:", e);
      }
      return null;
    });
  }

  async getRepositories(query?: string, language?: string): Promise<Repository[]> {
    const key = `repos_${query || ""}_${language || ""}`;
    return this.fetchWithCache(key, async () => {
      try {
        if (typeof window !== "undefined") {
          const url = new URL("/api/repositories", window.location.origin);
          if (query) url.searchParams.set("query", query);
          if (language && language !== "All") url.searchParams.set("language", language);

          const res = await fetch(url.toString(), { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.repositories)) {
              return data.repositories.map((r: any) => ({
                id: r.id,
                name: r.name,
                fullName: r.fullName,
                description: r.description || "Audited production codebase",
                isPrivate: r.isPrivate,
                isFork: r.isFork,
                primaryLanguage: r.primaryLanguage || "TypeScript",
                technologies: (r.technologies || []).map((t: any) => ({
                  id: t.id,
                  name: t.name,
                  category: t.category,
                  color: "#159A72",
                })),
                stars: r.stars || 0,
                forks: r.forks || 0,
                watchers: r.watchers || 0,
                openIssues: r.openIssues || 0,
                lastActivity: r.updatedAt || r.createdAt,
                createdAt: r.createdAt,
                commitCount: r.commitCount || (Array.isArray(r.commits) ? r.commits.length : 0),
                prCount: r.prCount || (Array.isArray(r.pullRequests) ? r.pullRequests.length : 0),
                linesOfCode: r.linesOfCode || 0,
                complexity: r.complexity || "Moderate",
                evidenceStrength: r.evidenceStrength || "Moderate Evidence",
                architectureType: r.architectureType || "Modular Layered Architecture",
                testCoverageEstimate: r.testCoverageEstimate || "N/A",
                documentationScore: r.documentationScore || 0,
                analysisStatus: r.analysisStatus || "completed",
                isSelected: r.isSelected ?? true,
              }));
            }
          }
        }
      } catch (e) {
        console.warn("Repositories API query error:", e);
      }
      return [];
    });
  }

  async getRepositoryById(id: string): Promise<Repository | null> {
    return this.fetchWithCache(`repo_${id}`, async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch(`/api/repositories/${encodeURIComponent(id)}`, { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.repository) {
              const r = data.repository;
              return {
                id: r.id,
                name: r.name,
                fullName: r.fullName,
                description: r.description || "Audited production codebase",
                isPrivate: r.isPrivate,
                isFork: r.isFork,
                primaryLanguage: r.primaryLanguage || "TypeScript",
                technologies: (r.technologies || []).map((t: any) => ({
                  id: t.id,
                  name: t.name,
                  category: t.category,
                  color: "#159A72",
                })),
                stars: r.stars || 0,
                forks: r.forks || 0,
                watchers: r.watchers || 0,
                openIssues: r.openIssues || 0,
                lastActivity: r.updatedAt || r.createdAt,
                createdAt: r.createdAt,
                commitCount: r.commitCount || (Array.isArray(r.commits) ? r.commits.length : 0),
                prCount: r.prCount || (Array.isArray(r.pullRequests) ? r.pullRequests.length : 0),
                linesOfCode: r.linesOfCode || 0,
                complexity: r.complexity || "Moderate",
                evidenceStrength: r.evidenceStrength || "Moderate Evidence",
                architectureType: r.architectureType || "Modular Architecture",
                testCoverageEstimate: r.testCoverageEstimate || "N/A",
                documentationScore: r.documentationScore || 0,
                analysisStatus: r.analysisStatus || "completed",
                isSelected: r.isSelected ?? true,
              };
            }
          }
        }
      } catch (e) {
        console.warn("Repository detail API lookup error:", e);
      }
      return null;
    });
  }

  async getSkills(): Promise<Skill[]> {
    return this.fetchWithCache("skills", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/skills", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.skills)) {
              return data.skills.map((s: any) => ({
                id: s.id,
                name: s.name,
                category: s.category,
                proficiencyScore: s.proficiencyScore,
                evidenceStrength: s.evidenceStrength,
                evidenceCount: s.evidenceCount,
                projectCount: s.projectCount,
                confidence: s.confidence || 90,
                lastObserved: s.lastObserved || new Date().toISOString(),
                relatedTechnologies: s.relatedTechnologies || [],
                evidenceSummary: s.evidenceSummary || "",
              }));
            }
          }
        }
      } catch (e) {
        console.warn("Skills API query error:", e);
      }
      return [];
    });
  }

  async getSkillEvidence(skillId: string): Promise<SkillEvidence | null> {
    return this.fetchWithCache(`skill_evidence_${skillId}`, async () => {
      try {
        const skills = await this.getSkills();
        const sk = skills.find((s) => s.id === skillId || s.name.toLowerCase() === skillId.toLowerCase());
        if (sk) {
          return {
            skillId: sk.id,
            skillName: sk.name,
            category: sk.category,
            score: sk.proficiencyScore,
            strength: sk.evidenceStrength,
            totalRepositories: sk.projectCount,
            totalCommits: sk.evidenceCount,
            totalPullRequests: 0,
            totalPRs: 0,
            activeMonths: 0,
            firstObserved: sk.lastObserved ? sk.lastObserved.slice(0, 10) : "",
            lastObserved: sk.lastObserved ? sk.lastObserved.slice(0, 10) : "",
            testingDetected: false,
            productionDeploymentDetected: false,
            architecturePatterns: ["Evidence-Backed Repository Index"],
            relatedTechnologies: sk.relatedTechnologies || [],
            evidenceNodes: [],
            breakdownByRepo: [],
          };
        }
      } catch (e) {
        console.warn("Skill evidence query error:", e);
      }
      return null;
    });
  }

  async getIntegritySignals(): Promise<IntegritySignal[]> {
    const data = await this.getIntegrityData();
    return data.signals;
  }

  async getIntegrityData(): Promise<{
    overallScore: number;
    evidenceStrength: EvidenceStrength;
    evidenceDescription: string;
    signals: IntegritySignal[];
    repositoriesCount: number;
    totalCommits: number;
    totalPRs: number;
    verifiedSignalsCount: number;
    activeProjectsCount: number;
  }> {
    return this.fetchWithCache("integrity_data", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/integrity", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            const rawSignals = Array.isArray(data.signals) ? data.signals : [];
            const mappedSignals: IntegritySignal[] = rawSignals.map((s: any) => ({
              id: s.id,
              name: s.name || s.category,
              category: s.category || s.name,
              score: s.score,
              label: s.label || (s.score >= 80 ? "Strong Evidence" : s.score >= 50 ? "Moderate Evidence" : "Limited Evidence"),
              description: s.evidenceText || s.description,
              findings: s.findings || [],
              confidenceInterval: s.confidenceInterval || "High Evidence Confidence",
              whatGitriumSaw: s.whatGitriumSaw,
              whatThisMeans: s.whatThisMeans,
              metricLabel: s.metricLabel,
              metricValue: s.metricValue,
              status: s.status,
            }));

            return {
              overallScore: typeof data.overallScore === "number" ? data.overallScore : 0,
              evidenceStrength: (data.evidenceStrength as EvidenceStrength) || "Strong Evidence",
              evidenceDescription: data.evidenceDescription || "Most available signals support this assessment.",
              signals: mappedSignals,
              repositoriesCount: typeof data.repositoriesCount === "number" ? data.repositoriesCount : 0,
              totalCommits: typeof data.totalCommits === "number" ? data.totalCommits : 0,
              totalPRs: typeof data.totalPRs === "number" ? data.totalPRs : 0,
              verifiedSignalsCount: typeof data.verifiedSignalsCount === "number" ? data.verifiedSignalsCount : mappedSignals.filter(s => s.score >= 70).length,
              activeProjectsCount: typeof data.activeProjectsCount === "number" ? data.activeProjectsCount : data.repositoriesCount || 0,
            };
          }
        }
      } catch (e) {
        console.warn("Integrity API query error:", e);
      }
      return {
        overallScore: 0,
        evidenceStrength: "Limited Evidence",
        evidenceDescription: "Gitrium has limited evidence available for this area.",
        signals: [],
        repositoriesCount: 0,
        totalCommits: 0,
        totalPRs: 0,
        verifiedSignalsCount: 0,
        activeProjectsCount: 0,
      };
    });
  }

  async getCareerMatches(): Promise<CareerMatch[]> {
    return this.fetchWithCache("career_matches", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/career", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.matches)) {
              return data.matches.map((m: any, idx: number) => ({
                id: `match_${idx}`,
                roleTitle: m.roleTitle || "Software Engineer",
                roleDescription: m.roleDescription || "Engineering role identified through codebase analysis.",
                matchPercentage: typeof m.matchPercentage === "number" ? m.matchPercentage : (m.alignmentScore || 0),
                alignment: m.alignment || m.matchConfidence || "Developing",
                demonstratedSkills: Array.isArray(m.demonstratedSkills) ? m.demonstratedSkills : (m.strengths || []),
                evidenceBackedStrengths: Array.isArray(m.evidenceBackedStrengths)
                  ? m.evidenceBackedStrengths
                  : (Array.isArray(m.strengths) ? m.strengths.map((s: string) => `Demonstrated implementation in ${s}`) : []),
                missingEvidenceAreas: Array.isArray(m.missingEvidenceAreas)
                  ? m.missingEvidenceAreas
                  : (Array.isArray(m.skillGaps) ? m.skillGaps : []),
                recommendedProjects: Array.isArray(m.recommendedProjects) ? m.recommendedProjects : [],
              }));
            }
          }
        }
      } catch (e) {
        console.warn("Career API query error:", e);
      }
      return [];
    });
  }

  async getAnalysisReport(id: string): Promise<AnalysisReport | null> {
    return this.fetchWithCache(`report_${id}`, async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch(`/api/reports/${encodeURIComponent(id)}`, { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.report) {
              const r = data.report;
              const fullData = r.fullData || {};
              const repo = r.repository;

              const commitsCount = fullData.totalCommits || (repo ? repo.commitCount : 0);
              const prsCount = fullData.totalPRs ?? (repo ? repo.prCount : 0);
              const computedScore = typeof fullData.overallEvidenceScore === "number"
                ? fullData.overallEvidenceScore
                : typeof fullData.overallScore === "number"
                ? fullData.overallScore
                : 0;
              const computedStrength: EvidenceStrength = computedScore >= 80 ? "Strong Evidence" : computedScore >= 50 ? "Moderate Evidence" : "Limited Evidence";

              return {
                id: r.id,
                repositoryId: r.repositoryId || (repo ? repo.id : "all_repos"),
                repositoryName: repo ? repo.name : (fullData.repositoryScope?.[0]?.name || "Aggregated Workspace"),
                owner: repo ? repo.owner || "Developer" : (fullData.developerName || "Developer"),
                generatedAt: r.createdAt || "",
                overallEvidenceScore: computedScore,
                overallIntegrityScore: computedScore,
                evidenceStrength: computedStrength,
                summary: r.summary || fullData.ai?.engineeringSummary || "",
                primaryArchetype: "Developer Evidence Audit",
                totalCommitsAnalyzed: commitsCount,
                totalPRsAnalyzed: prsCount,
                linesOfCodeAnalyzed: repo ? repo.linesOfCode || 0 : 0,
                repositoryStats: {
                  totalCommits: commitsCount,
                  totalContributors: 1,
                  primaryLanguage: repo ? repo.primaryLanguage || "Unknown" : "Multi-Language",
                  linesOfCode: repo ? repo.linesOfCode || 0 : 0,
                  architectureType: repo?.architectureType || "Observed Repository Structure",
                  documentationScore: repo?.documentationScore || 0,
                  testRatio: "N/A",
                },
                skillBreakdown: fullData.skills || [],
                integrityBreakdown: {
                  overallScore: computedScore,
                  signals: Array.isArray(fullData.integritySignals) ? fullData.integritySignals : [],
                  note: "Derived strictly from stored repository and commit evidence.",
                },
                recommendations: Array.isArray(fullData.ai?.recommendedNextSteps)
                  ? fullData.ai.recommendedNextSteps.map((s: any) => s.title || s.reason || "").filter(Boolean)
                  : [],
                architecturalFindings: [
                  `Evidence compiled across ${fullData.repositoryScope ? fullData.repositoryScope.length : 1} codebases and ${commitsCount} recorded commits`,
                ],
                topDemonstratedSkills: fullData.skills || [],
                codeIntegrity: {
                  overallScore: computedScore,
                  signals: Array.isArray(fullData.integritySignals) ? fullData.integritySignals : [],
                },
                summaryNarrative: r.summary || fullData.ai?.engineeringSummary || "",
                evidenceTraceabilityHash: r.reportHash,
              };
            }
          }
        }
      } catch (e) {
        console.warn("Report API query error:", e);
      }
      return null;
    });
  }

  async getContributions(): Promise<ContributionData | null> {
    return this.fetchWithCache("contributions", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/contributions", { cache: "no-store" });
          if (res.ok) {
            return await res.json();
          }
        }
      } catch (e) {
        console.warn("Contributions API query error:", e);
      }
      return null;
    });
  }

  async getEvidenceGraph(): Promise<any | null> {
    return this.fetchWithCache("evidence_graph", async () => {
      try {
        if (typeof window !== "undefined") {
          const res = await fetch("/api/evidence/graph", { cache: "no-store" });
          if (res.ok) {
            return await res.json();
          }
        }
      } catch (e) {
        console.warn("Evidence graph API query error:", e);
      }
      return null;
    });
  }

  async searchRepositories(query: string, language?: string): Promise<Repository[]> {
    return this.getRepositories(query, language);
  }

  private activeSyncPromise: Promise<{ success: boolean; message: string; status?: string; skipped?: boolean; reason?: string }> | null = null;

  async triggerGitHubSync(options?: {
    mode?: "auto" | "manual";
  }): Promise<{ success: boolean; message: string; status?: string; skipped?: boolean; reason?: string }> {
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }

    const endpoint = options?.mode === "auto" ? "/api/github/sync?mode=auto" : "/api/github/sync";
    this.activeSyncPromise = (async () => {
      try {
        this.clearCache();
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const data = await res.json();
        this.clearCache();
        return {
          success: Boolean(res.ok && data.success),
          message: data.message || data.error || (res.ok ? "GitHub sync complete" : "GitHub sync failed"),
          status: data.status || (res.ok ? "SYNCED" : "FAILED"),
          skipped: Boolean(data.skipped),
          reason: data.reason,
        };
      } catch (e: any) {
        this.clearCache();
        return { success: false, message: e?.message || "GitHub sync failed", status: "FAILED" };
      } finally {
        this.activeSyncPromise = null;
      }
    })();

    return this.activeSyncPromise;
  }

  async selectRepositories(repositoryIds: string[]): Promise<{ success: boolean; selectedCount: number }> {
    try {
      this.clearCache();
      const res = await fetch("/api/repositories/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryIds }),
      });
      const data = await res.json();
      this.clearCache();
      return {
        success: res.ok && data.success,
        selectedCount: data.selectedCount || 0,
      };
    } catch (e: any) {
      this.clearCache();
      return { success: false, selectedCount: 0 };
    }
  }

  async generateReport(repositoryId?: string, repositoryIds?: string[]): Promise<{ success: boolean; reportId: string }> {
    try {
      this.clearCache();
      const res = await fetch("/api/reports/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId, repositoryIds }),
      });
      const data = await res.json();
      this.clearCache();
      return {
        success: res.ok && data.success,
        reportId: data.reportId || "",
      };
    } catch (e: any) {
      this.clearCache();
      return { success: false, reportId: "" };
    }
  }

  async getAIInsights(forceRefresh: boolean = false): Promise<StructuredAIInsights | null> {
    if (!forceRefresh) {
      const cached = this.getCached<StructuredAIInsights>("ai_insights_cache");
      if (cached) return cached;
    }
    try {
      const url = forceRefresh ? "/api/intelligence?force=true" : "/api/intelligence";
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.insights) {
        this.setCache("ai_insights_cache", data.insights);
        return data.insights;
      }
      return null;
    } catch (e) {
      console.warn("Failed to fetch AI insights:", e);
      return null;
    }
  }

  async getCodeDefenseOverview(): Promise<{ repositories: any[]; sessions: any[] } | null> {
    try {
      const res = await fetch("/api/code-defense", { cache: "no-store" });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.warn("Code Defense overview fetch error:", e);
      return null;
    }
  }

  async startCodeDefenseSession(repositoryId: string): Promise<{
    success: boolean;
    session?: any;
    error?: string;
    code?: string;
  }> {
    try {
      const res = await fetch("/api/code-defense/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data?.error || "Code Defense is temporarily unavailable. Your repository data is safe.",
          code: data?.code,
        };
      }
      return { success: true, session: data.session };
    } catch {
      return {
        success: false,
        error: "Code Defense is temporarily unavailable. Your repository data is safe.",
      };
    }
  }

  async getCodeDefenseSession(sessionId: string): Promise<any | null> {
    try {
      const res = await fetch(`/api/code-defense/session/${encodeURIComponent(sessionId)}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.session || null;
    } catch {
      return null;
    }
  }

  async submitCodeDefenseAnswer(
    sessionId: string,
    payload: { questionId: string; answer: string; completeEarly?: boolean }
  ): Promise<{
    success: boolean;
    answer?: any;
    sessionCompleted?: boolean;
    error?: string;
    code?: string;
  }> {
    try {
      const res = await fetch(
        `/api/code-defense/session/${encodeURIComponent(sessionId)}/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data?.error || "Failed to evaluate answer.",
          code: data?.code,
        };
      }
      return data;
    } catch {
      return {
        success: false,
        error: "Network interruption. Your text has been preserved — please retry submitting.",
      };
    }
  }

  async updateCodeDefenseSession(
    sessionId: string,
    payload: { action?: "complete" | "expire"; isPubliclyShared?: boolean }
  ): Promise<{ success: boolean; session?: any; error?: string }> {
    try {
      const res = await fetch(`/api/code-defense/session/${encodeURIComponent(sessionId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data?.error || "Failed to update session." };
      }
      return { success: true, session: data.session };
    } catch {
      return { success: false, error: "Network error updating session." };
    }
  }
}

export const gitriumApi = new ProductionGitriumApiService();
