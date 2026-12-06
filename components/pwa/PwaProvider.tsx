"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { createClient } from "@/utils/supabase/client";
import { gitriumApi } from "@/lib/services/gitriumApiService";
import {
  InstallExperience,
  getInstallExperience,
  readBrowserPlatformSignals,
} from "@/lib/pwa/platform";
import { IosInstallSheet } from "@/components/pwa/IosInstallSheet";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

interface PwaContextValue {
  experience: InstallExperience;
  isInstalling: boolean;
  triggerInstall: () => Promise<void>;
  clearPwaCaches: () => void;
}

const DEFAULT_EXPERIENCE: InstallExperience = {
  available: false,
  mode: "unsupported",
  label: null,
  device: "desktop",
  browser: "other",
  isStandalone: false,
};

const PwaContext = createContext<PwaContextValue>({
  experience: DEFAULT_EXPERIENCE,
  isInstalling: false,
  triggerInstall: async () => {},
  clearPwaCaches: () => {},
});

export function usePwa() {
  return useContext(PwaContext);
}

export function clearServiceWorkerUserCaches() {
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    if (navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_USER_CACHES" });
    }
    navigator.serviceWorker.ready
      .then((reg) => reg.active?.postMessage({ type: "CLEAR_USER_CACHES" }))
      .catch(() => {});
  }
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [experience, setExperience] = useState<InstallExperience>(DEFAULT_EXPERIENCE);
  const [isInstalling, setIsInstalling] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const lastAuthUserIdRef = useRef<string | null>(null);

  const recomputeExperience = useCallback((hasPrompt: boolean) => {
    const signals = readBrowserPlatformSignals(hasPrompt);
    setExperience(getInstallExperience(signals));
  }, []);

  // 1. Service worker registration & platform/install listeners (run once on mount)
  useEffect(() => {
    if (typeof window === "undefined") return;

    recomputeExperience(Boolean(deferredPromptRef.current));

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("[PWA] Service worker registration skipped:", err?.message || err);
        });
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      deferredPromptRef.current = promptEvent;
      setDeferredPrompt(promptEvent);
      recomputeExperience(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setDeferredPrompt(null);
      setIosGuideOpen(false);
      recomputeExperience(false);
    };

    const mediaQuery = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayModeChange = () => {
      recomputeExperience(Boolean(deferredPromptRef.current));
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery?.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery?.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, [recomputeExperience]);

  // 2. Auth state isolation: clear client and service-worker user caches on sign-out or user change
  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUid = session?.user?.id || null;
      if (event === "SIGNED_OUT" || (lastAuthUserIdRef.current && nextUid && lastAuthUserIdRef.current !== nextUid)) {
        gitriumApi.clearCache();
        clearServiceWorkerUserCaches();
      }
      lastAuthUserIdRef.current = nextUid;
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!experience.available || isInstalling) return;

    if (experience.mode === "native-prompt" && deferredPrompt) {
      setIsInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          deferredPromptRef.current = null;
          setDeferredPrompt(null);
          recomputeExperience(false);
        }
      } catch (err) {
        console.warn("[PWA] Native install prompt error:", err);
      } finally {
        setIsInstalling(false);
      }
      return;
    }

    if (experience.mode === "ios-safari-guide" || experience.mode === "ios-non-safari-guide") {
      setIosGuideOpen(true);
    }
  }, [experience, isInstalling, deferredPrompt, recomputeExperience]);

  const clearPwaCaches = useCallback(() => {
    gitriumApi.clearCache();
    clearServiceWorkerUserCaches();
  }, []);

  return (
    <PwaContext.Provider
      value={{
        experience,
        isInstalling,
        triggerInstall,
        clearPwaCaches,
      }}
    >
      {children}
      <IosInstallSheet
        isOpen={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
        experience={experience}
      />
    </PwaContext.Provider>
  );
}
