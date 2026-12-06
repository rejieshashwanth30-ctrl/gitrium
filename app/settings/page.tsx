"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import { usePwa } from "@/components/pwa/PwaProvider";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import {
  Settings,
  User,
  Github,
  Lock,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Smartphone,
} from "lucide-react";

export default function SettingsPage() {
  const { experience } = usePwa();
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [company, setCompany] = useState("");
  const [githubUsername, setGithubUsername] = useState("");
  const [githubConnected, setGithubConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [dangerMsg, setDangerMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadProfile = async () => {
    const prof = await gitriumApi.getProfile();
    if (prof) {
      setName(prof.user.name);
      setBio(prof.user.bio || "");
      setCompany(prof.user.company || "");
      setGithubUsername(prof.github.username || "");
      setGithubConnected(prof.github.connectionStatus === "connected");
      setLastSyncedAt(prof.github.lastSyncedAt || null);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: name.trim(),
          company: company.trim() || null,
          bio: bio.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data.error || "Failed to save profile changes.");
      } else {
        gitriumApi.clearCache();
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      }
    } catch {
      setSaveError("Network error while saving profile changes.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncMsg(null);
    try {
      const res = await gitriumApi.triggerGitHubSync();
      setSyncMsg({ type: res.success ? "success" : "error", text: res.message });
      await loadProfile();
    } catch {
      setSyncMsg({ type: "error", text: "Sync failed. Please check network connection." });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDisconnect = async (purgeVault: boolean) => {
    if (isDisconnecting) return;
    const confirmed = window.confirm(
      purgeVault
        ? "Delete your entire synced evidence vault and disconnect GitHub? You can resync anytime after reconnecting."
        : "Disconnect your GitHub account? You can reconnect the same or a different GitHub account anytime."
    );
    if (!confirmed) return;

    setIsDisconnecting(true);
    setDangerMsg(null);
    try {
      const res = await fetch("/api/github/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purgeVault }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        gitriumApi.clearCache();
        setGithubConnected(false);
        setGithubUsername("");
        setLastSyncedAt(null);
        setDangerMsg({ type: "success", text: data.message });
      } else {
        setDangerMsg({ type: "error", text: data.error || "Failed to disconnect GitHub account." });
      }
    } catch {
      setDangerMsg({ type: "error", text: "Network error while disconnecting GitHub account." });
    } finally {
      setIsDisconnecting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-4xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#24352C]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[5px] bg-[#18352B] border border-[#27382F] text-[#159A72] text-xs font-mono font-semibold mb-2">
              <Settings className="w-3.5 h-3.5" />
              <span>VAULT CONFIGURATION</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold font-mono text-[#F7F6F1] tracking-tight uppercase">
              Settings &amp; Privacy Controls
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#A8B3AC] font-mono">
              Manage developer profile visibility, connected GitHub repositories, and data preferences.
            </p>
          </div>
        </div>

        {/* Profile Details Form */}
        <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 shadow-subtle space-y-5">
          <h2 className="text-sm font-bold font-mono text-[#F7F6F1] flex items-center gap-2">
            <User className="w-4 h-4 text-[#159A72]" />
            <span>Developer Profile Details</span>
          </h2>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#7A857E] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#151A17] border border-[#2E3E34] rounded-[6px] px-3 py-2 text-xs font-mono text-[#F7F6F1] focus:outline-none focus:border-[#159A72]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#7A857E] mb-1">
                  Company / Organization
                </label>
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full bg-[#151A17] border border-[#2E3E34] rounded-[6px] px-3 py-2 text-xs font-mono text-[#F7F6F1] focus:outline-none focus:border-[#159A72]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#7A857E] mb-1">
                Engineering Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full bg-[#151A17] border border-[#2E3E34] rounded-[6px] p-3 text-xs font-sans text-[#F7F6F1] focus:outline-none focus:border-[#159A72]"
              />
            </div>

            <div className="pt-1 flex flex-wrap items-center gap-3 font-mono">
              <Button
                type="submit"
                variant="emerald"
                size="sm"
                isLoading={isSaving}
                className="bg-[#087453] hover:bg-[#159A72] text-white"
              >
                Save Profile Changes
              </Button>
              {saved && (
                <span className="text-xs text-[#159A72] flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4 text-[#159A72]" /> Changes saved to vault
                </span>
              )}
              {saveError && (
                <span className="text-xs text-[#D97745] flex items-center gap-1">
                  <AlertCircle className="w-4 h-4 text-[#D97745]" /> {saveError}
                </span>
              )}
            </div>
          </form>
        </div>

        {/* GitHub Connection */}
        <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 shadow-subtle space-y-4 font-mono">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F7F6F1] flex items-center gap-2">
              <Github className="w-4 h-4 text-[#159A72]" />
              <span>Connected GitHub Account</span>
            </h2>
            {githubConnected ? (
              <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[#18352B] text-[#159A72] border border-[#27382F] font-semibold">
                Connected
              </span>
            ) : (
              <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[#2E201B] text-[#D97745] border border-[#48281E] font-semibold">
                Disconnected
              </span>
            )}
          </div>

          <div className="p-4 rounded-[6px] bg-[#151A17] border border-[#24352C] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-[#F7F6F1]">
                {githubConnected && githubUsername ? `@${githubUsername}` : "No GitHub account connected"}
              </div>
              <p className={`text-xs mt-0.5 ${syncMsg?.type === "error" ? "text-[#D97745]" : "text-[#7A857E]"}`}>
                {syncMsg
                  ? syncMsg.text
                  : lastSyncedAt
                  ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                  : githubConnected
                  ? "Connected and ready for repository synchronization."
                  : "Connect your GitHub account to ingest repositories and commits."}
              </p>
            </div>

            {githubConnected ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSync}
                isLoading={isSyncing}
                className="gap-2 text-xs border-[#2E3E34] bg-[#18201C] hover:bg-[#24352C] text-[#F7F6F1]"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#159A72] ${isSyncing ? "animate-spin" : ""}`} />
                <span>Force Re-Sync</span>
              </Button>
            ) : (
              <Link href="/github-connect">
                <Button
                  variant="emerald"
                  size="sm"
                  className="gap-2 text-xs bg-[#087453] hover:bg-[#159A72] text-white"
                >
                  <Github className="w-3.5 h-3.5" />
                  <span>Connect GitHub</span>
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Visibility */}
        <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 shadow-subtle space-y-4">
          <h2 className="text-sm font-bold font-mono text-[#F7F6F1] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#159A72]" />
            <span>Profile Visibility &amp; Public Link</span>
          </h2>

          <div className="flex items-center justify-between p-4 rounded-[6px] bg-[#151A17] border border-[#24352C]">
            <div>
              <span className="text-xs font-mono font-bold text-[#F7F6F1] block">Public Verified Vault Profile</span>
              <span className="text-[11px] text-[#A8B3AC]">
                Allow hiring managers to view your verified skill evidence report at /profile/{githubUsername}.
              </span>
            </div>

            <button
              onClick={() => setIsPublic(!isPublic)}
              className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none ${
                isPublic ? "bg-[#159A72]" : "bg-[#2E3E34]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                  isPublic ? "right-1" : "left-1"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Application & Device Install */}
        {(experience.available || experience.isStandalone) && (
          <div className="rounded-[11px] border border-[#27382F] bg-[#18201C] p-6 shadow-subtle space-y-4 font-mono">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#F7F6F1] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#159A72]" />
                <span>Gitrium App Experience</span>
              </h2>
              {experience.isStandalone && (
                <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[#18352B] text-[#159A72] border border-[#27382F] font-semibold">
                  Installed App
                </span>
              )}
            </div>

            <div className="p-4 rounded-[6px] bg-[#151A17] border border-[#24352C] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#F7F6F1]">
                  {experience.isStandalone
                    ? "Running Gitrium in standalone app mode"
                    : "Install Gitrium on this device"}
                </div>
                <p className="text-xs text-[#7A857E] font-sans mt-0.5">
                  {experience.isStandalone
                    ? "Gitrium is installed on your device with full standalone app navigation."
                    : "Launch Gitrium directly from your Home Screen or desktop app launcher."}
                </p>
              </div>
              {!experience.isStandalone && <InstallAppButton variant="settings" />}
            </div>
          </div>
        )}

        {/* Danger Zone */}
        <div className="rounded-[11px] border border-[#D97745]/30 bg-[#18201C] p-6 shadow-subtle space-y-3 font-mono">
          <h2 className="text-sm font-bold text-[#D97745] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#D97745]" />
            <span>Danger Zone</span>
          </h2>
          <p className="text-xs text-[#A8B3AC] font-sans">
            Disconnecting GitHub revokes stored token credentials so you can reconnect anytime. Deleting your vault removes all synced repositories, skills, and audit reports.
          </p>

          {dangerMsg && (
            <div
              className={`p-3 rounded-[6px] text-xs font-sans ${
                dangerMsg.type === "success"
                  ? "bg-[#18352B] border border-[#159A72]/40 text-[#34D399]"
                  : "bg-[#2E201B] border border-[#D97745]/40 text-[#D97745]"
              }`}
            >
              {dangerMsg.text}
            </div>
          )}

          <div className="pt-1 flex flex-wrap gap-2.5">
            <Button
              variant="danger"
              size="sm"
              disabled={!githubConnected || isDisconnecting}
              onClick={() => handleDisconnect(false)}
              className="gap-2 bg-[#FAF0ED] text-[#D97745] border-[#F3E3D8] disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Disconnect GitHub Account</span>
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={isDisconnecting}
              onClick={() => handleDisconnect(true)}
              className="gap-2 bg-[#FAF0ED] text-[#D97745] border-[#F3E3D8] disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Entire Evidence Vault</span>
            </Button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
