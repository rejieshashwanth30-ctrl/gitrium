"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { EvidenceStrengthBadge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import { Skill, SkillEvidence } from "@/types";
import {
  Cpu,
  CheckCircle2,
  ArrowRight,
  Github,
  Layers,
  Sparkles,
} from "lucide-react";
import { StructuredAIInsights } from "@/lib/intelligence/aiLayer";
import { cn } from "@/lib/utils";
import { ReportTitle, ReportBody, ReportSubheading } from "@/components/reports/ReportTypography";

export default function SkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [aiInsights, setAiInsights] = useState<StructuredAIInsights | null>(null);
  const [githubConnected, setGithubConnected] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("All");

  useEffect(() => {
    async function loadSkills() {
      try {
        const [profile, liveSkills, insights] = await Promise.all([
          gitriumApi.getProfile(),
          gitriumApi.getSkills(),
          gitriumApi.getAIInsights(),
        ]);
        setGithubConnected(profile?.github?.connectionStatus === "connected");
        if (Array.isArray(liveSkills)) {
          setSkills(liveSkills);
        }
        if (insights) {
          setAiInsights(insights);
        }
      } catch (err) {
        console.warn("Skills fetch error:", err);
      }
    }
    loadSkills();
  }, []);

  const categories = ["All", "Frontend", "Backend", "Mobile", "Database", "Architecture", "Data/AI", "Language"];

  const filteredSkills = skills.filter((s) =>
    selectedCategory === "All" ? true : s.category === selectedCategory
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 font-sans">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#24352C]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[#159A72] text-[12px] font-medium mb-2">
              <Cpu className="w-3.5 h-3.5" />
              <span>Skills &amp; Technologies</span>
            </div>
            <ReportTitle tone="dark">
              Skills Supported by Your Work
            </ReportTitle>
            <ReportBody tone="dark" className="mt-1 text-[#A8B3AC]">
              How strongly your GitHub activity supports each skill, based on your real projects and contributions.
            </ReportBody>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[13px] font-sans text-[#7A857E]">
              Total Verified: {skills.length} Skills
            </span>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "px-3 py-1.5 rounded-[6px] text-[13px] font-sans font-medium transition-colors border",
                selectedCategory === cat
                  ? "bg-[#18352B] border-[#159A72] text-[#F7F6F1]"
                  : "bg-[#18201C] border-[#27382F] text-[#A8B3AC] hover:text-[#F7F6F1]"
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Skills Grid / Empty State */}
        {skills.length === 0 ? (
          <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-[8px] bg-[#151A17] border border-[#2E3E34] text-[#159A72] flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <ReportSubheading tone="dark">
              {!githubConnected ? "GitHub not connected." : "Insufficient evidence for a reliable analysis."}
            </ReportSubheading>
            <ReportBody tone="dark" className="max-w-md mx-auto text-[#A8B3AC]">
              {!githubConnected
                ? "Connect GitHub to begin your analysis and prove your engineering skills with real commit data."
                : "Synchronize your active codebases to calculate deterministic evidence strength scores and skill evidence."}
            </ReportBody>
            {!githubConnected ? (
              <div className="pt-2">
                <Link href="/github-connect">
                  <Button
                    variant="emerald"
                    size="md"
                    className="gap-2 bg-[#087453] hover:bg-[#159A72] text-white"
                  >
                    <Github className="w-4 h-4" />
                    <span>Connect GitHub Account</span>
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="pt-2">
                <Link href="/dashboard">
                  <Button
                    variant="emerald"
                    size="md"
                    className="gap-2 bg-[#087453] hover:bg-[#159A72] text-white"
                  >
                    <span>Go to Dashboard &amp; Sync</span>
                  </Button>
                </Link>
              </div>
            )}
          </div>
        ) : filteredSkills.length === 0 ? (
          <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-8 text-center space-y-2">
            <p className="text-[14px] font-sans text-[#A8B3AC]">No skills found in category &quot;{selectedCategory}&quot;.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-sans">
            {filteredSkills.map((skill) => (
              <div
                key={skill.id}
                onClick={() => setSelectedSkill(skill)}
                className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 flex flex-col justify-between hover:border-[#159A72] transition-all cursor-pointer group shadow-subtle"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <span className="text-[12px] font-sans text-[#7A857E] block">
                        {skill.category}
                      </span>
                      <h3 className="text-[16px] font-semibold font-sans text-[#F7F6F1] group-hover:text-[#159A72] transition-colors">
                        {skill.name}
                      </h3>
                    </div>
                    <EvidenceStrengthBadge strength={skill.evidenceStrength} />
                  </div>

                  {/* Score Gauge */}
                  <div className="space-y-1.5 my-4">
                    <div className="flex justify-between text-[13px] font-sans">
                      <span className="text-[#A8B3AC]">Evidence Strength</span>
                      <span className="font-semibold text-[#159A72] tabular-nums">{skill.proficiencyScore}%</span>
                    </div>
                    <div className="h-2 w-full bg-[#151A17] rounded-[3px] overflow-hidden border border-[#24352C]">
                      <div
                        className="h-full bg-[#159A72] rounded-[3px] transition-all"
                        style={{ width: `${skill.proficiencyScore}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[12px] font-sans text-[#7A857E] pt-2 border-t border-[#24352C]">
                    <span>{skill.evidenceCount} Contributions</span>
                    <span>{skill.projectCount} Projects</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#24352C] flex items-center justify-between text-[13px] font-sans text-[#159A72] font-medium">
                  <span>View Skill Evidence</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedSkill && (
        <Modal
          isOpen={!!selectedSkill}
          onClose={() => setSelectedSkill(null)}
          title={`Skill Evidence: ${selectedSkill.name}`}
        >
          <div className="space-y-4 font-sans text-[13.5px]">
            <div className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between">
              <span className="text-[#A8B3AC]">Evidence Strength:</span>
              <span className="text-[15px] font-semibold text-[#159A72] tabular-nums">{selectedSkill.proficiencyScore}%</span>
            </div>
            <div className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] flex items-center justify-between">
              <span className="text-[#A8B3AC]">Strength Rating:</span>
              <EvidenceStrengthBadge strength={selectedSkill.evidenceStrength} />
            </div>
            <div className="p-3 rounded-[6px] bg-[#151A17] border border-[#24352C] space-y-1">
              <span className="text-[#A8B3AC] font-medium block">Project Evidence</span>
              <p className="text-[13.5px] text-[#F7F6F1] leading-[1.55]">
                Skill evidence computed across {selectedSkill.projectCount} project{selectedSkill.projectCount === 1 ? "" : "s"} and {selectedSkill.evidenceCount} recorded contributions.
              </p>
            </div>

            {/* Contextual AI Evidence Interpretation */}
            <div className="p-3.5 rounded-[6px] bg-[#151A17] border border-[#24352C] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#159A72]">
                <Sparkles className="w-3.5 h-3.5 text-[#159A72]" />
                <span>Engineering Insight</span>
              </div>
              <p className="text-[13.5px] text-[#A8B3AC] leading-[1.55]">
                {selectedSkill.evidenceCount >= 10
                  ? `Strong and repeated evidence found across ${selectedSkill.projectCount} project${selectedSkill.projectCount > 1 ? "s" : ""}. Your GitHub activity shows consistent practical experience using ${selectedSkill.name}.`
                  : `Emerging evidence found across ${selectedSkill.projectCount} project${selectedSkill.projectCount > 1 ? "s" : ""}. Further project updates and contributions will increase evidence for this skill.`}
              </p>
            </div>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
}
