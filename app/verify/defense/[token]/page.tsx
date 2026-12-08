"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { GitriumLogo } from "@/components/logo/GitriumLogo";
import { Button } from "@/components/ui/Button";
import { formatDate } from "@/lib/utils";
import {
  ReportTitle,
  ReportSection,
  ReportBody,
  ReportMeta,
  ReportMetric,
  ReportCode,
} from "@/components/reports/ReportTypography";
import { CheckCircle2, AlertCircle, Lock, Loader2, ArrowLeft } from "lucide-react";

export default function PublicCodeDefenseVerificationPage() {
  const params = useParams();
  const token = (params?.token as string) || "";
  const [verification, setVerification] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadVerification() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/public/code-defense/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          setVerification(data.verification || null);
        }
      } catch {
        // Handled cleanly by not-found state
      } finally {
        setIsLoading(false);
      }
    }
    if (token) void loadVerification();
  }, [token]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center p-6 font-sans text-[#56635C] space-y-2">
        <Loader2 className="w-7 h-7 animate-spin text-[#087453]" />
        <p className="text-[14px]">Loading Code Defense verification...</p>
      </div>
    );
  }

  if (!verification) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center p-6 font-sans text-[#17201B] space-y-4 text-center">
        <AlertCircle className="w-10 h-10 text-[#D97745]" />
        <h1 className="text-[20px] font-semibold">Verification Record Unavailable</h1>
        <p className="text-[14px] text-[#56635C] max-w-md">
          This Code Defense link does not exist or public sharing has been disabled by the developer.
        </p>
        <Link href="/">
          <Button variant="emerald" size="sm" className="bg-[#087453] text-white gap-2">
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Gitrium</span>
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F1] text-[#17201B] font-sans py-8 px-4 sm:px-6 lg:px-8 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto rounded-[12px] border border-[#DDE1DC] bg-white p-6 sm:p-10 shadow-card space-y-7 print:border-none print:shadow-none">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E5E7E3]">
          <div className="space-y-3">
            <GitriumLogo variant="full" size="md" textColor="dark" />
            <div>
              <span className="text-[12px] font-semibold text-[#087453] block mb-1">
                Gitrium Code Defense
              </span>
              <ReportTitle>{verification.repositoryLabel}</ReportTitle>
            </div>
          </div>

          <div className="text-left sm:text-right text-[13px] text-[#56635C] space-y-1">
            <div>
              <span>Commit Lock: </span>
              <ReportCode>{verification.commitShaShort}</ReportCode>
            </div>
            <div>
              <span>Analysis Version: </span>
              <ReportCode>{verification.analysisVersion}</ReportCode>
            </div>
            {verification.completedAt && (
              <div>
                <span>Completed: </span>
                <span className="text-[#17201B]">{formatDate(verification.completedAt)}</span>
              </div>
            )}
          </div>
        </header>

        <div className="p-5 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-2">
            {verification.verifiedReasoning ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[5px] bg-[#DDF4EA] border border-[#B7E7D4] text-[#087453] text-[13px] font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified Reasoning</span>
              </div>
            ) : (
              <span className="inline-flex items-center px-3 py-1 rounded-[5px] bg-white border border-[#DDE1DC] text-[#56635C] text-[13px] font-medium">
                Completed Defense Assessment
              </span>
            )}
            <ReportBody>{verification.summary}</ReportBody>
            <ReportMeta className="block">
              Demonstrates understanding of selected engineering decisions represented in the analyzed repository.
            </ReportMeta>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <span className="text-[12px] text-[#56635C] block">Overall Score</span>
            <div className="text-[32px] font-bold text-[#17201B] tabular-nums leading-tight">
              {verification.overallScore}{" "}
              <span className="text-[15px] font-normal text-[#56635C]">/ 100</span>
            </div>
          </div>
        </div>

        <ReportSection title="Gitrium Defense Assessment">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <ReportMetric label="Architecture" value={verification.architectureScore} accent={verification.architectureScore >= 70} />
            <ReportMetric label="Technical Reasoning" value={verification.reasoningScore} accent={verification.reasoningScore >= 70} />
            <ReportMetric label="Evidence Alignment" value={verification.evidenceAlignmentScore} accent={verification.evidenceAlignmentScore >= 70} />
            <ReportMetric label="Trade-off Awareness" value={verification.tradeoffScore} accent={verification.tradeoffScore >= 70} />
            <ReportMetric label="Repository Understanding" value={verification.repositoryUnderstandingScore} accent={verification.repositoryUnderstandingScore >= 70} />
          </div>
        </ReportSection>

        {Array.isArray(verification.verifiedStrengths) && verification.verifiedStrengths.length > 0 && (
          <ReportSection title="Verified Strengths">
            <ul className="space-y-2 text-[14px] text-[#17201B] leading-[1.6]">
              {verification.verifiedStrengths.map((s: string, i: number) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#087453] mt-0.5 shrink-0" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </ReportSection>
        )}

        <footer className="pt-4 border-t border-[#E5E7E3] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#56635C]">
          <span className="inline-flex items-center gap-1.5">
            {verification.isPrivateRepository && <Lock className="w-3.5 h-3.5" />}
            {verification.isPrivateRepository
              ? "Private repository details and user responses are redacted for privacy."
              : "High-level verification record generated from analyzed Gitrium evidence."}
          </span>
          <span className="text-[#087453] font-medium">Verified by ADYK Gitrium</span>
        </footer>
      </div>
    </div>
  );
}
