"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { EvidenceStrengthBadge } from "@/components/ui/Badge";
import { ContributionHeatmap } from "@/components/charts/ContributionHeatmap";
import { DeveloperEvidenceGraph } from "@/components/graphs/DeveloperEvidenceGraph";
import { IntegrityScoreGauge } from "@/components/integrity/IntegrityScoreGauge";
import { AnalysisScannerModal } from "@/components/analysis/AnalysisScannerModal";
import { AiInterpretationSection } from "@/components/intelligence/AiInterpretationSection";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import { Repository, Skill } from "@/types";
import { StructuredAIInsights } from "@/lib/intelligence/aiLayer";
import {
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Cpu,
  Clock,
  Layers,
  CheckCircle2,
  GitCommit,
  GitFork,
  FileCode,
  Flame,
  AlertCircle,
  RefreshCw,
  Github,
  Loader2,
} from "lucide-react";

// ============================================================================
// 16. DASHBOARD PRIMARY AREA (Asymmetric Editorial Layout)
// Dominant work evidence number + surrounding telemetry
// ============================================================================
function DashboardHeaderAndTelemetry({
  onRunAnalysis,
  developerName,
  githubConnected,
  totalContributions,
  repositoriesCount,
  technologiesCount,
  skillsCount,
  evidenceSignalsCount,
  lastSyncedAt,
  latestSyncStatus,
  latestSyncError,
  isSyncing,
  syncPhase,
  onSync,
}: {
  onRunAnalysis: () => void;
  developerName: string;
  githubConnected: boolean;
  totalContributions: number;
  repositoriesCount: number;
  technologiesCount: number;
  skillsCount: number;
  evidenceSignalsCount: number;
  lastSyncedAt: string | null;
  latestSyncStatus: string | null;
  latestSyncError: string | null;
  isSyncing: boolean;
  syncPhase: "idle" | "connecting" | "syncing" | "ready" | "error";
  onSync: () => void;
}) {
  const isIncompleteSync =
    latestSyncStatus === "PARTIAL" ||
    latestSyncStatus === "FAILED" ||
    latestSyncStatus === "RATE_LIMITED" ||
    latestSyncStatus === "TOKEN_EXPIRED";

  return (
    <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 sm:p-8 text-[#F7F6F1] shadow-subtle space-y-7">
      {/* Top Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-[#24352C]">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {githubConnected ? (
              isSyncing ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#159A72]/50 text-[11px] font-mono font-medium text-[#159A72]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {syncPhase === "connecting" ? "Connecting to GitHub..." : "Syncing your repositories..."}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[11px] font-mono font-medium text-[#159A72]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#159A72] animate-pulse" />
                  {syncPhase === "ready" ? "Repositories ready" : "GitHub Connected"}
                </span>
              )
            ) : (
              <Link
                href="/github-connect"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#2E201B] border border-[#48281E] text-[11px] font-mono font-medium text-[#D97745] hover:bg-[#3D2922] transition-colors"
              >
                <AlertCircle className="w-3.5 h-3.5 text-[#D97745]" />
                GitHub Disconnected • Connect Account
              </Link>
            )}
            <span className="text-[11px] text-[#7A857E] font-mono">
              • {githubConnected ? (repositoriesCount > 0 ? `${repositoriesCount} projects connected` : isSyncing ? "Indexing repositories..." : "No repositories found yet") : "Connect GitHub to get started"}
            </span>
            {lastSyncedAt && (
              <span className="text-[11px] text-[#7A857E] font-mono">
                • Synced {new Date(lastSyncedAt).toLocaleString()}
              </span>
            )}
            {isIncompleteSync && (
              <span
                title={latestSyncError || "Previous sync was incomplete"}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#2E201B] border border-[#48281E] text-[10px] font-mono text-[#D97745]"
              >
                Sync {latestSyncStatus}: data may be incomplete
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F7F6F1] tracking-tight uppercase">
            YOUR WORK &amp; SKILLS
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#A8B3AC] max-w-xl font-sans">
            Gitrium studies your GitHub work and turns it into clear insights about your projects, skills, experience, and growth.
          </p>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
          <Button
            variant="emerald"
            size="md"
            onClick={onRunAnalysis}
            className="order-1 col-span-2 sm:col-span-1 gap-2 bg-[#087453] hover:bg-[#159A72] text-white border-none shadow-xs text-xs sm:text-sm h-10 px-4 justify-center"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Run Project Analysis</span>
          </Button>

          <Link href="/reports" className="order-2 col-span-1 w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              className="w-full border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[#F7F6F1] text-xs sm:text-sm h-10 px-3 sm:px-4 justify-center"
            >
              <span className="whitespace-nowrap">Export Report</span>
            </Button>
          </Link>

          <Button
            variant="outline"
            size="md"
            onClick={onSync}
            disabled={isSyncing}
            title="Refresh GitHub data"
            className="order-3 col-span-1 gap-2 border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[#A8B3AC] hover:text-[#F7F6F1] text-xs sm:text-sm h-10 px-3 sm:px-3.5 justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? "animate-spin text-[#159A72]" : ""}`} />
            <span className="whitespace-nowrap">{isSyncing ? "Syncing..." : "Refresh"}</span>
          </Button>
        </div>
      </div>

      {/* Asymmetric Editorial Metrics: Giant dominant number + Surrounding Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Dominant Number (Left Column) */}
        <div className="lg:col-span-5 p-5 sm:p-6 rounded-[8px] bg-[#151A17] border border-[#24352C] flex flex-col justify-between">
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#159A72] block">
              PRIMARY WORK EVIDENCE
            </span>
            <div className="text-5xl sm:text-6xl lg:text-7xl font-extrabold font-mono text-[#F7F6F1] tracking-tight mt-1 leading-none">
              {totalContributions}
            </div>
            <div className="text-sm font-mono font-semibold text-[#F7F6F1] mt-2">
              Contributions
            </div>
            <p className="text-xs text-[#7A857E] font-sans mt-1">
              Commits recorded across your connected projects
            </p>
          </div>

          <div className="mt-5 pt-3 border-t border-[#24352C] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#159A72]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#159A72] shrink-0" />
              <span>{totalContributions > 0 ? "Regular Activity Recorded" : "Awaiting First Sync"}</span>
            </span>
            <span className="text-[#A8B3AC]">{totalContributions > 0 ? "Verified History" : "0 Days"}</span>
          </div>
        </div>

        {/* Surrounding Telemetry Grid (Right Column) */}
        <div className="lg:col-span-7 grid grid-cols-2 gap-3 sm:gap-4">
          <div className="p-3.5 sm:p-5 rounded-[8px] bg-[#151A17] border border-[#24352C] font-mono min-w-0">
            <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F7F6F1]">{repositoriesCount}</div>
            <div className="text-xs font-bold text-[#A8B3AC] mt-1 truncate">Projects Analyzed</div>
            <div className="text-[11px] text-[#7A857E] mt-0.5 font-sans line-clamp-2">
              {repositoriesCount > 0 ? "Projects currently in your Gitrium analysis" : githubConnected ? "No repositories found on connected account" : "Connect GitHub to analyze"}
            </div>
          </div>

          <div className="p-3.5 sm:p-5 rounded-[8px] bg-[#151A17] border border-[#24352C] font-mono min-w-0">
            <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F7F6F1]">{technologiesCount}</div>
            <div className="text-xs font-bold text-[#A8B3AC] mt-1 truncate">Technologies Found</div>
            <div className="text-[11px] text-[#7A857E] mt-0.5 font-sans line-clamp-2">Languages, frameworks &amp; tools detected</div>
          </div>

          <div className="p-3.5 sm:p-5 rounded-[8px] bg-[#151A17] border border-[#24352C] font-mono min-w-0">
            <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#159A72]">{skillsCount}</div>
            <div className="text-xs font-bold text-[#A8B3AC] mt-1 truncate">Skills With Strong Evidence</div>
            <div className="text-[11px] text-[#7A857E] mt-0.5 font-sans line-clamp-2">Skills supported by your project activity</div>
          </div>

          <div className="p-3.5 sm:p-5 rounded-[8px] bg-[#151A17] border border-[#24352C] font-mono min-w-0">
            <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F7F6F1]">{evidenceSignalsCount}</div>
            <div className="text-xs font-bold text-[#A8B3AC] mt-1 truncate">Evidence Signals</div>
            <div className="text-[11px] text-[#D97745] mt-0.5 font-sans line-clamp-2">Signals found across your projects</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncPhase, setSyncPhase] = useState<"idle" | "connecting" | "syncing" | "ready" | "error">("idle");
  const [syncFeedback, setSyncFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const autoSyncTriggeredRef = useRef(false);
  const [developerName, setDeveloperName] = useState("Developer");
  const [githubConnected, setGithubConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [latestSyncStatus, setLatestSyncStatus] = useState<string | null>(null);
  const [latestSyncError, setLatestSyncError] = useState<string | null>(null);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [aiInsights, setAiInsights] = useState<StructuredAIInsights | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [summaryMetrics, setSummaryMetrics] = useState({
    repositoriesCount: 0,
    totalCommits: 0,
    totalPRs: 0,
    totalContributions: 0,
    technologiesCount: 0,
    skillsCount: 0,
    evidenceSignalsCount: 0,
    integrityScore: 0,
  });

  const runSync = async (mode: "auto" | "manual") => {
    setIsSyncing(true);
    setSyncPhase(mode === "auto" ? "connecting" : "syncing");
    if (mode === "manual") {
      setSyncFeedback(null);
    }
    try {
      const phaseTimer = setTimeout(() => setSyncPhase((prev) => (prev === "connecting" ? "syncing" : prev)), 400);
      const result = await gitriumApi.triggerGitHubSync({ mode });
      clearTimeout(phaseTimer);

      if (result.success) {
        setSyncPhase("ready");
        if (mode === "manual") {
          setSyncFeedback({ type: "success", text: result.message });
        }
        await fetchLiveDashboard({ skipAutoSync: true });
      } else {
        setSyncPhase("error");
        setSyncFeedback({
          type: "error",
          text: result.message || "GitHub sync paused. Your session remains active.",
        });
      }
    } catch {
      setSyncPhase("error");
      setSyncFeedback({
        type: "error",
        text: "Automatic sync encountered a temporary issue. Your session remains active.",
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchLiveDashboard = async (options?: { skipAutoSync?: boolean }) => {
    try {
      const summary = await gitriumApi.getDashboardSummary();
      if (summary) {
        setDeveloperName(summary.developerName);
        setGithubConnected(summary.githubConnected);
        setLastSyncedAt(summary.lastSyncedAt || null);
        setLatestSyncStatus(summary.latestSyncStatus || null);
        setLatestSyncError(summary.latestSyncError || null);
        setRepositories(summary.recentRepositories);
        setSkills(summary.topSkills);
        setSummaryMetrics({
          repositoriesCount: summary.repositoriesCount,
          totalCommits: summary.totalCommits,
          totalPRs: summary.totalPRs,
          totalContributions: summary.totalContributions,
          technologiesCount: summary.technologiesCount,
          skillsCount: summary.skillsCount,
          evidenceSignalsCount: summary.evidenceSignalsCount,
          integrityScore: summary.integrityScore,
        });

        // Automatically synchronize connected accounts without requiring manual Sync clicks
        const isStaleSync =
          !summary.lastSyncedAt ||
          Date.now() - new Date(summary.lastSyncedAt).getTime() > 5 * 60 * 1000;
        const needsAutoSync =
          !options?.skipAutoSync &&
          summary.githubConnected &&
          !autoSyncTriggeredRef.current &&
          summary.latestSyncStatus !== "RATE_LIMITED" &&
          summary.latestSyncStatus !== "TOKEN_EXPIRED" &&
          (summary.latestSyncStatus === "PENDING" ||
            summary.latestSyncStatus === "SYNCING" ||
            isStaleSync);

        if (needsAutoSync) {
          autoSyncTriggeredRef.current = true;
          void runSync("auto");
        }
      }

      // Fetch AI evidence interpretation in background
      setIsAiLoading(true);
      gitriumApi.getAIInsights().then((insights) => {
        setAiInsights(insights);
        setIsAiLoading(false);
      }).catch(() => {
        setIsAiLoading(false);
      });
    } catch (err) {
      console.warn("Live dashboard fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefreshAI = async () => {
    setIsAiLoading(true);
    try {
      const fresh = await gitriumApi.getAIInsights(true);
      setAiInsights(fresh);
    } catch (e) {
      console.warn("Failed to refresh AI interpretation:", e);
    } finally {
      setIsAiLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveDashboard();
  }, []);

  const handleTriggerSync = async () => {
    await runSync("manual");
  };

  const totalContributions = summaryMetrics.totalContributions;
  const repositoriesCount = summaryMetrics.repositoriesCount;
  const technologiesCount = summaryMetrics.technologiesCount;
  const skillsCount = summaryMetrics.skillsCount;
  const evidenceSignalsCount = summaryMetrics.evidenceSignalsCount;
  const integrityScore = summaryMetrics.integrityScore;

  return (
    <DashboardLayout>
      <div className="space-y-8 sm:space-y-10">
        {/* Sync feedback notification */}
        {syncFeedback && (
          <div
            className={`p-3.5 rounded-[8px] border text-xs font-mono flex items-center justify-between ${
              syncFeedback.type === "error"
                ? "bg-[#2E201B] border-[#D97745]/50 text-[#F7F6F1]"
                : "bg-[#18352B] border-[#159A72]/40 text-[#F7F6F1]"
            }`}
          >
            <span>{syncFeedback.text}</span>
            <button
              onClick={() => setSyncFeedback(null)}
              className="text-[#A8B3AC] hover:text-white ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* 16. Dashboard Primary Area (Asymmetric Editorial Hero) */}
        <DashboardHeaderAndTelemetry
          onRunAnalysis={() => setIsScannerOpen(true)}
          developerName={developerName}
          githubConnected={githubConnected}
          totalContributions={totalContributions}
          repositoriesCount={repositoriesCount}
          technologiesCount={technologiesCount}
          skillsCount={skillsCount}
          evidenceSignalsCount={evidenceSignalsCount}
          lastSyncedAt={lastSyncedAt}
          latestSyncStatus={latestSyncStatus}
          latestSyncError={latestSyncError}
          isSyncing={isSyncing}
          syncPhase={syncPhase}
          onSync={handleTriggerSync}
        />

        {/* AI Evidence Interpretation Layer */}
        <AiInterpretationSection
          insights={aiInsights}
          isLoading={isAiLoading && !aiInsights}
          onRefresh={handleRefreshAI}
          isRefreshing={isAiLoading}
        />

        {/* 17. Contribution Activity Cadence (Dark Graphite Heatmap) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#159A72]" />
              <span>Contribution Activity Cadence</span>
            </h2>
            <Link
              href="/contributions"
              className="text-xs font-mono text-[#159A72] hover:underline flex items-center gap-1"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <ContributionHeatmap />
        </div>

        {/* 18. EVIDENCE GRAPH DASHBOARD (Major prominent section) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#159A72]" />
              <span>Evidence Graph Architecture</span>
            </h2>
            <Link
              href="/evidence"
              className="text-xs font-mono text-[#159A72] hover:underline flex items-center gap-1"
            >
              <span>Full Graph Vault</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <DeveloperEvidenceGraph />
        </div>

        {/* 19. REPOSITORY LIST: Structured Technical Rows */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#159A72]" />
              <span>Audited Repository List</span>
            </h2>
            <Link
              href="/repositories"
              className="text-xs font-mono text-[#159A72] hover:underline"
            >
              View All ({repositories.length}) →
            </Link>
          </div>

          {repositories.length === 0 ? (
            (isLoading || isSyncing) && (githubConnected || isLoading) ? (
              <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono text-[#159A72]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    {syncPhase === "connecting"
                      ? "Connecting to GitHub..."
                      : "Syncing your repositories automatically..."}
                  </span>
                </div>
                <div className="space-y-3">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="p-4 rounded-[8px] bg-[#151A17] border border-[#24352C] animate-pulse flex items-center justify-between gap-4"
                    >
                      <div className="space-y-2 flex-1">
                        <div className="h-3.5 w-40 rounded bg-[#24352C]" />
                        <div className="h-2.5 w-64 rounded bg-[#1E2B24]" />
                      </div>
                      <div className="h-3 w-24 rounded bg-[#24352C]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-[8px] bg-[#151A17] border border-[#2E3E34] text-[#159A72] flex items-center justify-center mx-auto">
                  <GitFork className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold font-mono text-[#F7F6F1]">
                  {!githubConnected
                    ? "GitHub not connected"
                    : syncPhase === "error"
                    ? "Automatic sync paused"
                    : "No repositories found yet"}
                </h3>
                <p className="text-xs text-[#A8B3AC] font-mono max-w-md mx-auto">
                  {!githubConnected
                    ? "Connect GitHub to begin your analysis and index your engineering evidence."
                    : syncPhase === "error"
                    ? latestSyncError || "We couldn't finish loading your repositories right now."
                    : "Your GitHub account is connected, and no accessible repositories were returned."}
                </p>
                {!githubConnected ? (
                  <div className="pt-2">
                    <Link href="/github-connect">
                      <Button
                        variant="emerald"
                        size="sm"
                        className="gap-2 bg-[#087453] hover:bg-[#159A72] text-white"
                      >
                        <Github className="w-4 h-4" />
                        <span>Connect GitHub Account</span>
                      </Button>
                    </Link>
                  </div>
                ) : syncPhase === "error" ? (
                  <div className="pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleTriggerSync}
                      className="gap-2 border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[#F7F6F1]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Automatic Sync</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            )
          ) : (
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] divide-y divide-[#24352C] shadow-subtle overflow-hidden">
              {repositories.slice(0, 5).map((repo) => (
                <Link
                  key={repo.id}
                  href={`/repositories/${repo.id}`}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#151A17] transition-colors group select-none"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm sm:text-base font-bold text-[#F7F6F1] group-hover:text-[#159A72] transition-colors">
                        {repo.name.toUpperCase()}
                      </span>
                      <span className="text-xs text-[#7A857E] font-mono">
                        {repo.primaryLanguage}
                      </span>
                    </div>
                    <p className="text-xs text-[#A8B3AC] max-w-xl font-sans">
                      {repo.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono text-xs text-[#7A857E] shrink-0">
                    <span>{repo.commitCount} COMMITS</span>
                    <span>•</span>
                    <span>{repo.prCount} CONTRIBUTIONS</span>
                    <span>•</span>
                    <span className="text-[#159A72] font-semibold">ACTIVITY: VERIFIED</span>
                    <span className="text-[#F7F6F1] group-hover:translate-x-1 transition-transform">
                      →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* 20. SKILL VISUALIZATION: Horizontal Evidence Bars */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Horizontal Skill Bars */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#159A72]" />
                <span>Your Top Skills</span>
              </h2>
              <Link href="/skills" className="text-xs font-mono text-[#159A72] hover:underline">
                All Skills ({skills.length}) →
              </Link>
            </div>

            {skills.length === 0 ? (
              <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 text-center space-y-2">
                <p className="text-xs font-mono text-[#A8B3AC]">
                  {githubConnected
                    ? isSyncing || isLoading
                      ? "Calculating skills from your synchronized repositories..."
                      : "No skill signals recorded yet."
                    : "Connect your GitHub account to analyze your skills."}
                </p>
                <p className="text-[11px] font-sans text-[#7A857E]">
                  Skills are calculated from your real project commits and code activity automatically once GitHub is connected.
                </p>
              </div>
            ) : (
              <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 sm:p-6 shadow-subtle space-y-4">
                {skills.slice(0, 4).map((sk) => (
                  <div key={sk.id} className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-2 font-mono text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#F7F6F1]">{sk.name.toUpperCase()}</span>
                      <span className="text-[10px] font-bold text-[#159A72] bg-[#18352B] px-2 py-0.5 rounded-[4px] border border-[#27382F]">
                        EVIDENCE: {sk.proficiencyScore >= 80 ? "STRONG" : sk.proficiencyScore >= 60 ? "MODERATE" : "EMERGING"}
                      </span>
                    </div>

                    {/* Emerald Evidence Bar */}
                    <div className="h-2 w-full bg-[#24352C] rounded-[3px] overflow-hidden">
                      <div
                        className="h-full bg-[#159A72] rounded-[3px]"
                        style={{ width: `${sk.proficiencyScore}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-[11px] text-[#7A857E]">
                      <span>Projects: {sk.projectCount || 1}</span>
                      <span>Contributions: {sk.evidenceCount}</span>
                      <span className="text-[#F7F6F1]">{sk.proficiencyScore}% Evidence Strength</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Code Integrity Signals Breakdown */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#159A72]" />
                <span>Development Consistency</span>
              </h2>
              <Link href="/integrity" className="text-xs font-mono text-[#159A72] hover:underline">
                View Details →
              </Link>
            </div>

            <IntegrityScoreGauge score={integrityScore} />
          </div>
        </div>

        {/* Recent Project Activity Feed */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono font-bold text-[#F7F6F1] tracking-wider uppercase flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#7A857E]" />
              <span>Recent Project Activity</span>
            </h2>
          </div>

          <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-4 sm:p-5 divide-y divide-[#24352C] shadow-subtle">
            {repositories.length === 0 ? (
              <p className="text-xs font-mono text-[#7A857E] text-center py-4">
                No recent activity recorded. Connect your repositories to see recent updates.
              </p>
            ) : (
              repositories.slice(0, 3).map((repo) => (
                <div key={repo.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                  <span className="w-2 h-2 rounded-full bg-[#159A72] mt-1.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-mono font-bold text-[#F7F6F1] truncate">
                        Audit indexed for {repo.name}
                      </p>
                      <span className="text-[10px] font-mono text-[#7A857E] whitespace-nowrap">
                        Verified
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A8B3AC] mt-0.5 leading-snug">
                      {repo.commitCount} commits analyzed • Primary language: {repo.primaryLanguage}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Analysis Scanner Modal */}
      <AnalysisScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        repositoryName={`${developerName} (Workspace Repos)`}
      />
    </DashboardLayout>
  );
}
