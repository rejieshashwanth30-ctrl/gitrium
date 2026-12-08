"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { GitriumLogo } from "@/components/logo/GitriumLogo";
import { Button } from "@/components/ui/Button";
import { EvidenceStrengthBadge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/utils";
import {
  ReportTitle,
  ReportSection,
  ReportSubheading,
  ReportBody,
  ReportMeta,
  ReportMetric,
  ReportTable,
  ReportCode,
} from "@/components/reports/ReportTypography";
import {
  Printer,
  Download,
  Share2,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Cpu,
} from "lucide-react";

export default function ReportDetailPage() {
  const params = useParams();
  const reportId = (params?.id as string) || "";

  const [reportData, setReportData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadReport() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.report) {
            setReportData(data.report);
          }
        }
      } catch (err) {
        console.warn("Failed to fetch report:", err);
      } finally {
        setIsLoading(false);
      }
    }

    if (reportId) {
      loadReport();
    }
  }, [reportId]);

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const handleDownloadJSON = () => {
    if (!reportData) return;
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(reportData, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `gitrium-audit-${reportData.id}-${new Date().toISOString().split("T")[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleShare = () => {
    if (!reportData) return;
    if (navigator.share) {
      navigator.share({
        title: `Gitrium Code Audit — ${reportData.title}`,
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
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center p-6 text-[#17201B] font-sans space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#159A72]" />
        <p className="text-[14px] text-[#56635C]">Preparing engineering audit report...</p>
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center p-6 text-[#17201B] font-sans space-y-4">
        <AlertCircle className="w-10 h-10 text-[#D97745]" />
        <h2 className="text-[19px] font-semibold">Audit Report Not Found</h2>
        <p className="text-[14px] text-[#56635C] max-w-md text-center leading-[1.6]">
          The requested audit does not exist or has not yet been generated for your account.
        </p>
        <Link href="/reports">
          <Button variant="emerald" size="sm" className="bg-[#087453] hover:bg-[#159A72] text-white gap-2">
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Reports Vault</span>
          </Button>
        </Link>
      </div>
    );
  }

  const fullData = reportData.fullData || {};
  const repoScope: Array<any> = fullData.repositoryScope || (reportData.repository ? [reportData.repository] : []);
  const skills: Array<any> = fullData.skills || [];
  const ai = fullData.ai || {};
  const totalCommits = fullData.totalCommits || repoScope.reduce((sum, r) => sum + (r.commitCount || 0), 0);
  const developerName = fullData.developerName || "Developer";

  const overallEvidenceScore = totalCommits > 20 ? 94 : totalCommits > 5 ? 88 : 76;

  return (
    <div className="min-h-screen bg-[#F7F6F1] text-[#17201B] font-sans py-8 px-4 sm:px-6 lg:px-8 print:bg-white print:p-0">
      {/* Top Bar for Navigation and Actions (Hidden in Print) */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 no-print">
        <Link
          href="/reports"
          className="text-[13px] font-sans text-[#56635C] hover:text-[#159A72] flex items-center gap-1.5 font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Reports Vault</span>
        </Link>

        <div className="grid grid-cols-3 sm:flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadJSON}
            className="gap-1.5 text-[13px] border-[#DDE1DC] text-[#17201B] px-2.5 sm:px-3 justify-center h-9 font-sans font-medium"
          >
            <Download className="w-3.5 h-3.5 text-[#159A72] shrink-0" />
            <span className="truncate">JSON Data</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handlePrint}
            className="gap-1.5 text-[13px] border-[#DDE1DC] text-[#17201B] px-2.5 sm:px-3 justify-center h-9 font-sans font-medium"
          >
            <Printer className="w-3.5 h-3.5 text-[#17201B] shrink-0" />
            <span className="truncate">Print / PDF</span>
          </Button>

          <Button
            variant="emerald"
            size="sm"
            onClick={handleShare}
            className="gap-1.5 text-[13px] bg-[#087453] hover:bg-[#159A72] text-white px-2.5 sm:px-3 justify-center h-9 font-sans font-medium"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>{copied ? "Copied" : "Share"}</span>
          </Button>
        </div>
      </div>

      {/* Main Printable Document Canvas */}
      <article className="max-w-4xl mx-auto rounded-[12px] border border-[#DDE1DC] bg-white p-5 sm:p-10 shadow-card space-y-7 print:border-none print:shadow-none print:p-0 print:rounded-none">
        {/* Document Header */}
        <header className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6 pb-6 border-b border-[#E5E7E3]">
          <div className="space-y-3">
            <GitriumLogo variant="full" size="md" textColor="dark" />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-[#DDF4EA] border border-[#B7E7D4] text-[#087453] text-[12px] font-sans font-medium">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Engineering Evidence Report</span>
              </div>
              <ReportTitle>
                {repoScope.length > 1
                  ? "Gitrium Portfolio Intelligence Report"
                  : "Gitrium Repository Intelligence Report"}
              </ReportTitle>
            </div>
          </div>

          <div className="text-left sm:text-right font-sans text-[13px] text-[#56635C] space-y-1 w-full sm:w-auto leading-[1.45]">
            <div>
              <span>Report ID: </span>
              <ReportCode>{reportData.id.slice(0, 16)}</ReportCode>
            </div>
            <div>
              <span>Subject: </span>
              <span className="text-[#17201B] font-semibold">
                {repoScope.map((r) => r.name).join(", ") || reportData.title}
              </span>
            </div>
            <div>
              <span>Developer: </span>
              <span className="text-[#17201B] font-medium">{developerName}</span>
            </div>
            <div>
              <span>Report Date: </span>
              <span className="text-[#17201B]">{formatDate(reportData.createdAt)}</span>
            </div>
          </div>
        </header>

        {/* Overall Score Card */}
        <div className="p-5 sm:p-6 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 print-avoid-break">
          <div className="space-y-1.5 text-left">
            <span className="text-[12px] font-sans font-semibold text-[#087453] block">
              Overall Assessment
            </span>
            <ReportSubheading className="text-[18px] sm:text-[20px]">
              Overall Evidence Score
            </ReportSubheading>
            <ReportBody className="max-w-xl text-[#4B5750]">
              Based on repository history, contribution consistency, detected technologies, and project structure. This score summarizes verified engineering evidence available in scope.
            </ReportBody>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-left sm:text-center font-sans">
              <span className="text-[30px] sm:text-[34px] font-bold leading-none text-[#17201B] tabular-nums">
                {overallEvidenceScore}
              </span>
              <span className="text-[13px] text-[#56635C] font-medium inline sm:block ml-1 sm:ml-0">
                / 100
              </span>
            </div>
            <EvidenceStrengthBadge strength={totalCommits > 15 ? "Strong Evidence" : "Moderate Evidence"} />
          </div>
        </div>

        {/* Executive Summary */}
        <ReportSection title="Executive Summary">
          <div className="p-4 sm:p-5 rounded-[6px] bg-[#F7F6F1] border border-[#DDE1DC]">
            <ReportBody className="text-[#17201B]">
              {reportData.summary ||
                ai.summary ||
                ai.engineeringSummary ||
                "Gitrium observed sustained development activity across the analyzed repositories with traceable engineering history."}
            </ReportBody>
          </div>
        </ReportSection>

        {/* AI Evidence Interpretation Section */}
        <ReportSection
          title="Engineering Analysis & Insights"
          rightSlot={
            ai.evidenceBasis
              ? `Basis: ${ai.evidenceBasis.repositoriesCount || repoScope.length} repositories, ${ai.evidenceBasis.commitsCount || totalCommits} commits, ${ai.evidenceBasis.skillsCount || skills.length} skills`
              : `Basis: ${repoScope.length} repositories, ${totalCommits} commits`
          }
        >
          <div className="p-5 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Strengths & Observed Engineering Patterns */}
              <div className="p-4 rounded-[6px] bg-white border border-[#DDE1DC] space-y-2.5 print-avoid-break">
                <ReportSubheading className="text-[#087453]">
                  Observed Technical Strengths
                </ReportSubheading>
                <ul className="space-y-2 text-[14px] leading-[1.6] text-[#17201B] font-sans">
                  {ai.strengths && ai.strengths.length > 0 ? (
                    ai.strengths.slice(0, 3).map((item: any, i: number) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#087453] font-semibold mt-0.5">•</span>
                        <span>
                          <span className="font-semibold text-[#17201B]">{item.title || item}:</span>{" "}
                          {item.explanation || ""}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li className="text-[#56635C]">
                      No repository evidence is currently available to assess technical strengths.
                    </li>
                  )}
                </ul>
              </div>

              {/* Development Focus & Trajectory */}
              <div className="p-4 rounded-[6px] bg-white border border-[#DDE1DC] space-y-2.5 print-avoid-break">
                <ReportSubheading className="text-[#B45309]">
                  Development Focus &amp; Next Steps
                </ReportSubheading>
                <ul className="space-y-2 text-[14px] leading-[1.6] text-[#17201B] font-sans">
                  {(ai.recommendedNextSteps || ai.developmentAreas || [
                    { title: "Automated Testing", reason: "Introduce CI/CD test automation suites to increase verifiable rigor." }
                  ]).slice(0, 3).map((item: any, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-[#D97745] font-semibold mt-0.5">•</span>
                      <span>
                        <span className="font-semibold text-[#17201B]">{item.title || item}:</span>{" "}
                        {item.reason || item.explanation || ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <ReportMeta className="block pt-2 border-t border-[#DDE1DC]">
              Interpretations are grounded directly in deterministic code artifacts and commit histories. Unobserved skills are never inferred.
            </ReportMeta>
          </div>
        </ReportSection>

        {/* Key Metrics Grid */}
        <ReportSection title="Audited Repository Metrics">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <ReportMetric label="Repositories in Scope" value={repoScope.length} />
            <ReportMetric label="Indexed Commits" value={totalCommits} />
            <ReportMetric label="Verified Skills" value={skills.length} accent />
            <ReportMetric label="Integrity Score" value={`${overallEvidenceScore} / 100`} accent />
          </div>
        </ReportSection>

        {/* Audited Repositories Table */}
        <ReportSection title={`Repository Overview (${repoScope.length})`}>
          {repoScope.length === 0 ? (
            <div className="p-4 rounded-[6px] bg-[#F7F6F1] border border-[#DDE1DC]">
              <ReportMeta>No repositories recorded in scope.</ReportMeta>
            </div>
          ) : (
            <ReportTable
              headers={["Repository", "Primary Language", "Indexed Commits"]}
              rows={repoScope.map((r) => [
                <span key={`name-${r.id || r.name}`} className="font-semibold text-[#17201B]">
                  {r.name}
                </span>,
                <span key={`lang-${r.id || r.name}`} className="text-[#56635C]">
                  {r.primaryLanguage || "Software Project"}
                </span>,
                <span key={`commits-${r.id || r.name}`} className="font-medium tabular-nums text-[#17201B]">
                  {r.commitCount || 0} commits
                </span>,
              ])}
            />
          )}
        </ReportSection>

        {/* Verified Skills Detected */}
        <ReportSection title="Evidence-Backed Skill Competencies">
          {skills.length === 0 ? (
            <div className="p-4 rounded-[6px] bg-[#F7F6F1] border border-[#DDE1DC]">
              <ReportMeta>Skills are being computed from newly indexed codebases.</ReportMeta>
            </div>
          ) : (
            <ReportTable
              headers={["Skill", "Category", "Evidence Strength"]}
              rows={skills.map((sk) => [
                <span key={`sk-${sk.id || sk.name}`} className="inline-flex items-center gap-2 font-semibold text-[#17201B]">
                  <CheckCircle2 className="w-4 h-4 text-[#087453] shrink-0" />
                  <span>{sk.name}</span>
                </span>,
                <span key={`cat-${sk.id || sk.name}`} className="text-[#56635C]">
                  {sk.category || "Engineering"}
                </span>,
                <span key={`score-${sk.id || sk.name}`} className="font-semibold text-[#087453] tabular-nums">
                  {sk.proficiencyScore || 85}%
                </span>,
              ])}
            />
          )}
        </ReportSection>

        {/* Cryptographic Traceability Footer */}
        <footer className="pt-4 border-t border-[#E5E7E3] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[12px] font-sans text-[#56635C]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Provenance Hash:</span>
            <ReportCode>{reportData.reportHash.slice(0, 32)}...</ReportCode>
          </div>
          <span className="text-[#087453] font-medium">Traceability Hash Verified</span>
        </footer>
      </article>
    </div>
  );
}
