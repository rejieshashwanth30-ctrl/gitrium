"use client";

import React from "react";
import { Download } from "lucide-react";
import { usePwa } from "@/components/pwa/PwaProvider";
import { cn } from "@/lib/utils";

interface InstallAppButtonProps {
  variant?: "navbar-desktop" | "navbar-mobile" | "dashboard-desktop" | "dashboard-mobile" | "settings";
  className?: string;
  onAction?: () => void;
}

export function InstallAppButton({
  variant = "navbar-desktop",
  className,
  onAction,
}: InstallAppButtonProps) {
  const { experience, isInstalling, triggerInstall } = usePwa();

  if (!experience.available || !experience.label) {
    return null;
  }

  const handleClick = async () => {
    onAction?.();
    await triggerInstall();
  };

  if (variant === "navbar-desktop") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isInstalling}
        className={cn(
          "inline-flex items-center justify-center h-9 px-3 text-xs font-medium rounded-[7px] border border-[#2E3E34] bg-[#18201C] text-[#F7F6F1] hover:bg-[#24352C] hover:border-[#159A72]/50 active:scale-[0.97] transition-all duration-150 gap-1.5 whitespace-nowrap cursor-pointer",
          className
        )}
        aria-label={experience.label}
      >
        <Download className="w-3.5 h-3.5 text-[#159A72]" />
        <span>{experience.label}</span>
      </button>
    );
  }

  if (variant === "navbar-mobile") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isInstalling}
        className={cn(
          "w-full min-h-[44px] px-4 rounded-[7px] border border-[#2E3E34] bg-[#18201C] hover:bg-[#24352C] text-[#F7F6F1] text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150",
          className
        )}
        aria-label={experience.label}
      >
        <Download className="w-4 h-4 text-[#159A72]" />
        <span>{experience.label}</span>
      </button>
    );
  }

  if (variant === "dashboard-desktop") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isInstalling}
        className={cn(
          "inline-flex items-center gap-1.5 text-xs font-sans font-medium px-3 py-1.5 rounded-[7px] border border-[#2E3E34] bg-[#18201C] text-[#F7F6F1] hover:bg-[#24352C] hover:border-[#159A72]/50 active:scale-[0.97] transition-all duration-150 cursor-pointer whitespace-nowrap",
          className
        )}
        aria-label={experience.label}
      >
        <Download className="w-3.5 h-3.5 text-[#159A72]" />
        <span>{experience.label}</span>
      </button>
    );
  }

  if (variant === "dashboard-mobile") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isInstalling}
        className={cn(
          "w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] font-sans font-medium text-[#F7F6F1] bg-[#18201C] border border-[#27382F] hover:border-[#159A72]/40 transition-colors duration-150",
          className
        )}
        aria-label={experience.label}
      >
        <Download className="w-4 h-4 text-[#159A72] shrink-0" />
        <span>{experience.label}</span>
      </button>
    );
  }

  // settings variant
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isInstalling}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2 min-h-[38px] rounded-[7px] bg-[#087453] hover:bg-[#159A72] text-white text-xs font-mono font-semibold transition-colors duration-150 cursor-pointer",
        className
      )}
      aria-label={experience.label}
    >
      <Download className="w-3.5 h-3.5" />
      <span>{isInstalling ? "Installing..." : experience.label}</span>
    </button>
  );
}
