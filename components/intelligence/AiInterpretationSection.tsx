"use client";

import React from "react";
import { StructuredAIInsights } from "@/lib/intelligence/aiLayer";
import {
  Sparkles,
  ArrowRight,
  TrendingUp,
  Lightbulb,
  CheckCircle2,
  RefreshCw,
  Compass,
} from "lucide-react";
import Link from "next/link";
import { ReportCode, ReportMeta, ReportBody, ReportSubheading } from "@/components/reports/ReportTypography";

interface AiInterpretationSectionProps {
  insights: StructuredAIInsights | null;
  isLoading?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  compact?: boolean;
}

export function AiInterpretationSection({
  insights,
  isLoading = false,
  onRefresh,
  isRefreshing = false,
  compact = false,
}: AiInterpretationSectionProps) {
  if (isLoading) {
    return (
      <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 text-[#F7F6F1] shadow-subtle animate-pulse space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full bg-[#24352C]" />
          <div className="h-4 w-48 bg-[#24352C] rounded" />
        </div>
        <div className="h-16 bg-[#151A17] rounded-[8px]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-28 bg-[#151A17] rounded-[8px]" />
          <div className="h-28 bg-[#151A17] rounded-[8px]" />
          <div className="h-28 bg-[#151A17] rounded-[8px]" />
        </div>
      </div>
    );
  }

  if (!insights) {
    return (
      <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 text-[#F7F6F1] font-sans shadow-subtle space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#159A72]">
            <Sparkles className="w-4 h-4 text-[#159A72]" />
            <span>Engineering Insights</span>
          </div>
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="text-[13px] font-sans text-[#A8B3AC] hover:text-[#F7F6F1] flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              Generate Insights
            </button>
          )}
        </div>
        <ReportBody tone="dark" className="text-[#A8B3AC]">
          Gitrium has not generated insights yet. Connect your GitHub account to review your projects and skills.
        </ReportBody>
      </div>
    );
  }

  const {
    summary,
    strengths,
    emergingSkills,
    developmentAreas,
    recommendedNextSteps,
    careerSignals,
    evidenceTraceabilityKey,
    evidenceBasis,
    generatedAt,
  } = insights;

  return (
    <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 sm:p-7 text-[#F7F6F1] font-sans shadow-subtle space-y-6">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#24352C]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[12px] font-medium text-[#159A72]">
              <Sparkles className="w-3 h-3 text-[#159A72]" />
              Engineering Insights
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#151A17] border border-[#24352C] text-[12px] text-[#A8B3AC]">
              Based on GitHub Evidence
            </span>
          </div>
          <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#F7F6F1] tracking-normal">
            What Your Work Shows
          </h2>
          <ReportBody tone="dark" className="text-[#A8B3AC]">
            Gitrium reviews your GitHub activity and summarizes what your project work indicates about your skills, strengths, growth areas, and career direction.
          </ReportBody>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border border-[#2E3E34] bg-[#151A17] hover:bg-[#24352C] text-[13px] font-medium text-[#F7F6F1] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-[#159A72]" : ""}`} />
              <span>{isRefreshing ? "Updating..." : "Update Insights"}</span>
            </button>
          )}
          <Link
            href="/analysis"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] border border-[#27382F] bg-[#18352B] text-[13px] font-medium text-[#159A72] hover:bg-[#1f4336] transition-colors"
          >
            <span>Project Analysis</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Executive Summary Block (Desktop & Tablet) */}
      <div className="hidden md:block p-4 sm:p-5 rounded-[8px] bg-[#151A17] border-l-2 border-[#159A72] border-y border-r border-[#24352C] space-y-2">
        <div className="flex items-center justify-between text-[12px] text-[#7A857E]">
          <span className="font-semibold text-[#159A72]">
            Summary of Findings
          </span>
          <span>{new Date(generatedAt).toLocaleDateString()}</span>
        </div>
        <ReportBody tone="dark" className="text-[#F7F6F1]">
          {summary}
        </ReportBody>
      </div>

      {/* MOBILE COMPACT STREAMLINED VIEW (< 768px) */}
      <div className="block md:hidden space-y-4 font-sans">
        <p className="text-[13px] text-[#159A72] font-semibold">
          Summary of Findings
        </p>

        {/* 1. Your Strength */}
        {strengths.length > 0 ? (
          <div className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#159A72] text-[12px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#159A72] shrink-0" />
              <span>Primary Strength</span>
            </div>
            <p className="text-[15px] font-semibold text-[#F7F6F1]">{strengths[0].title}</p>
            <ReportBody tone="dark" className="text-[#A8B3AC]">
              {strengths[0].explanation}
            </ReportBody>
          </div>
        ) : (
          <div className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#7A857E] text-[12px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#7A857E] shrink-0" />
              <span>Primary Strength</span>
            </div>
            <ReportBody tone="dark" className="text-[#7A857E]">
              Connect your active GitHub repositories to discover your code-backed strengths.
            </ReportBody>
          </div>
        )}

        {/* 2. Growing Skill */}
        {emergingSkills.length > 0 && (
          <div className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#D97745] text-[12px] font-semibold">
              <TrendingUp className="w-3.5 h-3.5 text-[#D97745] shrink-0" />
              <span>Growing Skill</span>
            </div>
            <p className="text-[15px] font-semibold text-[#F7F6F1]">{emergingSkills[0].skill}</p>
            <ReportBody tone="dark" className="text-[#A8B3AC]">
              {emergingSkills[0].explanation}
            </ReportBody>
          </div>
        )}

        {/* 3. Career Direction */}
        {careerSignals.length > 0 && (
          <div className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#159A72] text-[12px] font-semibold">
              <Compass className="w-3.5 h-3.5 text-[#159A72] shrink-0" />
              <span>Career Direction</span>
            </div>
            <p className="text-[15px] font-semibold text-[#F7F6F1]">{careerSignals[0].role}</p>
            <ReportBody tone="dark" className="text-[#A8B3AC]">
              {careerSignals[0].explanation}
            </ReportBody>
          </div>
        )}

        {/* 4. Next Step */}
        {recommendedNextSteps.length > 0 && (
          <div className="p-3.5 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#D97745] text-[12px] font-semibold">
              <Lightbulb className="w-3.5 h-3.5 text-[#D97745] shrink-0" />
              <span>Next Step</span>
            </div>
            <p className="text-[15px] font-semibold text-[#F7F6F1]">{recommendedNextSteps[0].title}</p>
            <ReportBody tone="dark" className="text-[#A8B3AC]">
              {recommendedNextSteps[0].reason}
            </ReportBody>
          </div>
        )}

        {/* Mobile Expandable "Why this insight?" */}
        <details className="group pt-2 border-t border-[#24352C] text-[13px]">
          <summary className="cursor-pointer text-[#159A72] hover:text-[#2dd4bf] text-[13px] font-medium py-1 select-none flex items-center justify-between">
            <span>View full summary</span>
            <span className="text-[#7A857E] group-open:rotate-180 transition-transform">▾</span>
          </summary>
          <div className="pt-2 pb-1 space-y-2.5 text-[14px] text-[#A8B3AC] leading-[1.6]">
            <p>{summary}</p>
            {developmentAreas.length > 0 && (
              <div className="p-3 rounded bg-[#151A17] border border-[#24352C] space-y-1">
                <span className="text-[12px] text-[#D97745] font-semibold block">
                  Areas for Improvement
                </span>
                <span className="text-[14px] text-[#F7F6F1] font-semibold block">
                  {developmentAreas[0].title}
                </span>
                <span className="text-[13.5px] text-[#A8B3AC] block">{developmentAreas[0].explanation}</span>
              </div>
            )}
          </div>
        </details>
      </div>

      {/* DESKTOP 3-COLUMN STRUCTURED INTERPRETATIONS (>= 768px) */}
      <div className="hidden md:grid md:grid-cols-3 gap-4">
        {/* Card 1: Your Strengths */}
        <div className="p-4 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#159A72]">
            <CheckCircle2 className="w-4 h-4 text-[#159A72] shrink-0" />
            <span>Your Strengths</span>
          </div>
          <div className="space-y-3.5">
            {strengths.length > 0 ? (
              strengths.slice(0, 3).map((item, idx) => (
                <div key={idx} className="space-y-1">
                  <ReportSubheading tone="dark" className="text-[14.5px]">
                    {item.title}
                  </ReportSubheading>
                  <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                    {item.explanation}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-[13.5px] text-[#7A857E] leading-[1.55]">
                Connect your active GitHub repositories to discover your code-backed strengths.
              </p>
            )}
          </div>
        </div>

        {/* Card 2: Skills You're Building & Career Direction */}
        <div className="p-4 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#D97745]">
            <TrendingUp className="w-4 h-4 text-[#D97745] shrink-0" />
            <span>Skills You&apos;re Building</span>
          </div>
          <div className="space-y-3.5">
            {emergingSkills.slice(0, 2).map((item, idx) => (
              <div key={idx} className="space-y-1">
                <ReportSubheading tone="dark" className="text-[14.5px]">
                  {item.skill}
                </ReportSubheading>
                <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                  {item.explanation}
                </p>
              </div>
            ))}
            {careerSignals.slice(0, 1).map((signal, idx) => (
              <div key={`career-${idx}`} className="pt-2.5 border-t border-[#24352C] space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] text-[#7A857E] font-medium">
                  <Compass className="w-3.5 h-3.5 text-[#159A72]" />
                  <span>Career Direction</span>
                </div>
                <ReportSubheading tone="dark" className="text-[14.5px]">
                  {signal.role}
                </ReportSubheading>
                <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                  {signal.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Card 3: What You Could Improve & Next Step */}
        <div className="p-4 rounded-[8px] bg-[#151A17] border border-[#24352C] space-y-3">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F7F6F1]">
            <Lightbulb className="w-4 h-4 text-[#159A72] shrink-0" />
            <span>What You Could Improve</span>
          </div>
          <div className="space-y-3.5">
            {developmentAreas.slice(0, 1).map((area, idx) => (
              <div key={`dev-${idx}`} className="space-y-1">
                <ReportSubheading tone="dark" className="text-[14.5px]">
                  {area.title}
                </ReportSubheading>
                <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                  {area.explanation}
                </p>
              </div>
            ))}
            {recommendedNextSteps.slice(0, 1).map((item, idx) => (
              <div key={`step-${idx}`} className="pt-2.5 border-t border-[#24352C] space-y-1">
                <span className="text-[12px] text-[#7A857E] font-medium block">
                  Recommended Next Step
                </span>
                <ReportSubheading tone="dark" className="text-[14.5px]">
                  {item.title}
                </ReportSubheading>
                <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                  {item.reason}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Basis Footer */}
      <div className="pt-3 border-t border-[#24352C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <ReportMeta tone="dark" className="text-[#A8B3AC]">
          Based on: {evidenceBasis.repositoriesCount} projects · {evidenceBasis.commitsCount} commits · {evidenceBasis.technologiesCount} technologies · {evidenceBasis.skillsCount} skills
        </ReportMeta>
        <div className="flex items-center gap-2">
          <ReportMeta tone="dark">Based on code &amp; project files in your repositories</ReportMeta>
          {evidenceTraceabilityKey && (
            <ReportCode tone="dark">{evidenceTraceabilityKey.slice(0, 8)}</ReportCode>
          )}
        </div>
      </div>
    </div>
  );
}
