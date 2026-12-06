/**
 * ADYK Gitrium — Client-Side Platform, Browser & PWA Standalone Detection
 * Deterministic, pure detection helpers suitable for both runtime and unit tests.
 */

export type DevicePlatform = "android" | "iphone" | "ipad" | "desktop";

export type PwaBrowserType =
  | "ios-safari"
  | "ios-chrome"
  | "ios-edge"
  | "ios-firefox"
  | "in-app"
  | "chrome"
  | "edge"
  | "safari"
  | "firefox"
  | "other";

export type InstallExperienceMode =
  | "installed"
  | "native-prompt"
  | "ios-safari-guide"
  | "ios-non-safari-guide"
  | "unsupported";

export interface PlatformSignals {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  isStandaloneMatchMedia?: boolean;
  navigatorStandalone?: boolean;
  hasBeforeInstallPrompt?: boolean;
}

export interface PlatformInfo {
  device: DevicePlatform;
  isAndroid: boolean;
  isIOS: boolean;
  isIPhone: boolean;
  isIPad: boolean;
  isIPadOS: boolean;
  isDesktop: boolean;
  browser: PwaBrowserType;
  isStandalone: boolean;
}

export interface InstallExperience {
  available: boolean;
  mode: InstallExperienceMode;
  label: string | null;
  device: DevicePlatform;
  browser: PwaBrowserType;
  isStandalone: boolean;
}

const IN_APP_UA_PATTERN =
  /FBAN|FBAV|Instagram|LinkedInApp|Line\/|MicroMessenger|Snapchat|WhatsApp|Pinterest|Discord|Slack|GSA\/|Twitter|TikTok|BytedanceWebview/i;

export function detectStandaloneMode(signals: Pick<PlatformSignals, "isStandaloneMatchMedia" | "navigatorStandalone">): boolean {
  return Boolean(signals.isStandaloneMatchMedia || signals.navigatorStandalone);
}

export function detectPlatform(signals: PlatformSignals): PlatformInfo {
  const ua = signals.userAgent || "";
  const navPlatform = signals.platform || "";
  const touchPoints = signals.maxTouchPoints ?? 0;

  const isStandalone = detectStandaloneMode(signals);

  const isAndroid = /Android/i.test(ua);
  const isIPhone = !isAndroid && /iPhone|iPod/i.test(ua);
  const isIPadUA = !isAndroid && /iPad/i.test(ua);
  // iPadOS 13+ Safari identifies itself as Macintosh / MacIntel with multi-touch (> 1 touch point)
  const isIPadOS =
    !isAndroid &&
    !isIPhone &&
    !isIPadUA &&
    (navPlatform === "MacIntel" || /Macintosh/i.test(ua)) &&
    touchPoints > 1;

  const isIPad = isIPadUA || isIPadOS;
  const isIOS = isIPhone || isIPad;
  const device: DevicePlatform = isAndroid
    ? "android"
    : isIPhone
    ? "iphone"
    : isIPad
    ? "ipad"
    : "desktop";
  const isDesktop = device === "desktop";

  let browser: PwaBrowserType = "other";

  if (IN_APP_UA_PATTERN.test(ua)) {
    browser = "in-app";
  } else if (isIOS) {
    if (/CriOS/i.test(ua)) {
      browser = "ios-chrome";
    } else if (/EdgiOS/i.test(ua)) {
      browser = "ios-edge";
    } else if (/FxiOS/i.test(ua)) {
      browser = "ios-firefox";
    } else if (/OPiOS/i.test(ua)) {
      browser = "in-app";
    } else if (/Safari/i.test(ua) && /AppleWebKit/i.test(ua)) {
      browser = "ios-safari";
    } else {
      // iOS WebKit WebView without Safari token
      browser = "in-app";
    }
  } else if (/EdgA?|Edg\//i.test(ua)) {
    browser = "edge";
  } else if (/Chrome|Chromium/i.test(ua) && !/OPR|SamsungBrowser/i.test(ua)) {
    browser = "chrome";
  } else if (/Firefox|FxiOS/i.test(ua)) {
    browser = "firefox";
  } else if (/Safari/i.test(ua) && /AppleWebKit/i.test(ua)) {
    browser = "safari";
  }

  return {
    device,
    isAndroid,
    isIOS,
    isIPhone,
    isIPad,
    isIPadOS,
    isDesktop,
    browser,
    isStandalone,
  };
}

export function getInstallExperience(signals: PlatformSignals): InstallExperience {
  const info = detectPlatform(signals);

  if (info.isStandalone) {
    return {
      available: false,
      mode: "installed",
      label: null,
      device: info.device,
      browser: info.browser,
      isStandalone: true,
    };
  }

  if (info.isAndroid) {
    if (signals.hasBeforeInstallPrompt) {
      return {
        available: true,
        mode: "native-prompt",
        label: "Install App",
        device: info.device,
        browser: info.browser,
        isStandalone: false,
      };
    }
    return {
      available: false,
      mode: "unsupported",
      label: null,
      device: info.device,
      browser: info.browser,
      isStandalone: false,
    };
  }

  if (info.isIOS) {
    if (info.browser === "ios-safari") {
      return {
        available: true,
        mode: "ios-safari-guide",
        label: "Install Gitrium",
        device: info.device,
        browser: info.browser,
        isStandalone: false,
      };
    }
    return {
      available: true,
      mode: "ios-non-safari-guide",
      label: "Install Gitrium",
      device: info.device,
      browser: info.browser,
      isStandalone: false,
    };
  }

  // Desktop (Windows / macOS / Linux)
  if (signals.hasBeforeInstallPrompt) {
    return {
      available: true,
      mode: "native-prompt",
      label: "Install Gitrium",
      device: info.device,
      browser: info.browser,
      isStandalone: false,
    };
  }

  return {
    available: false,
    mode: "unsupported",
    label: null,
    device: info.device,
    browser: info.browser,
    isStandalone: false,
  };
}

export function readBrowserPlatformSignals(hasBeforeInstallPrompt: boolean): PlatformSignals {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {
      userAgent: "",
      platform: "",
      maxTouchPoints: 0,
      isStandaloneMatchMedia: false,
      navigatorStandalone: false,
      hasBeforeInstallPrompt: false,
    };
  }

  const navAny = navigator as Navigator & {
    standalone?: boolean;
    userAgentData?: { platform?: string };
  };

  return {
    userAgent: navigator.userAgent || "",
    platform: navAny.userAgentData?.platform || navigator.platform || "",
    maxTouchPoints: navigator.maxTouchPoints || 0,
    isStandaloneMatchMedia: window.matchMedia?.("(display-mode: standalone)")?.matches || false,
    navigatorStandalone: Boolean(navAny.standalone),
    hasBeforeInstallPrompt,
  };
}
