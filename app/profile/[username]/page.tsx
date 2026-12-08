"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { GitriumLogo } from "@/components/logo/GitriumLogo";
import { Button } from "@/components/ui/Button";
import { EvidenceStrengthBadge } from "@/components/ui/Badge";
import { ContributionHeatmap } from "@/components/charts/ContributionHeatmap";
import { ContributionData } from "@/lib/services/gitriumApiService";
import { Skill } from "@/types";
import {
  ShieldCheck,
  Github,
  Share2,
  FileDown,
  Cpu,
  Loader2,
  AlertCircle,
} from "lucide-react";

interface PublicProfileResponse {
  profile: {
    displayName: string;
    username: string;
    githubUsername: string;
    avatarUrl: string | null;
    bio: string | null;
    location: string | null;
    company: string | null;
    website: string | null;
    isVerified: boolean;
    githubConnected: boolean;
  };
  repositories: Array<{
    id: string;
    name: string;
    fullName: string;
    description: string | null;
    primaryLanguage: string | null;
    commitCount: number;
    prCount: number;
    stars: number;
  }>;
  skills: Skill[];
  contributions: ContributionData;
}

export default function PublicProfilePage() {
  const params = useParams();
  const routeUsername = (params?.username as string) || "";
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadPublicData() {
      setIsLoading(true);
      setNotFoundError(false);
      try {
        const res = await fetch(`/api/public/profile/${encodeURIComponent(routeUsername)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          setNotFoundError(true);
          setData(null);
        } else {
          const json = await res.json();
          setData(json);
        }
      } catch (err) {
        console.warn("Failed to load public profile:", err);
        setNotFoundError(true);
      } finally {
        setIsLoading(false);
      }
    }
    if (routeUsername) {
      loadPublicData();
    }
  }, [routeUsername]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const profile = data?.profile;
  const repositories = data?.repositories || [];
  const skills = data?.skills || [];
  const displayName = profile?.displayName || routeUsername || "Developer";
  const githubUser = profile?.githubUsername || routeUsername || "developer";
  const totalCommits = repositories.reduce((sum, r) => sum + (r.commitCount || 0), 0);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center font-sans text-[13.5px] text-[#56635C] space-y-2">
        <Loader2 className="w-6 h-6 animate-spin text-[#159A72]" />
        <span>Loading verified developer vault...</span>
      </div>
    );
  }

  if (notFoundError || !profile) {
    return (
      <div className="min-h-screen bg-[#F7F6F1] flex flex-col items-center justify-center p-6 font-sans text-[#17201B] space-y-3 text-center">
        <AlertCircle className="w-8 h-8 text-[#D97745]" />
        <h1 className="text-[20px] font-semibold">Public Developer Profile Not Found</h1>
        <p className="text-[14px] text-[#56635C] max-w-md">
          No public Gitrium vault matches @{routeUsername}.
        </p>
        <Link href="/">
          <Button variant="emerald" size="sm" className="bg-[#087453] hover:bg-[#159A72] text-white">
            Return Home
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F1] text-[#17201B] font-sans flex flex-col justify-start print:bg-white">
      {/* Top Public Header */}
      <header className="border-b border-[#DDE1DC] bg-white/95 py-3.5 px-4 sm:px-8 flex items-center justify-between sticky top-0 z-40 backdrop-blur-md no-print">
        <GitriumLogo variant="full" size="md" textColor="dark" />

        <div className="flex items-center gap-2.5 font-sans">
          <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5 hidden sm:inline-flex text-[13px] border-[#DDE1DC] text-[#17201B]">
            <FileDown className="w-3.5 h-3.5 text-[#159A72]" />
            <span>Download PDF</span>
          </Button>

          <Button variant="emerald" size="sm" onClick={handleShare} className="gap-1.5 text-[13px] bg-[#087453] hover:bg-[#159A72] text-white">
            <Share2 className="w-3.5 h-3.5" />
            <span>{copied ? "Link Copied!" : "Share Profile"}</span>
          </Button>
        </div>
      </header>

      {/* Main Canvas */}
      <main className="max-w-5xl mx-auto w-full py-8 px-4 sm:px-6 lg:px-8 space-y-7 print:p-0">
        {/* Profile Identity Card */}
        <div className="rounded-[12px] border border-[#DDE1DC] bg-white p-6 sm:p-8 shadow-card space-y-6 print:border-[#E5E7E3] print:shadow-none">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6 border-b border-[#EFEEE8]">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-[8px] bg-[#087453] text-white font-bold flex items-center justify-center text-xl sm:text-2xl shadow-xs font-sans flex-shrink-0">
                {displayName.slice(0, 2).toUpperCase()}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-[22px] sm:text-[28px] font-bold font-sans text-[#17201B] leading-[1.2]">{displayName}</h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] bg-[#DDF4EA] text-[#087453] text-[12px] font-sans font-medium border border-[#B7E7D4]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#087453]" />
                    Gitrium Verified
                  </span>
                </div>

                <p className="text-[14px] text-[#56635C] mt-1.5 max-w-xl font-sans leading-[1.6]">
                  {profile.bio || "Developer portfolio indexed from verified GitHub activity."}
                </p>

                <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#56635C] font-sans pt-2">
                  <a
                    href={`https://github.com/${githubUser}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 hover:text-[#159A72] text-[#17201B] font-medium transition-colors"
                  >
                    <Github className="w-3.5 h-3.5 text-[#159A72]" />
                    <span>@{githubUser}</span>
                  </a>
                  {profile.location && (
                    <>
                      <span>•</span>
                      <span>{profile.location}</span>
                    </>
                  )}
                  {profile.company && (
                    <>
                      <span>•</span>
                      <span>{profile.company}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right font-sans text-[13px] text-[#56635C] shrink-0 self-start sm:self-center space-y-0.5">
              <div>Repositories Audited: <strong className="text-[#17201B] font-semibold">{repositories.length}</strong></div>
              <div>Commits Verified: <strong className="text-[#087453] font-semibold">{totalCommits}</strong></div>
            </div>
          </div>
        </div>

        {/* Contribution Cadence */}
        <ContributionHeatmap externalData={data?.contributions || null} />

        {/* Skills Section */}
        <div className="space-y-3">
          <h2 className="text-[18px] sm:text-[20px] font-semibold font-sans text-[#17201B] flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#087453]" />
            <span>Demonstrated Skills with Evidence Proofs</span>
          </h2>

          {skills.length === 0 ? (
            <div className="rounded-[11px] border border-[#DDE1DC] bg-white p-6 text-center font-sans text-[13.5px] text-[#56635C]">
              No verified skills indexed yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 font-sans">
              {skills.slice(0, 6).map((skill) => (
                <div
                  key={skill.id}
                  className="p-4 rounded-[11px] border border-[#DDE1DC] bg-white shadow-subtle flex flex-col justify-between space-y-3 print-avoid-break"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[15px] text-[#17201B]">{skill.name}</span>
                    <span className="text-[13px] font-semibold text-[#087453] tabular-nums">{skill.proficiencyScore}% Verified</span>
                  </div>

                  <div className="h-1.5 w-full bg-[#EFEEE8] rounded-[3px] overflow-hidden">
                    <div
                      className="h-full bg-[#159A72] rounded-[3px]"
                      style={{ width: `${skill.proficiencyScore}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[12px] text-[#56635C]">
                    <span>Category: {skill.category}</span>
                    <EvidenceStrengthBadge strength={skill.evidenceStrength} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
