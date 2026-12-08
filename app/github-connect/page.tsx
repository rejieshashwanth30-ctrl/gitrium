"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GitriumLogo } from "@/components/logo/GitriumLogo";
import { Button } from "@/components/ui/Button";
import {
  Github,
  ShieldCheck,
  Lock,
  ArrowRight,
  Eye,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
} from "lucide-react";
import { initiateGitHubConnect } from "@/lib/auth/githubAuthClient";

function getSafeErrorMessage(error: string | null, description: string | null): string {
  if (!error && !description) return "";

  const errCode = (error || "").trim();
  const desc = description ? decodeURIComponent(description).trim() : "";

  // 1. Explicit categorized error codes
  switch (errCode) {
    case "GITHUB_TOKEN_INVALID":
    case "invalid_token":
      return "GitHub authorization did not yield a valid access token. Please re-authorize GitHub.";
    case "GITHUB_TOKEN_MISSING":
    case "no_provider_token":
      return "No GitHub access token was returned by OAuth. Please ensure requested permissions (repo, read:user) are approved.";
    case "GITHUB_TOKEN_EXPIRED":
      return "Your GitHub authorization has expired or was revoked. Please reconnect your GitHub account.";
    case "OAUTH_CODE_EXCHANGE_FAILED":
    case "exchange_failed":
      return desc && desc !== errCode
        ? `OAuth session exchange failed: ${desc}. Please try connecting again.`
        : "OAuth session exchange failed. Please re-authorize your GitHub account.";
    case "GITHUB_RATE_LIMITED":
      return "GitHub API rate limit reached. Please wait a few minutes before reconnecting.";
    case "SUPABASE_SESSION_MISSING":
    case "profile_not_found":
      return "Could not resolve your user session. Please log in again before connecting GitHub.";
    case "OAUTH_PROVIDER_ERROR":
    case "oauth_init_failed":
      return desc && desc !== errCode
        ? `Authentication provider error: ${desc}`
        : "GitHub OAuth could not be initialized with authentication provider. Please try again.";
    case "OAUTH_CALLBACK_ERROR":
    case "callback_error":
      return desc && desc !== errCode
        ? `OAuth callback notice: ${desc}`
        : "An unexpected error occurred during GitHub authorization callback. Please try again.";
    case "DATABASE_UNREACHABLE":
      return "Unable to reach PostgreSQL database. Please try again in a moment.";
    case "DATABASE_TIMEOUT":
      return "Database connection timed out. Please try again shortly.";
    case "DATABASE_AUTH_FAILED":
      return "Database authentication failed. Please verify database credentials.";
    case "DATABASE_SCHEMA_MISSING":
      return "Gitrium database is temporarily syncing schema. Please try connecting again in a moment.";
    case "GITHUB_ACCOUNT_ALREADY_LINKED":
      return "This GitHub account is already connected to another Gitrium user profile.";
    case "access_denied":
      return "GitHub authorization was canceled or denied. Please approve the GitHub permissions to proceed.";
    default:
      if (desc && desc.length > 0) {
        return `Authorization notice: ${desc}`;
      }
      return "GitHub authorization could not be completed. Please try again.";
  }
}

