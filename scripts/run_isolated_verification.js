/**
 * Compiles and executes scripts/run_backend_e2e_verification.ts against the real
 * TypeScript backend modules in an isolated OS temp directory (no workspace artifacts left).
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const rootDir = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "gitrium-backend-verify-"));
const tempTsConfig = path.join(rootDir, ".tsconfig.isolated-verify.json");

const files = [
  "lib/security/encryption.ts",
  "lib/auth/profileService.ts",
  "lib/auth/redirect.ts",
  "lib/analysis/integrityAnalysis.ts",
  "lib/analysis/skillAnalysis.ts",
  "lib/analysis/technologyAnalysis.ts",
  "lib/github/verifyToken.ts",
  "lib/github/client.ts",
  "lib/github/repositories.ts",
  "lib/github/commits.ts",
  "lib/github/pullRequests.ts",
  "lib/github/languages.ts",
  "lib/ingestion/githubIngestion.ts",
  "lib/db/prisma.ts",
  "lib/pwa/platform.ts",
  "lib/constants/index.ts",
  "lib/config/features.ts",
  "lib/analysis/evidenceGraph.ts",
  "lib/code-defense/types.ts",
  "lib/code-defense/security.ts",
  "lib/code-defense/llmClient.ts",
  "lib/code-defense/evidenceRetriever.ts",
  "lib/code-defense/questionGenerator.ts",
  "lib/code-defense/evaluator.ts",
  "lib/code-defense/sessionService.ts",
  "app/manifest.ts",
  "scripts/run_backend_e2e_verification.ts",
  "scripts/run_pwa_verification.ts",
  "scripts/run_code_defense_verification.ts",
];

try {
  fs.writeFileSync(
    tempTsConfig,
    JSON.stringify(
      {
        extends: "./tsconfig.json",
        compilerOptions: {
          module: "commonjs",
          moduleResolution: "node",
          target: "es2020",
          noEmit: false,
          outDir,
          rootDir,
        },
        include: files,
      },
      null,
      2
    )
  );

  const tscBin = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");
  execFileSync(process.execPath, [tscBin, "-p", tempTsConfig], {
    cwd: rootDir,
    stdio: "inherit",
  });

  const compiledScript = path.join(outDir, "scripts", "run_backend_e2e_verification.js");
  execFileSync(process.execPath, [compiledScript], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_PATH: path.join(rootDir, "node_modules"),
      GITRIUM_COMPILED_TEST_DIR: outDir,
    },
  });

  const compiledPwaScript = path.join(outDir, "scripts", "run_pwa_verification.js");
  execFileSync(process.execPath, [compiledPwaScript], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_PATH: path.join(rootDir, "node_modules"),
      GITRIUM_COMPILED_TEST_DIR: outDir,
    },
  });

  const compiledDefenseScript = path.join(outDir, "scripts", "run_code_defense_verification.js");
  execFileSync(process.execPath, [compiledDefenseScript], {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_PATH: path.join(rootDir, "node_modules"),
      GITRIUM_COMPILED_TEST_DIR: outDir,
    },
  });
} finally {
  fs.rmSync(tempTsConfig, { force: true });
  fs.rmSync(outDir, { recursive: true, force: true });
}
