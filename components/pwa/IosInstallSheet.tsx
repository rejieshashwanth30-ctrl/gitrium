"use client";

import React, { useEffect, useState } from "react";
import { X, Share, PlusSquare, Check, Copy } from "lucide-react";
import { GitriumMarkSvg } from "@/components/logo/GitriumLogo";
import { InstallExperience } from "@/lib/pwa/platform";

interface IosInstallSheetProps {
  isOpen: boolean;
  onClose: () => void;
  experience: InstallExperience;
}

export function IosInstallSheet({ isOpen, onClose, experience }: IosInstallSheetProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopiedUrl(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSafari = experience.mode === "ios-safari-guide";
  const deviceLabel = experience.device === "ipad" ? "iPad" : "iPhone";

  const handleCopyUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Fallback ignored when clipboard unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#151A17]/70 transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom Sheet / Modal Surface */}
      <div
        className="relative z-10 w-full sm:max-w-md rounded-t-[16px] sm:rounded-[12px] border border-[#DDE1DC] bg-[#FFFFFF] text-[#17201B] shadow-2xl transition-all duration-200 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
      >
        {/* Drag handle indicator on mobile */}
        <div className="w-10 h-1 rounded-full bg-[#DDE1DC] mx-auto mb-4 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EFEEE8]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[9px] bg-[#F7F6F1] border border-[#DDE1DC] flex items-center justify-center shrink-0">
              <GitriumMarkSvg className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2
                id="ios-install-title"
                className="text-base sm:text-lg font-bold text-[#17201B] tracking-tight leading-snug"
              >
                {isSafari ? `Install Gitrium on your ${deviceLabel}` : "Open Gitrium in Safari"}
              </h2>
              <p className="text-xs text-[#56635C] mt-0.5">
                ADYK Gitrium — Standalone App
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] -mt-1 -mr-1 rounded-[7px] flex items-center justify-center text-[#7A857E] hover:bg-[#EFEEE8] hover:text-[#17201B] transition-colors duration-150 shrink-0"
            aria-label="Close installation guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isSafari ? (
          <ol className="mt-4 space-y-3 text-sm text-[#17201B]">
            <li className="flex items-start gap-3 p-3 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC]">
              <span className="w-6 h-6 rounded-full bg-[#151A17] text-[#F7F6F1] text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-medium leading-snug">
                  Tap the Share button in Safari.
                </p>
                <span className="inline-flex items-center gap-1 mt-1 text-[11px] text-[#56635C]">
                  <Share className="w-3.5 h-3.5 text-[#087453]" />
                  <span>Located in Safari&apos;s toolbar</span>
                </span>
              </div>
            </li>

            <li className="flex items-start gap-3 p-3 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC]">
              <span className="w-6 h-6 rounded-full bg-[#151A17] text-[#F7F6F1] text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-medium leading-snug">
                  Select &quot;Add to Home Screen&quot;.
                </p>
                <span className="inline-flex items-center gap-1 mt-1 text-[11px] text-[#56635C]">
                  <PlusSquare className="w-3.5 h-3.5 text-[#087453]" />
                  <span>Scroll the share options if needed</span>
                </span>
              </div>
            </li>

            <li className="flex items-start gap-3 p-3 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC]">
              <span className="w-6 h-6 rounded-full bg-[#151A17] text-[#F7F6F1] text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-medium leading-snug">
                  Tap &quot;Add&quot;.
                </p>
              </div>
            </li>
          </ol>
        ) : (
          <div className="mt-4 space-y-3.5">
            <div className="p-3.5 rounded-[8px] bg-[#F7F6F1] border border-[#DDE1DC] space-y-2">
              <p className="text-xs sm:text-sm font-medium text-[#17201B] leading-relaxed">
                For the best installation experience, open Gitrium in Safari.
              </p>
              <p className="text-xs text-[#56635C] leading-relaxed">
                On {deviceLabel}, Home Screen installation is supported directly in Safari via Share → &quot;Add to Home Screen&quot;.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyUrl}
              className="w-full min-h-[44px] px-4 rounded-[8px] border border-[#DDE1DC] bg-[#F7F6F1] hover:bg-[#EFEEE8] text-[#17201B] text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-4 h-4 text-[#087453]" />
                  <span>Gitrium URL Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#56635C]" />
                  <span>Copy Gitrium URL for Safari</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Dismiss CTA */}
        <div className="mt-5">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 rounded-[8px] bg-[#087453] hover:bg-[#159A72] text-white text-sm font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#159A72]/40"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