function GitHubConnectContent() {
  const [isConnecting, setIsConnecting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const errorDescParam = searchParams.get("error_description");
  const isEmailConfirmed = searchParams.get("confirmed") === "true" || searchParams.get("email_verified") === "true";
  const errorMessage = localError || getSafeErrorMessage(errorParam, errorDescParam);

  const handleConnect = async () => {
    if (isConnecting) return;
    setIsConnecting(true);
    setLocalError(null);
    try {
      await initiateGitHubConnect("/dashboard");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to initiate GitHub authorization.");
      setIsConnecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F1] text-[#17201B] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center mb-7">
        <GitriumLogo variant="full" size="lg" textColor="dark" className="justify-center" />
        <h1 className="mt-6 text-2xl sm:text-3xl font-extrabold font-mono text-[#17201B] tracking-tight uppercase">
          Connect your GitHub
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-[#56635C] max-w-md mx-auto">
          Turn your development history, commits, and pull requests into verifiable evidence-backed intelligence.
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="rounded-[12px] border border-[#DDE1DC] bg-white p-6 sm:p-9 shadow-subtle space-y-6">
          {/* Step Indicator */}
          <div className="flex items-center justify-between pb-4 border-b border-[#EFEEE8] text-xs font-mono">
            <span className="text-[#159A72] font-bold">STEP 01 OF 02: AUTHORIZATION</span>
            <span className="text-[#7A857E]">NEXT: AUTOMATIC SYNC &amp; DASHBOARD</span>
          </div>

          {/* Email Confirmation Success Banner */}
          {isEmailConfirmed && (
            <div className="p-3.5 rounded-[7px] bg-[#DDF4EA] border border-[#159A72]/30 text-[#087453] text-xs flex items-center gap-2 font-mono">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-[#159A72]" />
              <span>Email confirmed successfully! Next: authorize your GitHub account to start syncing code evidence.</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-[7px] bg-[#FAF0ED] border border-[#F3E3D8] text-[#D97745] text-xs flex items-center justify-between gap-2 font-mono">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <Link
                href="/github-connect"
                className="text-xs text-[#D97745] hover:text-[#b85b2e] underline shrink-0 font-sans"
              >
                Dismiss
              </Link>
            </div>
          )}

          {/* Connect Box */}
          <div className="p-6 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] text-center font-mono">
            <div className="w-12 h-12 rounded-[8px] bg-[#151A17] text-white flex items-center justify-center mx-auto mb-3 shadow-xs">
              <Github className="w-6 h-6 text-white" />
            </div>
            <h3 className="text-base font-bold text-[#17201B] mb-1">GitHub OAuth Ready</h3>
            <p className="text-xs text-[#56635C] max-w-sm mx-auto mb-5 font-sans">
              Connect your personal account or organization to generate an evidence vault for your developer profile.
            </p>

            <Button
              variant="emerald"
              size="lg"
              onClick={handleConnect}
              disabled={isConnecting}
              isLoading={isConnecting}
              className="w-full sm:w-auto px-6 gap-2 bg-[#087453] hover:bg-[#159A72] text-white"
            >
              <Github className="w-4 h-4" />
              <span>{isConnecting ? "Connecting to GitHub..." : "Connect GitHub Account"}</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </div>

          {/* GitHub OAuth Screen Transparency Callout */}
          <div className="p-4 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] space-y-2.5 font-sans text-xs text-[#56635C]">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-[#17201B] uppercase tracking-wider">
              <Info className="w-4 h-4 text-[#159A72]" />
              <span>Understanding GitHub&apos;s Authorization Screen</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              When you click Connect, GitHub displays standard OAuth application details:
            </p>
            <div className="p-3 rounded-[6px] bg-white border border-[#DDE1DC] space-y-1.5 font-mono text-[11px]">
              <div>
                <span className="text-[#159A72] font-bold mr-1.5">•</span>
                <strong className="text-[#17201B]">&quot;ADYK Gitrium by rejieshashwanth30-ctrl&quot;</strong>: Identifies the registered application publisher.
              </div>
              <div>
                <span className="text-[#159A72] font-bold mr-1.5">•</span>
                <strong className="text-[#17201B]">&quot;wants to access your [your_account]&quot;</strong>: Confirms YOUR GitHub account granting permission.
              </div>
            </div>
            <div className="pt-1 flex items-center justify-between text-[11px] text-[#7A857E]">
              <span>Using a different GitHub account?</span>
              <a
                href="https://github.com/login"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#159A72] hover:text-[#087453] hover:underline flex items-center gap-1 font-mono font-medium"
              >
                <span>Switch account on GitHub</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Permission Breakdown */}
          <div className="space-y-3 pt-1 font-mono">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#7A857E]">
              Clear Security &amp; Permission Boundary:
            </h4>

            <div className="space-y-2.5">
              <div className="flex items-start gap-3 p-3 rounded-[6px] bg-white border border-[#DDE1DC]">
                <Eye className="w-4 h-4 text-[#159A72] mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-xs font-bold text-[#17201B] block">Read-Only Metadata Access</span>
                  <span className="text-[11px] text-[#56635C] font-sans">
                    Gitrium only reads commit DAGs, pull request status, and repository file hierarchies. We never ask for write access.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-[6px] bg-white border border-[#DDE1DC]">
                <Lock className="w-4 h-4 text-[#087453] mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-xs font-bold text-[#17201B] block">No Proprietary Code Retention</span>
                  <span className="text-[11px] text-[#56635C] font-sans">
                    Your source code is never cached, sold, trained on, or hosted on Gitrium servers. Only synthesized evidence hashes persist.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-[6px] bg-white border border-[#DDE1DC]">
                <ShieldCheck className="w-4 h-4 text-[#159A72] mt-0.5 flex-shrink-0" />
                <div>
                  <span className="text-xs font-bold text-[#17201B] block">Granular Repository Control</span>
                  <span className="text-[11px] text-[#56635C] font-sans">
                    Choose exactly which repositories are included in your public audit report in the next step.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-center mt-6 text-xs text-[#7A857E] font-mono">
          <Link href="/" className="hover:text-[#159A72] transition-colors">
            ← Return to Gitrium Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function GitHubConnectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F6F1]" />}>
      <GitHubConnectContent />
    </Suspense>
  );
}
