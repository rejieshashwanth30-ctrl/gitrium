/**
 * ADYK GITRIUM — COMPREHENSIVE PWA PLATFORM, MANIFEST, ICON & SECURITY VERIFICATION
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";

const compiledOutDir = process.env.GITRIUM_COMPILED_TEST_DIR || process.cwd();
const originalResolve = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (request: string, parent: any, ...rest: any[]) {
  if (request.startsWith("@/")) {
    const mapped = path.join(compiledOutDir, request.slice(2));
    return originalResolve.call(this, mapped, parent, ...rest);
  }
  return originalResolve.call(this, request, parent, ...rest);
};

const {
  detectPlatform,
  detectStandaloneMode,
  getInstallExperience,
} = require(path.join(compiledOutDir, "lib/pwa/platform"));

function runPwaTests() {
  console.log("\n=== ADYK GITRIUM — PWA PLATFORM, MANIFEST & SECURITY VERIFICATION ===");

  // 1. Android Chrome detection + native install prompt
  const androidChromeUA =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
  const androidInfo = detectPlatform({ userAgent: androidChromeUA, platform: "Linux armv8l", maxTouchPoints: 5 });
  assert.equal(androidInfo.isAndroid, true);
  assert.equal(androidInfo.isIOS, false);
  assert.equal(androidInfo.device, "android");
  const androidInstallable = getInstallExperience({
    userAgent: androidChromeUA,
    platform: "Linux armv8l",
    maxTouchPoints: 5,
    hasBeforeInstallPrompt: true,
  });
  assert.equal(androidInstallable.available, true);
  assert.equal(androidInstallable.mode, "native-prompt");
  assert.equal(androidInstallable.label, "Install App");

  const androidNoPrompt = getInstallExperience({
    userAgent: androidChromeUA,
    platform: "Linux armv8l",
    maxTouchPoints: 5,
    hasBeforeInstallPrompt: false,
  });
  assert.equal(androidNoPrompt.available, false);
  assert.equal(androidNoPrompt.mode, "unsupported");
  console.log("✔ Android detection & native beforeinstallprompt behavior verified");

  // 2. iPhone Safari detection + iOS Safari Add to Home Screen guide
  const iphoneSafariUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const iphoneInfo = detectPlatform({ userAgent: iphoneSafariUA, platform: "iPhone", maxTouchPoints: 5 });
  assert.equal(iphoneInfo.isIOS, true);
  assert.equal(iphoneInfo.isIPhone, true);
  assert.equal(iphoneInfo.isIPad, false);
  assert.equal(iphoneInfo.browser, "ios-safari");
  const iphoneGuide = getInstallExperience({ userAgent: iphoneSafariUA, platform: "iPhone", maxTouchPoints: 5 });
  assert.equal(iphoneGuide.available, true);
  assert.equal(iphoneGuide.mode, "ios-safari-guide");
  assert.equal(iphoneGuide.label, "Install Gitrium");
  console.log("✔ iPhone Safari detection & iOS install guide behavior verified");

  // 3. Legacy iPad UA detection
  const ipadClassicUA =
    "Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1";
  const ipadClassicInfo = detectPlatform({ userAgent: ipadClassicUA, platform: "iPad", maxTouchPoints: 5 });
  assert.equal(ipadClassicInfo.isIOS, true);
  assert.equal(ipadClassicInfo.isIPad, true);
  assert.equal(ipadClassicInfo.device, "ipad");
  assert.equal(ipadClassicInfo.browser, "ios-safari");

  // 4. Modern iPadOS detection (MacIntel + maxTouchPoints > 1) vs Normal macOS Desktop (maxTouchPoints === 0)
  const macDesktopUA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
  const ipadosInfo = detectPlatform({ userAgent: macDesktopUA, platform: "MacIntel", maxTouchPoints: 5 });
  assert.equal(ipadosInfo.isIOS, true);
  assert.equal(ipadosInfo.isIPad, true);
  assert.equal(ipadosInfo.isIPadOS, true);
  assert.equal(ipadosInfo.device, "ipad");
  assert.equal(ipadosInfo.browser, "ios-safari");
  const ipadosExp = getInstallExperience({ userAgent: macDesktopUA, platform: "MacIntel", maxTouchPoints: 5 });
  assert.equal(ipadosExp.mode, "ios-safari-guide");

  const realMacDesktop = detectPlatform({ userAgent: macDesktopUA, platform: "MacIntel", maxTouchPoints: 0 });
  assert.equal(realMacDesktop.isIOS, false);
  assert.equal(realMacDesktop.isIPad, false);
  assert.equal(realMacDesktop.isIPadOS, false);
  assert.equal(realMacDesktop.isDesktop, true);
  assert.equal(realMacDesktop.browser, "safari");
  const macSafariUnsupported = getInstallExperience({
    userAgent: macDesktopUA,
    platform: "MacIntel",
    maxTouchPoints: 0,
    hasBeforeInstallPrompt: false,
  });
  assert.equal(macSafariUnsupported.available, false);
  assert.equal(macSafariUnsupported.mode, "unsupported");
  console.log("✔ iPad & iPadOS (MacIntel + maxTouchPoints>1) vs Mac desktop distinction verified");

  // 5. Desktop Windows Chrome/Edge installable vs unsupported Firefox
  const winEdgeUA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0";
  const winEdgeInfo = detectPlatform({ userAgent: winEdgeUA, platform: "Win32", maxTouchPoints: 0 });
  assert.equal(winEdgeInfo.isDesktop, true);
  assert.equal(winEdgeInfo.browser, "edge");
  const winEdgeExp = getInstallExperience({
    userAgent: winEdgeUA,
    platform: "Win32",
    maxTouchPoints: 0,
    hasBeforeInstallPrompt: true,
  });
  assert.equal(winEdgeExp.available, true);
  assert.equal(winEdgeExp.mode, "native-prompt");
  assert.equal(winEdgeExp.label, "Install Gitrium");

  const winFirefoxUA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0";
  const winFirefoxExp = getInstallExperience({
    userAgent: winFirefoxUA,
    platform: "Win32",
    maxTouchPoints: 0,
    hasBeforeInstallPrompt: false,
  });
  assert.equal(winFirefoxExp.available, false);
  assert.equal(winFirefoxExp.mode, "unsupported");
  console.log("✔ Desktop Chrome/Edge prompt & unsupported desktop hiding verified");

  // 6. iOS non-Safari browsers (Chrome, Edge, Firefox) + In-App browsers
  const iosChromeUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.108 Mobile/15E148 Safari/604.1";
  const iosEdgeUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/126.2592.78 Mobile/15E148 Safari/605.1.15";
  const iosFirefoxUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15";
  const instagramIosUA =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 336.0.0.23.90";

  assert.equal(detectPlatform({ userAgent: iosChromeUA }).browser, "ios-chrome");
  assert.equal(detectPlatform({ userAgent: iosEdgeUA }).browser, "ios-edge");
  assert.equal(detectPlatform({ userAgent: iosFirefoxUA }).browser, "ios-firefox");
  assert.equal(detectPlatform({ userAgent: instagramIosUA }).browser, "in-app");

  for (const ua of [iosChromeUA, iosEdgeUA, iosFirefoxUA, instagramIosUA]) {
    const exp = getInstallExperience({ userAgent: ua, maxTouchPoints: 5 });
    assert.equal(exp.available, true);
    assert.equal(exp.mode, "ios-non-safari-guide");
  }
  console.log("✔ iOS Chrome, Edge, Firefox & In-App browser detection + Safari guidance verified");

  // 7. Standalone detection hides install CTA on all platforms
  assert.equal(detectStandaloneMode({ isStandaloneMatchMedia: true }), true);
  assert.equal(detectStandaloneMode({ navigatorStandalone: true }), true);
  assert.equal(detectStandaloneMode({ isStandaloneMatchMedia: false, navigatorStandalone: false }), false);

  const installedIos = getInstallExperience({
    userAgent: iphoneSafariUA,
    navigatorStandalone: true,
  });
  assert.equal(installedIos.available, false);
  assert.equal(installedIos.mode, "installed");
  assert.equal(installedIos.label, null);

  const installedAndroid = getInstallExperience({
    userAgent: androidChromeUA,
    isStandaloneMatchMedia: true,
    hasBeforeInstallPrompt: true,
  });
  assert.equal(installedAndroid.available, false);
  assert.equal(installedAndroid.mode, "installed");
  console.log("✔ Standalone detection (display-mode + navigator.standalone) hides install CTA");

  // 8. Validate PWA icons PNG headers and exact dimensions
  const iconSpecs: Array<[string, number, number]> = [
    ["public/icons/icon-192x192.png", 192, 192],
    ["public/icons/icon-512x512.png", 512, 512],
    ["public/icons/icon-maskable-512x512.png", 512, 512],
    ["public/icons/apple-touch-icon.png", 180, 180],
  ];
  for (const [relPath, expectedW, expectedH] of iconSpecs) {
    const buf = fs.readFileSync(path.join(process.cwd(), relPath));
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${relPath} valid PNG`);
    assert.equal(buf.readUInt32BE(16), expectedW, `${relPath} width=${expectedW}`);
    assert.equal(buf.readUInt32BE(20), expectedH, `${relPath} height=${expectedH}`);
  }
  console.log("✔ All 4 PWA PNG icons verified (192x192, 512x512, maskable 512x512, apple-touch 180x180)");

  // 9. Verify Service Worker never-cache boundary and manifest output
  const swSource = fs.readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
  for (const requiredExclusion of ["/api/", "/auth/", "/dashboard", "/repositories", "/settings", "CLEAR_USER_CACHES"]) {
    assert.ok(swSource.includes(requiredExclusion), `sw.js must enforce ${requiredExclusion}`);
  }
  const manifestModule = require(path.join(compiledOutDir, "app/manifest"));
  const m = manifestModule.default();
  assert.equal(m.name, "Gitrium");
  assert.equal(m.short_name, "Gitrium");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, "/");
  assert.equal(m.scope, "/");
  assert.equal(m.icons.length, 3);
  console.log("✔ Service Worker privacy exclusions & Next.js manifest configuration verified");

  console.log("\n=== ALL PWA VERIFICATION CHECKS PASSED ===\n");
}

runPwaTests();
