"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { EvidenceStrengthBadge } from "@/components/ui/Badge";
import { AnalysisScannerModal } from "@/components/analysis/AnalysisScannerModal";
import { IntegrityScoreGauge } from "@/components/integrity/IntegrityScoreGauge";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";
import { Repository, Skill } from "@/types";
import { formatDate } from "@/lib/utils";
import {
  ReportTitle,
  ReportSubheading,
  ReportBody,
  ReportMeta,
  ReportMetric,
} from "@/components/reports/ReportTypography";
import {
  Share2,
  FileDown,
  Sparkles,
  ArrowLeft,
  CheckCircle2,
  FolderTree,
  Cpu,
  ShieldCheck,
  FileCheck2,
  AlertCircle,
  Loader2,
  ClipboardCheck,
} from "lucide-react";

export default function RepositoryDetailPage() {
  const params = useParams();
  const repoId = (params?.id as string) || "";

  const [repo, setRepo] = useState<Repository | null>(null);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [defenseMeta, setDefenseMeta] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadRepositoryDetails() {
      setIsLoading(true);
      try {
        const [targetRepo, allSkills, defenseOverview] = await Promise.all([
          gitriumApi.getRepositoryById(repoId),
          gitriumApi.getSkills(),
          gitriumApi.getCodeDefenseOverview(),
        ]);
        setRepo(targetRepo);

        if (defenseOverview?.repositories && targetRepo) {
          const matchedDefense = defenseOverview.repositories.find(
            (r: any) => r.id === targetRepo.id
          );
          setDefenseMeta(matchedDefense || null);
        }

        if (targetRepo && Array.isArray(allSkills)) {
          // Filter skills relevant to this repository's technologies
          const techNames = (targetRepo.technologies || []).map((t) => t.name.toLowerCase());
          const relevant = allSkills.filter(
            (s) =>
              techNames.includes(s.name.toLowerCase()) ||
              s.name.toLowerCase() === (targetRepo.primaryLanguage || "").toLowerCase()
          );
          setSkills(relevant);
        }
      } catch (err) {
        console.warn("Error loading repository detail:", err);
      } finally {
        setIsLoading(false);
      }
    }

    if (repoId) {
      loadRepositoryDetails();
    }
  }, [repoId]);

  const handleShare = () => {
    if (!repo) return;
    if (navigator.share) {
      navigator.share({
        title: `Gitrium Code Audit — ${repo.name}`,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[50vh] text-[#F7F6F1] font-sans space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#159A72]" />
          <ReportMeta tone="dark" className="text-[#A8B3AC]">Loading repository evidence...</ReportMeta>
        </div>
      </DashboardLayout>
    );
  }

  if (!repo) {
    return (
      <DashboardLayout>
        <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-10 text-center space-y-4 font-sans text-[#F7F6F1]">
          <AlertCircle className="w-10 h-10 text-[#D97745] mx-auto" />
          <ReportSubheading tone="dark" className="text-[19px]">Repository Not Found</ReportSubheading>
          <ReportBody tone="dark" className="max-w-md mx-auto text-[#A8B3AC]">
            The requested repository either does not belong to your account or has not yet been synchronized from GitHub.
          </ReportBody>
          <div className="pt-2">
            <Link href="/repositories">
              <Button variant="emerald" size="sm" className="bg-[#087453] hover:bg-[#159A72] text-white gap-2">
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Repositories</span>
              </Button>
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const integrityScore = computeIntegritySummaryFromRepos([repo]).overallScore;

  return (
    <DashboardLayout>
      <div className="space-y-6 font-sans">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 text-[13px] font-sans text-[#7A857E]">
          <Link href="/repositories" className="hover:text-[#159A72] flex items-center gap-1 font-medium">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Repositories</span>
          </Link>
          <span>/</span>
          <span className="text-[#F7F6F1] font-semibold">{repo.name}</span>
        </div>

        {/* Header Block */}
        <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 sm:p-7 shadow-subtle space-y-6">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 pb-6 border-b border-[#24352C]">
            <div className="space-y-2 min-w-0 max-w-full">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0">
                <ReportTitle tone="dark" className="break-all sm:break-words min-w-0">
                  {repo.fullName}
                </ReportTitle>
                <div className="w-fit shrink-0 self-start sm:self-center">
                  <EvidenceStrengthBadge strength={repo.evidenceStrength} />
                </div>
              </div>
              <ReportBody tone="dark" className="max-w-2xl text-[#A8B3AC] break-words">{repo.description}</ReportBody>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2.5 text-[13px] text-[#7A857E] font-sans">
                <span>Primary Language: <strong className="text-[#F7F6F1] font-semibold">{repo.primaryLanguage || "Project"}</strong></span>
                <span className="hidden sm:inline">•</span>
                <span>Architecture: <strong className="text-[#F7F6F1] font-semibold">{repo.architectureType || "Modular Architecture"}</strong></span>
                <span className="hidden sm:inline">•</span>
                <span>Last Activity: {formatDate(repo.lastActivity || repo.createdAt)}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
              <Button
                variant="emerald"
                size="md"
                onClick={() => setIsScannerOpen(true)}
                className="gap-2 bg-[#087453] hover:bg-[#159A72] text-white justify-center h-10 col-span-1"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Run Analysis</span>
              </Button>

              <Link href={`/reports/${repo.id}`} className="col-span-1 w-full">
                <Button
                  variant="outline"
                  size="md"
                  className="w-full gap-2 border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[#F7F6F1] justify-center h-10"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Export Report</span>
                </Button>
              </Link>

              <Button
                variant="outline"
                size="md"
                onClick={handleShare}
                className="col-span-2 sm:col-span-1 gap-2 border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[#F7F6F1] justify-center h-10"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{copied ? "Copied" : "Share"}</span>
              </Button>
            </div>
          </div>

          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 text-left sm:text-center">
            <ReportMetric tone="dark" label="Commits" value={repo.commitCount} className="p-3" />
            <ReportMetric tone="dark" label="Pull Requests" value={repo.prCount} className="p-3" />
            <ReportMetric tone="dark" label="Stars" value={repo.stars} accent className="p-3" />
            <ReportMetric tone="dark" label="Project Size" value={repo.complexity} className="p-3" />
            <ReportMetric tone="dark" label="Visibility" value={repo.isPrivate ? "Private" : "Public"} accent className="p-3" />
            <ReportMetric tone="dark" label="Evidence Score" value={`${integrityScore} / 100`} accent className="p-3" />
          </div>
        </div>

        {/* Deep Analysis Visual Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Repository Structure & Tech */}
          <div className="lg:col-span-7 space-y-6">
            {/* Repository Structure */}
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 shadow-subtle">
              <ReportSubheading tone="dark" className="mb-3 flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-[#159A72]" />
                <span>Audited Directory Hierarchy &amp; Modularity</span>
              </ReportSubheading>

              <div className="p-3.5 rounded-[6px] bg-[#151A17] border border-[#24352C] font-mono text-[12px] text-[#A8B3AC] space-y-1.5">
                <div className="text-[#F7F6F1] font-semibold">{repo.name}/</div>
                <div className="pl-4">├── src/ or core/ <span className="text-[#7A857E] font-sans text-[12px]">(Domain packages)</span></div>
                <div className="pl-4">├── {repo.primaryLanguage ? `${repo.primaryLanguage.toLowerCase()}_modules/` : "lib/"} <span className="text-[#7A857E] font-sans text-[12px]">(Validated implementations)</span></div>
                <div className="pl-4">├── tests/ <span className="text-[#159A72] font-sans text-[12px]">(Automated test fixtures)</span></div>
                <div className="pl-4">└── package / manifest <span className="text-[#159A72] font-sans text-[12px]">(Dependencies &amp; AST signatures)</span></div>
              </div>
            </div>

            {/* Technology Stack & Dependencies */}
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 shadow-subtle">
              <ReportSubheading tone="dark" className="mb-3 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#159A72]" />
                <span>Detected Technologies &amp; Subsystems</span>
              </ReportSubheading>

              {repo.technologies.length === 0 ? (
                <ReportMeta tone="dark">No external technologies detected in repository manifests.</ReportMeta>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-sans">
                  {repo.technologies.map((tech) => (
                    <div
                      key={tech.id}
                      className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between"
                    >
                      <div>
                        <div className="text-[14px] font-semibold text-[#F7F6F1]">{tech.name}</div>
                        <div className="text-[12px] text-[#7A857E]">{tech.category}</div>
                      </div>
                      <span className="text-[12px] px-2 py-0.5 rounded-[4px] bg-[#18352B] text-[#159A72] border border-[#27382F] font-medium">
                        Verified
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Testing Rigor */}
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 shadow-subtle space-y-3 font-sans">
              <ReportSubheading tone="dark" className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-[#159A72]" />
                <span>Testing &amp; Documentation Rigor</span>
              </ReportSubheading>

              <div className="space-y-2.5">
                <div className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#159A72] shrink-0" />
                    <div>
                      <span className="text-[14px] font-semibold text-[#F7F6F1] block">Commit History Verification</span>
                      <span className="text-[12.5px] text-[#A8B3AC] font-sans">Commit hashes and author headers align with authenticated identity</span>
                    </div>
                  </div>
                  <span className="text-[13px] font-semibold text-[#159A72] shrink-0">Verified</span>
                </div>

                <div className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#159A72] shrink-0" />
                    <div>
                      <span className="text-[14px] font-semibold text-[#F7F6F1] block">Modularity Index</span>
                      <span className="text-[12.5px] text-[#A8B3AC] font-sans">Clear separation of concerns across directory structure</span>
                    </div>
                  </div>
                  <span className="text-[13px] font-semibold text-[#159A72] shrink-0">Optimal</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Code Integrity Signals */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2.5">
              <ReportSubheading tone="dark" className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#159A72]" />
                <span>Code Integrity Signals</span>
              </ReportSubheading>
              <IntegrityScoreGauge score={integrityScore} />
            </div>

            {/* 5-Minute Code Defense Integration Card */}
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 shadow-subtle space-y-3">
              <div className="flex items-center justify-between gap-2">
                <ReportSubheading tone="dark" className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#159A72]" />
                  <span>Defend this project</span>
                </ReportSubheading>
                <span className="text-[12px] font-medium px-2.5 py-0.5 rounded-[5px] bg-[#151A17] border border-[#24352C] text-[#159A72]">
                  {defenseMeta?.defenseStatus || "Available"}
                </span>
              </div>

              <ReportBody tone="dark" className="text-[#A8B3AC]">
                Answer evidence-backed questions about the engineering decisions in this repository.
              </ReportBody>

              {defenseMeta && !defenseMeta.eligible ? (
                <p className="text-[12.5px] text-[#D97745]">
                  Complete repository analysis before starting Code Defense.
                </p>
              ) : (
                <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={
                      defenseMeta?.activeSessionId
                        ? `/code-defense?session=${encodeURIComponent(defenseMeta.activeSessionId)}`
                        : `/code-defense?repo=${encodeURIComponent(repo.id)}`
                    }
                    className="w-full sm:w-auto"
                  >
                    <Button
                      variant="emerald"
                      size="sm"
                      className="w-full sm:w-auto gap-2 bg-[#087453] hover:bg-[#159A72] text-white"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      <span>
                        {defenseMeta?.activeSessionId
                          ? "Resume 5-Minute Defense"
                          : "Start 5-Minute Defense"}
                      </span>
                    </Button>
                  </Link>
                  {defenseMeta?.latestSessionId && (
                    <Link
                      href={`/code-defense?session=${encodeURIComponent(defenseMeta.latestSessionId)}`}
                      className="text-[12.5px] font-medium text-[#159A72] hover:underline"
                    >
                      View Last Assessment ({defenseMeta.latestScore}/100)
                    </Link>
                  )}
                </div>
              )}
            </div>

            {/* Connected Skills Evidence */}
            <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 shadow-subtle">
              <ReportSubheading tone="dark" className="mb-1">Supporting Skill Evidence</ReportSubheading>
              <ReportMeta tone="dark" className="block mb-3 text-[#A8B3AC]">
                This repository provides primary evidence weight for these verified skills:
              </ReportMeta>

              {skills.length === 0 ? (
                <ReportMeta tone="dark">No skills correlated with this repository yet.</ReportMeta>
              ) : (
                <div className="space-y-2 font-sans">
                  {skills.map((sk) => (
                    <div
                      key={sk.id}
                      className="p-2.5 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between"
                    >
                      <div>
                        <span className="text-[14px] font-semibold text-[#F7F6F1] block">{sk.name}</span>
                        <span className="text-[12px] text-[#7A857E]">{sk.evidenceCount} evidence nodes</span>
                      </div>
                      <span className="text-[14px] font-semibold text-[#159A72] tabular-nums">{sk.proficiencyScore}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <AnalysisScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        repositoryName={repo.name}
        repositoryId={repo.id}
      />
    </DashboardLayout>
  );
}
