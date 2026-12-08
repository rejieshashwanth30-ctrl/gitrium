"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import { formatDate, cn } from "@/lib/utils";
import {
  ReportTitle,
  ReportSection,
  ReportSubheading,
  ReportBody,
  ReportMeta,
  ReportMetric,
  ReportCode,
} from "@/components/reports/ReportTypography";
import {
  ClipboardCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  GitBranch,
  Share2,
  Copy,
  Check,
  Loader2,
  ShieldCheck,
  Lock,
  ExternalLink,
} from "lucide-react";

type DefenseViewMode = "select" | "intro" | "active" | "result";

const EVALUATION_CRITERIA = [
  "Architecture understanding",
  "Technical decision reasoning",
  "Code ownership understanding",
  "Trade-off awareness",
  "Understanding of dependencies",
  "Ability to explain real implementation choices",
];

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    "Verified Reasoning": "bg-[#DDF4EA] text-[#087453] border-[#B7E7D4]",
    Completed: "bg-[#18352B] text-[#159A72] border-[#27382F]",
    "In progress": "bg-[#2E201B] text-[#D97745] border-[#48281E]",
    Available: "bg-[#151A17] text-[#CBD3CE] border-[#2E3E34]",
    "Not attempted": "bg-[#151A17] text-[#7A857E] border-[#24352C]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] text-[12px] font-sans font-medium border",
        styles[status] || styles["Available"]
      )}
    >
      {status === "Verified Reasoning" && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
      <span>{status}</span>
    </span>
  );
}

function CodeDefenseWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const preselectedRepoId = searchParams.get("repo") || "";
  const preselectedSessionId = searchParams.get("session") || "";

  const [mode, setMode] = useState<DefenseViewMode>("select");
  const [isLoading, setIsLoading] = useState(true);
  const [repositories, setRepositories] = useState<any[]>([]);
  const [pastSessions, setPastSessions] = useState<any[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<string>("");

  const [activeSession, setActiveSession] = useState<any | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answerDraft, setAnswerDraft] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(300);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    const data = await gitriumApi.getCodeDefenseOverview();
    if (data) {
      setRepositories(data.repositories || []);
      setPastSessions(data.sessions || []);

      if (preselectedRepoId) {
        const matched = (data.repositories || []).find((r: any) => r.id === preselectedRepoId);
        if (matched) {
          setSelectedRepoId(matched.id);
          if (matched.eligible && !matched.activeSessionId) {
            setMode("intro");
          }
        }
      } else if (!selectedRepoId && (data.repositories || []).length > 0) {
        const firstEligible = (data.repositories || []).find((r: any) => r.eligible);
        setSelectedRepoId(firstEligible?.id || data.repositories[0].id);
      }
    } else {
      setErrorMessage("Unable to load your Code Defense repositories right now.");
    }
    setIsLoading(false);
  }, [preselectedRepoId, selectedRepoId]);

  const openSession = useCallback(async (sessionId: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    const session = await gitriumApi.getCodeDefenseSession(sessionId);
    if (!session) {
      setErrorMessage("Could not find that Code Defense session.");
      setMode("select");
      setIsLoading(false);
      return;
    }

    setActiveSession(session);
    if (session.status === "IN_PROGRESS") {
      const firstUnanswered = (session.questions || []).findIndex((q: any) => !q.answer);
      setCurrentQuestionIdx(firstUnanswered >= 0 ? firstUnanswered : 0);
      const remaining = Math.max(
        0,
        Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsRemaining(remaining);
      setMode("active");
    } else {
      setMode("result");
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (preselectedSessionId) {
      void openSession(preselectedSessionId);
    } else {
      void loadOverview();
    }
  }, [preselectedSessionId, openSession, loadOverview]);

  // Subtle calm 1-second session countdown while active
  useEffect(() => {
    if (mode !== "active" || !activeSession || activeSession.status !== "IN_PROGRESS") {
      return;
    }

    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(activeSession.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsRemaining(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        void (async () => {
          const res = await gitriumApi.updateCodeDefenseSession(activeSession.id, {
            action: "expire",
          });
          if (res.success && res.session) {
            setActiveSession(res.session);
            setMode("result");
            setErrorMessage(
              "Your defense session expired. Any submitted answers were saved to your assessment."
            );
          }
        })();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [mode, activeSession]);

  const selectedRepo = repositories.find((r) => r.id === selectedRepoId) || null;

  const handleOpenIntro = () => {
    if (!selectedRepo) return;
    if (!selectedRepo.eligible) {
      setErrorMessage(
        selectedRepo.ineligibleReason ||
          "Complete repository analysis before starting Code Defense."
      );
      return;
    }
    if (selectedRepo.activeSessionId) {
      void openSession(selectedRepo.activeSessionId);
      return;
    }
    setErrorMessage(null);
    setMode("intro");
  };

  const handleBeginDefense = async () => {
    if (!selectedRepo || isStarting) return;
    setIsStarting(true);
    setErrorMessage(null);
    const res = await gitriumApi.startCodeDefenseSession(selectedRepo.id);
    setIsStarting(false);

    if (!res.success || !res.session) {
      setErrorMessage(
        res.error || "Code Defense is temporarily unavailable. Your repository data is safe."
      );
      return;
    }

    setActiveSession(res.session);
    setCurrentQuestionIdx(0);
    setAnswerDraft("");
    setSecondsRemaining(
      Math.max(0, Math.floor((new Date(res.session.expiresAt).getTime() - Date.now()) / 1000))
    );
    setMode("active");
  };

  const handleSubmitAnswer = async (completeEarly = false) => {
    if (!activeSession || isSubmitting) return;
    const questions = activeSession.questions || [];
    const currentQuestion = questions[currentQuestionIdx];
    if (!currentQuestion) return;

    if (answerDraft.trim().length < 10) {
      setErrorMessage("Please write at least 10 characters explaining your engineering decision.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    const res = await gitriumApi.submitCodeDefenseAnswer(activeSession.id, {
      questionId: currentQuestion.id,
      answer: answerDraft,
      completeEarly,
    });

    setIsSubmitting(false);

    if (!res.success) {
      if (res.code === "SESSION_EXPIRED") {
        await openSession(activeSession.id);
      }
      setErrorMessage(
        res.error || "Unable to submit right now. Your answer draft is preserved."
      );
      return;
    }

    setAnswerDraft("");
    if (res.sessionCompleted || currentQuestionIdx >= questions.length - 1) {
      await openSession(activeSession.id);
      void loadOverview();
    } else {
      // Refresh session silently and advance to next question
      const updated = await gitriumApi.getCodeDefenseSession(activeSession.id);
      if (updated) {
        setActiveSession(updated);
      }
      setCurrentQuestionIdx((prev) => Math.min(questions.length - 1, prev + 1));
    }
  };

  const handleFinishEarly = async () => {
    if (!activeSession || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    const res = await gitriumApi.updateCodeDefenseSession(activeSession.id, {
      action: "complete",
    });
    setIsSubmitting(false);
    if (res.success && res.session) {
      setActiveSession(res.session);
      setMode("result");
      void loadOverview();
    } else {
      setErrorMessage(res.error || "Unable to complete session cleanly.");
    }
  };

  const handleToggleShare = async () => {
    if (!activeSession || shareLoading) return;
    setShareLoading(true);
    const nextShareState = !activeSession.isPubliclyShared;
    const res = await gitriumApi.updateCodeDefenseSession(activeSession.id, {
      isPubliclyShared: nextShareState,
    });
    setShareLoading(false);
    if (res.success && res.session) {
      setActiveSession(res.session);
    }
  };

  const handleCopyShareUrl = () => {
    if (!activeSession?.shareToken || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/verify/defense/${activeSession.shareToken}`;
    navigator.clipboard.writeText(shareUrl);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 font-sans max-w-5xl mx-auto">
        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-[8px] border border-[#D97745]/50 bg-[#2E201B] text-[#F7F6F1] text-[13.5px] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#D97745] shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-[12px] text-[#CBD3CE] hover:text-white shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-12 flex flex-col items-center justify-center gap-3 text-[#A8B3AC]">
            <Loader2 className="w-6 h-6 animate-spin text-[#159A72]" />
            <ReportMeta tone="dark">Loading Code Defense workspace...</ReportMeta>
          </div>
        ) : mode === "select" ? (
          /* =============================================================== */
          /* 1 & 3. CODE DEFENSE HUB & REPOSITORY SELECTION                  */
          /* =============================================================== */
          <div className="space-y-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#24352C]">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[#159A72] text-[12px] font-medium mb-2">
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Optional Verification Layer</span>
                </div>
                <ReportTitle tone="dark">Code Defense</ReportTitle>
                <ReportBody tone="dark" className="mt-1 text-[#A8B3AC]">
                  Defend the engineering decisions behind your verified work. Gitrium verified what you built — now optionally prove why you built it that way.
                </ReportBody>
              </div>

              {selectedRepo && (
                <Button
                  variant="emerald"
                  size="md"
                  onClick={handleOpenIntro}
                  disabled={!selectedRepo.eligible}
                  className="bg-[#087453] hover:bg-[#159A72] text-white gap-2 shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {selectedRepo.activeSessionId
                      ? "Resume 5-Minute Defense"
                      : "Start 5-Minute Defense"}
                  </span>
                </Button>
              )}
            </div>

            {/* Repository Selection */}
            <ReportSection
              tone="dark"
              title="Select a Repository to Defend"
              description="Only repositories with completed Gitrium analysis and verified commit evidence are eligible."
            >
              {repositories.length === 0 ? (
                <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-10 text-center space-y-3">
                  <ReportSubheading tone="dark">No Repositories Available</ReportSubheading>
                  <ReportBody tone="dark" className="text-[#A8B3AC] max-w-md mx-auto">
                    Complete repository analysis before starting Code Defense.
                  </ReportBody>
                  <Link href="/dashboard">
                    <Button variant="emerald" size="sm" className="bg-[#087453] text-white mt-2">
                      Return to Dashboard
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {repositories.map((repo) => {
                    const isSelected = selectedRepoId === repo.id;
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        onClick={() => {
                          setSelectedRepoId(repo.id);
                          setErrorMessage(null);
                        }}
                        className={cn(
                          "text-left p-5 rounded-[11px] border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#159A72]",
                          isSelected
                            ? "border-[#159A72] bg-[#182820]"
                            : "border-[#27382F] bg-[#18201C] hover:border-[#395244]",
                          !repo.eligible && "opacity-75"
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-[16px] font-semibold text-[#F7F6F1] truncate">
                                {repo.name}
                              </span>
                              {repo.isPrivate && (
                                <Lock className="w-3.5 h-3.5 text-[#7A857E] shrink-0" />
                              )}
                            </div>
                            <ReportMeta tone="dark" className="block mt-0.5 text-[#A8B3AC]">
                              {repo.primaryLanguage}
                              {repo.framework ? ` · ${repo.framework}` : ""} · Commit{" "}
                              <span className="font-mono">{repo.commitShaShort}</span>
                            </ReportMeta>
                          </div>
                          <StatusPill status={repo.defenseStatus} />
                        </div>

                        <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-[#24352C] text-[12px]">
                          <div>
                            <span className="text-[#7A857E] block">Last Analyzed</span>
                            <span className="text-[#F7F6F1] font-medium">
                              {formatDate(repo.lastAnalyzedAt)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#7A857E] block">Evidence Coverage</span>
                            <span className="text-[#159A72] font-medium">
                              {repo.evidenceCoverage}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#7A857E] block">Status</span>
                            <span className="text-[#F7F6F1] font-medium">
                              {repo.verificationStatus}
                            </span>
                          </div>
                        </div>

                        {!repo.eligible && (
                          <p className="mt-3 text-[12px] text-[#D97745]">
                            Complete repository analysis before starting Code Defense.
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedRepo && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <ReportMeta tone="dark">
                    Selected repository: <strong className="text-[#F7F6F1]">{selectedRepo.name}</strong>
                    {selectedRepo.latestScore !== null && ` · Latest assessment: ${selectedRepo.latestScore}/100`}
                  </ReportMeta>
                  <div className="flex items-center gap-2.5">
                    {selectedRepo.latestSessionId && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openSession(selectedRepo.latestSessionId)}
                        className="border-[#2E3E34] bg-[#151A17] text-[#F7F6F1] hover:bg-[#24352C]"
                      >
                        View Latest Assessment
                      </Button>
                    )}
                    <Button
                      variant="emerald"
                      size="md"
                      onClick={handleOpenIntro}
                      disabled={!selectedRepo.eligible}
                      className="bg-[#087453] hover:bg-[#159A72] text-white gap-2"
                    >
                      <span>
                        {selectedRepo.activeSessionId
                          ? "Resume 5-Minute Defense"
                          : "Start 5-Minute Defense"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </ReportSection>

            {/* Recent Defense History */}
            {pastSessions.length > 0 && (
              <ReportSection
                tone="dark"
                title="Previous Defense Sessions"
                description="Completed verification assessments locked to specific repository commit states."
              >
                <div className="space-y-2.5">
                  {pastSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="p-4 rounded-[9px] border border-[#27382F] bg-[#18201C] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#F7F6F1]">
                            {sess.repositoryName}
                          </span>
                          <StatusPill
                            status={
                              sess.status === "IN_PROGRESS"
                                ? "In progress"
                                : sess.verifiedReasoning
                                ? "Verified Reasoning"
                                : "Completed"
                            }
                          />
                        </div>
                        <ReportMeta tone="dark" className="block mt-1">
                          Commit <ReportCode tone="dark">{sess.repositoryCommitSha.slice(0, 7)}</ReportCode> ·{" "}
                          {sess.answeredCount}/{sess.questionCount} questions answered ·{" "}
                          {formatDate(sess.completedAt || sess.startedAt)}
                        </ReportMeta>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        {sess.status !== "IN_PROGRESS" && (
                          <span className="text-[16px] font-bold text-[#159A72] tabular-nums">
                            {sess.overallScore} / 100
                          </span>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void openSession(sess.id)}
                          className="border-[#2E3E34] bg-[#151A17] text-[#F7F6F1] hover:bg-[#24352C]"
                        >
                          {sess.status === "IN_PROGRESS" ? "Resume" : "View Result"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ReportSection>
            )}
          </div>
        ) : mode === "intro" && selectedRepo ? (
          /* =============================================================== */
          /* 2. COMPACT INTRODUCTION SCREEN                                  */
          /* =============================================================== */
          <div className="max-w-2xl mx-auto rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 sm:p-8 space-y-6">
            <div className="space-y-2 border-b border-[#24352C] pb-5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[#159A72] text-[12px] font-medium">
                <Clock className="w-3.5 h-3.5" />
                <span>5-Minute Evidence Verification</span>
              </div>
              <ReportTitle tone="dark">5-Minute Code Defense</ReportTitle>
              <ReportBody tone="dark" className="text-[#CBD3CE]">
                Gitrium will ask you a few questions based on your verified repository evidence. You will have approximately 5 minutes to explain your engineering decisions. Your answers are evaluated against the repository evidence already analyzed by Gitrium.
              </ReportBody>
            </div>

            <div className="p-4 rounded-[8px] bg-[#151A17] border border-[#24352C] flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <div>
                <span className="text-[#7A857E]">Target Repository: </span>
                <span className="text-[#F7F6F1] font-semibold">{selectedRepo.name}</span>
              </div>
              <div>
                <span className="text-[#7A857E]">Locked State: </span>
                <ReportCode tone="dark">{selectedRepo.commitShaShort}</ReportCode>
              </div>
            </div>

            <div className="space-y-3">
              <ReportSubheading tone="dark">What will be evaluated?</ReportSubheading>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[14px] text-[#CBD3CE]">
                {EVALUATION_CRITERIA.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#159A72] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-[#24352C] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  setMode("select");
                  if (preselectedRepoId) router.replace("/code-defense");
                }}
                className="border-[#2E3E34] bg-[#151A17] text-[#F7F6F1] hover:bg-[#24352C]"
              >
                Cancel
              </Button>
              <Button
                variant="emerald"
                size="md"
                isLoading={isStarting}
                onClick={handleBeginDefense}
                className="bg-[#087453] hover:bg-[#159A72] text-white gap-2"
              >
                <span>Begin Defense</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : mode === "active" && activeSession ? (
          /* =============================================================== */
          /* 9–11. FOCUSED DISTRACTION-FREE DEFENSE INTERFACE                */
          /* =============================================================== */
          (() => {
            const questions = activeSession.questions || [];
            const currentQ = questions[currentQuestionIdx];
            const answeredCount = questions.filter((q: any) => Boolean(q.answer)).length;
            const isLastQuestion = currentQuestionIdx >= questions.length - 1;

            return (
              <div className="max-w-3xl mx-auto space-y-5">
                {/* Accessible Top Bar: Progress & Subtle Timer */}
                <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="font-semibold text-[#F7F6F1]">
                        {activeSession.repositoryName}
                      </span>
                      <span className="text-[#7A857E]">·</span>
                      <span className="text-[#A8B3AC] flex items-center gap-1">
                        <GitBranch className="w-3.5 h-3.5 text-[#159A72]" />
                        <ReportCode tone="dark">
                          {activeSession.repositoryCommitSha.slice(0, 7)}
                        </ReportCode>
                      </span>
                    </div>
                    <div className="text-[12.5px] text-[#A8B3AC]">
                      Question {currentQuestionIdx + 1} of {questions.length} ·{" "}
                      {answeredCount} answered
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div
                      aria-live="polite"
                      aria-label="Time remaining in Code Defense"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#151A17] border border-[#24352C] text-[14px] font-semibold text-[#F7F6F1] tabular-nums"
                    >
                      <Clock className="w-4 h-4 text-[#159A72]" />
                      <span>{formatTimer(secondsRemaining)}</span>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={handleFinishEarly}
                      className="border-[#2E3E34] bg-[#151A17] text-[#A8B3AC] hover:text-[#F7F6F1] hover:bg-[#24352C]"
                    >
                      End Early
                    </Button>
                  </div>
                </div>

                {/* Clean Step Progress Bar */}
                <div className="grid grid-cols-3 gap-2">
                  {questions.map((q: any, idx: number) => (
                    <div
                      key={q.id}
                      className={cn(
                        "h-1.5 rounded-[3px] transition-colors",
                        q.answer
                          ? "bg-[#159A72]"
                          : idx === currentQuestionIdx
                          ? "bg-[#34D399]"
                          : "bg-[#24352C]"
                      )}
                    />
                  ))}
                </div>

                {/* Current Question Card */}
                {currentQ && (
                  <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-5 sm:p-7 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[#159A72] text-[12px] font-medium">
                        {currentQ.category}
                      </span>
                      <ReportMeta tone="dark">
                        Grounded in {currentQ.evidenceCount || 1} verified evidence item
                        {(currentQ.evidenceCount || 1) === 1 ? "" : "s"} (
                        {currentQ.epistemicType === "INFERENCE"
                          ? "Structural Inference"
                          : "Direct Repository Fact"}
                        )
                      </ReportMeta>
                    </div>

                    <h2 className="text-[18px] sm:text-[21px] font-semibold text-[#F7F6F1] leading-[1.4]">
                      {currentQ.question}
                    </h2>

                    <div className="space-y-2">
                      <label
                        htmlFor="defense-answer-input"
                        className="block text-[13px] font-medium text-[#A8B3AC]"
                      >
                        Your engineering explanation
                      </label>
                      <textarea
                        id="defense-answer-input"
                        rows={6}
                        maxLength={4000}
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            void handleSubmitAnswer(false);
                          }
                        }}
                        placeholder="Explain the concrete reasoning, constraints, and trade-offs behind this implementation decision in your repository..."
                        className="w-full rounded-[8px] bg-[#151A17] border border-[#2E3E34] p-3.5 text-[14.5px] leading-[1.6] text-[#F7F6F1] placeholder-[#6B7670] focus:outline-none focus:border-[#159A72] focus:ring-1 focus:ring-[#159A72]"
                      />
                      <div className="flex items-center justify-between text-[12px] text-[#7A857E]">
                        <span>
                          Honest uncertainty (e.g., inherited code or unclear history) is evaluated neutrally.
                        </span>
                        <span className="tabular-nums">{answerDraft.length} / 4000</span>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      <ReportMeta tone="dark">Tip: Ctrl + Enter to submit</ReportMeta>
                      <Button
                        variant="emerald"
                        size="md"
                        isLoading={isSubmitting}
                        disabled={isSubmitting || answerDraft.trim().length < 10}
                        onClick={() => void handleSubmitAnswer(false)}
                        className="bg-[#087453] hover:bg-[#159A72] text-white gap-2"
                      >
                        <span>
                          {isLastQuestion
                            ? "Submit & Complete Defense"
                            : "Submit Answer & Next Question"}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : activeSession ? (
          /* =============================================================== */
          /* 16–21. CODE DEFENSE COMPLETE / ASSESSMENT RESULT                */
          /* =============================================================== */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#24352C]">
              <div>
                <ReportMeta tone="dark" className="text-[#159A72] font-semibold block mb-1">
                  Gitrium Defense Assessment
                </ReportMeta>
                <ReportTitle tone="dark">Code Defense Complete</ReportTitle>
                <ReportMeta tone="dark" className="block mt-1 text-[#A8B3AC]">
                  {activeSession.repositoryName} · Commit{" "}
                  <ReportCode tone="dark">
                    {activeSession.repositoryCommitSha.slice(0, 7)}
                  </ReportCode>{" "}
                  · Analysis Version <ReportCode tone="dark">{activeSession.analysisVersion}</ReportCode>
                </ReportMeta>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={shareLoading}
                  onClick={handleToggleShare}
                  className="border-[#2E3E34] bg-[#151A17] text-[#F7F6F1] hover:bg-[#24352C] gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#159A72]" />
                  <span>
                    {activeSession.isPubliclyShared
                      ? "Public Verification Active"
                      : "Enable Public Share Link"}
                  </span>
                </Button>

                {activeSession.isPubliclyShared && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCopyShareUrl}
                      className="border-[#2E3E34] bg-[#151A17] text-[#159A72] hover:bg-[#24352C] gap-1.5"
                    >
                      {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{shareCopied ? "Copied Link" : "Copy Share Link"}</span>
                    </Button>
                    <Link
                      href={`/verify/defense/${activeSession.shareToken}`}
                      className="inline-flex items-center gap-1 text-[13px] text-[#159A72] hover:underline px-2"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </>
                )}

                <Button
                  variant="emerald"
                  size="sm"
                  onClick={() => {
                    setActiveSession(null);
                    setMode("select");
                    router.replace("/code-defense");
                    void loadOverview();
                  }}
                  className="bg-[#087453] hover:bg-[#159A72] text-white"
                >
                  Back to Code Defense
                </Button>
              </div>
            </div>

            {activeSession.commitChangedDuringSession && (
              <div className="p-3.5 rounded-[8px] border border-[#D97745]/50 bg-[#2E201B] text-[13px] text-[#F7F6F1]">
                Note: This repository received new commits after this defense began. Results remain accurately locked to commit{" "}
                <ReportCode tone="dark">
                  {activeSession.repositoryCommitSha.slice(0, 7)}
                </ReportCode>
                .
              </div>
            )}

            {/* Overall Score & Verified Reasoning Badge */}
            <div className="p-6 rounded-[11px] border border-[#27382F] bg-[#18201C] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                {activeSession.verifiedReasoning ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[5px] bg-[#DDF4EA] border border-[#B7E7D4] text-[#087453] text-[13px] font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Verified Reasoning</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[5px] bg-[#151A17] border border-[#2E3E34] text-[#A8B3AC] text-[13px] font-medium">
                    <span>Verification Threshold Not Met (70+ required)</span>
                  </div>
                )}

                <ReportBody tone="dark" className="text-[#F7F6F1]">
                  {activeSession.summary}
                </ReportBody>

                <ReportMeta tone="dark" className="block">
                  {activeSession.verifiedReasoning
                    ? "Verified Reasoning indicates the developer demonstrated understanding of selected engineering decisions represented in the analyzed repository."
                    : "Review the feedback below and complete another defense session when ready."}
                </ReportMeta>
              </div>

              <div className="shrink-0 text-left md:text-right">
                <span className="text-[12px] text-[#A8B3AC] block">Overall Assessment</span>
                <div className="text-[34px] font-bold text-[#F7F6F1] tabular-nums leading-tight">
                  {activeSession.overallScore}{" "}
                  <span className="text-[16px] font-normal text-[#7A857E]">/ 100</span>
                </div>
              </div>
            </div>

            {/* 5 Dimension Scores */}
            <ReportSection tone="dark" title="Assessment Breakdown">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <ReportMetric
                  tone="dark"
                  label="Architecture Understanding"
                  value={activeSession.architectureScore}
                  accent={activeSession.architectureScore >= 70}
                />
                <ReportMetric
                  tone="dark"
                  label="Technical Reasoning"
                  value={activeSession.reasoningScore}
                  accent={activeSession.reasoningScore >= 70}
                />
                <ReportMetric
                  tone="dark"
                  label="Evidence Alignment"
                  value={activeSession.evidenceAlignmentScore}
                  accent={activeSession.evidenceAlignmentScore >= 70}
                />
                <ReportMetric
                  tone="dark"
                  label="Trade-off Awareness"
                  value={activeSession.tradeoffScore}
                  accent={activeSession.tradeoffScore >= 70}
                />
                <ReportMetric
                  tone="dark"
                  label="Repository Understanding"
                  value={activeSession.repositoryUnderstandingScore}
                  accent={activeSession.repositoryUnderstandingScore >= 70}
                />
              </div>
            </ReportSection>

            {/* Strengths & Areas to Improve */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-[11px] border border-[#27382F] bg-[#18201C] space-y-3">
                <ReportSubheading tone="dark" className="text-[#159A72]">
                  Verified Strengths
                </ReportSubheading>
                {(activeSession.verifiedStrengths || []).length === 0 ? (
                  <ReportMeta tone="dark">
                    No qualifying strengths recorded in this session yet.
                  </ReportMeta>
                ) : (
                  <ul className="space-y-2 text-[14px] text-[#CBD3CE] leading-[1.55]">
                    {activeSession.verifiedStrengths.map((s: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#159A72] mt-0.5 shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-5 rounded-[11px] border border-[#27382F] bg-[#18201C] space-y-3">
                <ReportSubheading tone="dark" className="text-[#D97745]">
                  Areas to Improve
                </ReportSubheading>
                {(activeSession.areasToImprove || []).length === 0 ? (
                  <ReportMeta tone="dark">
                    All five reasoning dimensions met the verification benchmark.
                  </ReportMeta>
                ) : (
                  <ul className="space-y-2 text-[14px] text-[#CBD3CE] leading-[1.55]">
                    {activeSession.areasToImprove.map((item: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-[#D97745] mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Question-by-Question Evidence Traceability */}
            <ReportSection
              tone="dark"
              title="Question Evidence & Evaluation Details"
              description="Each question traces directly to verified repository artifacts."
            >
              <div className="space-y-3">
                {(activeSession.questions || []).map((q: any) => (
                  <div
                    key={q.id}
                    className="p-5 rounded-[11px] border border-[#27382F] bg-[#18201C] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#159A72] px-2.5 py-0.5 rounded bg-[#18352B] border border-[#27382F]">
                        Q{q.questionNumber} · {q.category} ({q.epistemicType})
                      </span>
                      {q.answer ? (
                        <span className="text-[14px] font-semibold text-[#F7F6F1] tabular-nums">
                          Score: {q.answer.score} / 100
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#7A857E]">Not answered</span>
                      )}
                    </div>

                    <p className="text-[15px] font-semibold text-[#F7F6F1] leading-[1.45]">
                      {q.question}
                    </p>

                    {q.answer && (
                      <div className="space-y-2.5 pt-2 border-t border-[#24352C]">
                        <div>
                          <span className="text-[12px] font-medium text-[#7A857E] block mb-1">
                            Your explanation
                          </span>
                          <p className="text-[14px] text-[#CBD3CE] bg-[#151A17] p-3 rounded-[6px] border border-[#24352C] leading-[1.6]">
                            {q.answer.answer}
                          </p>
                        </div>
                        <div>
                          <span className="text-[12px] font-medium text-[#159A72] block mb-1">
                            Evidence evaluation
                          </span>
                          <p className="text-[14px] text-[#A8B3AC] leading-[1.6]">
                            {q.answer.evaluation}
                          </p>
                        </div>
                      </div>
                    )}

                    {Array.isArray(q.evidenceReferences) && q.evidenceReferences.length > 0 && (
                      <div className="pt-2 border-t border-[#24352C] space-y-1">
                        <span className="text-[12px] font-medium text-[#7A857E] block">
                          Linked Repository Evidence
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {q.evidenceReferences.map((ref: any, idx: number) => (
                            <span
                              key={idx}
                              className="text-[12px] px-2 py-0.5 rounded bg-[#151A17] border border-[#24352C] text-[#A8B3AC]"
                            >
                              {ref.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </ReportSection>
          </div>
        ) : null}
      </div>
    </DashboardLayout>
  );
}

export default function CodeDefensePage() {
  return (
    <Suspense
      fallback={
        <DashboardLayout>
          <div className="p-12 flex items-center justify-center text-[#A8B3AC] font-sans">
            <Loader2 className="w-6 h-6 animate-spin text-[#159A72]" />
          </div>
        </DashboardLayout>
      }
    >
      <CodeDefenseWorkspace />
    </Suspense>
  );
}
