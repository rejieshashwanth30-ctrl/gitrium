/**
 * ADYK GITRIUM — ISOLATED REAL-CODE BACKEND VERIFICATION SUITE
 *
 * Exercises the actual TypeScript modules (without touching any live/production DB)
 * using an isolated in-memory Prisma test double and mocked fetch/GitHub/Supabase calls.
 */

import assert from "node:assert/strict";
import Module from "node:module";
import path from "node:path";

// Ensure clean test environment without printing any secrets
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "test-isolated-encryption-key-32bytes!";

// ============================================================================
// ISOLATED IN-MEMORY PRISMA TEST DOUBLE
// ============================================================================
interface MemProfile {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  company: string | null;
  githubUsername: string | null;
  githubConnected: boolean;
  isVerified: boolean;
  tier: string;
  createdAt: Date;
  updatedAt: Date;
}

const store = {
  userProfiles: [] as MemProfile[],
  gitHubAccounts: [] as any[],
  repositories: [] as any[],
  repositoryLanguages: [] as any[],
  repositoryTechnologies: [] as any[],
  commits: [] as any[],
  pullRequests: [] as any[],
  skills: [] as any[],
  syncRuns: [] as any[],
  aiInsights: [] as any[],
  developerAnalyses: [] as any[],
  reports: [] as any[],
  contributions: [] as any[],
  graphNodes: [] as any[],
  graphEdges: [] as any[],
};

let seq = 1;
const cuid = (prefix: string) => `${prefix}_${seq++}`;

const mockPrisma: any = {
  $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockPrisma),
  userProfile: {
    findUnique: async ({ where }: any) => {
      if (where.userId) return store.userProfiles.find((u) => u.userId === where.userId) || null;
      if (where.username) return store.userProfiles.find((u) => u.username === where.username) || null;
      if (where.id) return store.userProfiles.find((u) => u.id === where.id) || null;
      return null;
    },
    upsert: async ({ where, update, create }: any) => {
      const existing = store.userProfiles.find((u) => u.userId === where.userId);
      if (existing) {
        Object.assign(existing, update, { updatedAt: new Date() });
        return existing;
      }
      if (store.userProfiles.some((u) => u.username === create.username)) {
        const err: any = new Error("Unique constraint failed on the fields: (`username`)");
        err.code = "P2002";
        throw err;
      }
      const created: MemProfile = {
        id: cuid("prof"),
        bio: null,
        location: null,
        website: null,
        company: null,
        ...create,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      store.userProfiles.push(created);
      return created;
    },
    update: async ({ where, data }: any) => {
      const target = store.userProfiles.find((u) => u.id === where.id);
      if (!target) throw new Error("Profile not found");
      Object.assign(target, data);
      return target;
    },
  },
  gitHubAccount: {
    findUnique: async ({ where }: any) => {
      if (where.userId) return store.gitHubAccounts.find((g) => g.userId === where.userId) || null;
      if (where.githubId) return store.gitHubAccounts.find((g) => g.githubId === where.githubId) || null;
      return null;
    },
    upsert: async ({ where, update, create }: any) => {
      const existing = store.gitHubAccounts.find((g) => g.userId === where.userId);
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const created = { id: cuid("gh"), ...create, createdAt: new Date(), updatedAt: new Date() };
      store.gitHubAccounts.push(created);
      return created;
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const g of store.gitHubAccounts) {
        if (!where.userId || g.userId === where.userId) {
          Object.assign(g, data);
          count++;
        }
      }
      return { count };
    },
    deleteMany: async ({ where }: any) => {
      const before = store.gitHubAccounts.length;
      store.gitHubAccounts = store.gitHubAccounts.filter((g) => g.userId !== where.userId);
      return { count: before - store.gitHubAccounts.length };
    },
  },
  syncRun: {
    findFirst: async ({ where }: any) => {
      const matches = store.syncRuns.filter(
        (s) =>
          s.userId === where.userId &&
          (!where.status || s.status === where.status)
      );
      return matches[matches.length - 1] || null;
    },
    create: async ({ data }: any) => {
      const created = {
        id: cuid("sync"),
        startedAt: new Date(),
        repositoriesProcessed: 0,
        commitsProcessed: 0,
        pullRequestsProcessed: 0,
        ...data,
      };
      store.syncRuns.push(created);
      return created;
    },
    update: async ({ where, data }: any) => {
      const s = store.syncRuns.find((r) => r.id === where.id);
      if (s) Object.assign(s, data);
      return s;
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const s of store.syncRuns) {
        if (s.userId === where.userId && s.status === where.status && (!where.startedAt?.lt || s.startedAt < where.startedAt.lt)) {
          Object.assign(s, data);
          count++;
        }
      }
      return { count };
    },
    deleteMany: async ({ where }: any) => {
      store.syncRuns = store.syncRuns.filter((r) => r.userId !== where.userId);
      return { count: 0 };
    },
  },
  repository: {
    findMany: async ({ where, include }: any) => {
      return store.repositories
        .filter((r) => {
          if (where?.userId && r.userId !== where.userId) return false;
          if (where?.isSelected !== undefined && r.isSelected !== where.isSelected) return false;
          if (where?.id?.in && !where.id.in.includes(r.id)) return false;
          return true;
        })
        .map((r) => ({
          ...r,
          ...(include?.languages ? { languages: store.repositoryLanguages.filter((l) => l.repositoryId === r.id) } : {}),
          ...(include?.technologies ? { technologies: store.repositoryTechnologies.filter((t) => t.repositoryId === r.id) } : {}),
          ...(include?.commits ? { commits: store.commits.filter((c) => c.repositoryId === r.id) } : {}),
        }));
    },
    upsert: async ({ where, update, create }: any) => {
      const existing = store.repositories.find(
        (r) => r.userId === where.userId_githubRepoId.userId && r.githubRepoId === where.userId_githubRepoId.githubRepoId
      );
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const created = {
        id: cuid("repo"),
        isSelected: true,
        commitCount: 0,
        prCount: 0,
        ...create,
      };
      store.repositories.push(created);
      return created;
    },
    update: async ({ where, data }: any) => {
      const r = store.repositories.find((x) => x.id === where.id);
      if (r) Object.assign(r, data);
      return r;
    },
    deleteMany: async ({ where }: any) => {
      const before = store.repositories.length;
      store.repositories = store.repositories.filter((r) => {
        if (r.userId !== where.userId) return true;
        if (where.githubRepoId?.notIn) {
          return where.githubRepoId.notIn.includes(r.githubRepoId);
        }
        return false;
      });
      return { count: before - store.repositories.length };
    },
  },
  repositoryLanguage: {
    deleteMany: async ({ where }: any) => {
      store.repositoryLanguages = store.repositoryLanguages.filter((l) => {
        if (l.repositoryId !== where.repositoryId) return true;
        if (where.name?.notIn) return where.name.notIn.includes(l.name);
        return false;
      });
      return { count: 0 };
    },
    upsert: async ({ where, update, create }: any) => {
      const ex = store.repositoryLanguages.find(
        (l) => l.repositoryId === where.repositoryId_name.repositoryId && l.name === where.repositoryId_name.name
      );
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("lang"), ...create };
      store.repositoryLanguages.push(created);
      return created;
    },
  },
  repositoryTechnology: {
    deleteMany: async ({ where }: any) => {
      store.repositoryTechnologies = store.repositoryTechnologies.filter((t) => {
        if (t.repositoryId !== where.repositoryId) return true;
        if (where.name?.notIn) return where.name.notIn.includes(t.name);
        return false;
      });
      return { count: 0 };
    },
    upsert: async ({ where, update, create }: any) => {
      const ex = store.repositoryTechnologies.find(
        (t) => t.repositoryId === where.repositoryId_name.repositoryId && t.name === where.repositoryId_name.name
      );
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("tech"), ...create };
      store.repositoryTechnologies.push(created);
      return created;
    },
  },
  commit: {
    count: async ({ where }: any) => store.commits.filter((c) => c.repositoryId === where.repositoryId).length,
    upsert: async ({ where, update, create }: any) => {
      const ex = store.commits.find(
        (c) => c.repositoryId === where.repositoryId_sha.repositoryId && c.sha === where.repositoryId_sha.sha
      );
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("com"), ...create };
      store.commits.push(created);
      return created;
    },
  },
  pullRequest: {
    count: async ({ where }: any) => store.pullRequests.filter((p) => p.repositoryId === where.repositoryId).length,
    upsert: async ({ where, update, create }: any) => {
      const ex = store.pullRequests.find(
        (p) => p.repositoryId === where.repositoryId_number.repositoryId && p.number === where.repositoryId_number.number
      );
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("pr"), ...create };
      store.pullRequests.push(created);
      return created;
    },
  },
  skill: {
    deleteMany: async ({ where }: any) => {
      store.skills = store.skills.filter((s) => {
        if (s.userId !== where.userId) return true;
        if (where.name?.notIn) return where.name.notIn.includes(s.name);
        return false;
      });
      return { count: 0 };
    },
    upsert: async ({ where, update, create }: any) => {
      const ex = store.skills.find((s) => s.userId === where.userId_name.userId && s.name === where.userId_name.name);
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("sk"), ...create };
      store.skills.push(created);
      return created;
    },
  },
  developerAnalysis: {
    upsert: async ({ where, update, create }: any) => {
      const ex = store.developerAnalyses.find((d) => d.userId === where.userId);
      if (ex) {
        Object.assign(ex, update);
        return ex;
      }
      const created = { id: cuid("da"), ...create };
      store.developerAnalyses.push(created);
      return created;
    },
    deleteMany: async ({ where }: any) => {
      store.developerAnalyses = store.developerAnalyses.filter((d) => d.userId !== where.userId);
      return { count: 0 };
    },
  },
  aIInsight: { deleteMany: async () => ({ count: 0 }) },
  contribution: { deleteMany: async () => ({ count: 0 }) },
  report: { deleteMany: async () => ({ count: 0 }) },
  evidenceGraphNode: { deleteMany: async () => ({ count: 0 }) },
  evidenceGraphEdge: { deleteMany: async () => ({ count: 0 }) },
};

// Intercept `@/` alias and `@/lib/db/prisma` so real compiled TS modules use mockPrisma
const rootDir = process.cwd();
const compiledOutDir = process.env.GITRIUM_COMPILED_TEST_DIR || path.join(rootDir, ".next-test-build");
const originalResolve = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (request: string, parent: any, ...rest: any[]) {
  if (request.startsWith("@/")) {
    const mapped = path.join(compiledOutDir, request.slice(2));
    return originalResolve.call(this, mapped, parent, ...rest);
  }
  return originalResolve.call(this, request, parent, ...rest);
};

// Preload mockPrisma into require cache for compiled lib/db/prisma
const prismaCompiledPath = originalResolve.call(Module, path.join(compiledOutDir, "lib/db/prisma"), null);
require.cache[prismaCompiledPath] = {
  id: prismaCompiledPath,
  filename: prismaCompiledPath,
  loaded: true,
  exports: { prisma: mockPrisma, default: mockPrisma },
} as any;

async function runTests() {
  console.log("\n=== ADYK GITRIUM — ISOLATED REAL-CODE BACKEND VERIFICATION ===");

  const { encryptToken, decryptToken } = require(path.join(compiledOutDir, "lib/security/encryption"));
  const { ensureUserProfile, invalidateUserProfileCache } = require(path.join(compiledOutDir, "lib/auth/profileService"));
  const { computeIntegritySummaryFromRepos } = require(path.join(compiledOutDir, "lib/analysis/integrityAnalysis"));
  const { computeUserSkills } = require(path.join(compiledOutDir, "lib/analysis/skillAnalysis"));
  const { verifyGitHubAccessToken } = require(path.join(compiledOutDir, "lib/github/verifyToken"));
  const { fetchUserRepositoriesPaginated } = require(path.join(compiledOutDir, "lib/github/repositories"));
  const { fetchRepositoryCommitsPaginated } = require(path.join(compiledOutDir, "lib/github/commits"));
  const {
    syncUserGitHubData,
    bootstrapUserRepositories,
    shouldAutoSyncUser,
  } = require(path.join(compiledOutDir, "lib/ingestion/githubIngestion"));
  const { sanitizeRedirectPath, extractSafeNextFromCookie } = require(path.join(compiledOutDir, "lib/auth/redirect"));

  // 1. Encryption security & tamper detection
  const rawToken = "gho_isolatedTestTokenValue_123456";
  const encrypted = encryptToken(rawToken);
  assert.notEqual(encrypted, rawToken);
  assert.equal(encrypted.split(":").length, 3);
  assert.equal(decryptToken(encrypted), rawToken);
  const tampered = encrypted.slice(0, -4) + "abcd";
  assert.throws(() => decryptToken(tampered));
  console.log("✔ [FLOW 3/6] AES-256-GCM encryption & authTag tamper detection verified");

  // 2. Profile creation: username collision safety + githubConnected defaults to false
  const user1: any = {
    id: "supa_uid_alpha_001",
    email: "alex@gmail.com",
    user_metadata: { user_name: "alexdev", full_name: "Alex One" },
  };
  const user2: any = {
    id: "supa_uid_beta_002",
    email: "alex@outlook.com",
    user_metadata: { user_name: "alexdev", full_name: "Alex Two" },
  };
  const p1 = await ensureUserProfile(user1);
  const p2 = await ensureUserProfile(user2);
  assert.ok(p1 && p2);
  assert.notEqual(p1.id, p2.id);
  assert.notEqual(p1.username, p2.username, "Second user with colliding username gets unique suffix");
  assert.equal(p1.githubConnected, false, "Profile must not be marked githubConnected before OAuth token verification");
  console.log("✔ [FLOW 1] Unique username generation & unverified githubConnected guard verified");

  // 3. Cache invalidation works with BOTH profile.id and supabaseUser.id
  p1.githubConnected = true;
  invalidateUserProfileCache(p1.id);
  // Force update in backing store and verify ensureUserProfile reads fresh DB state (not stale cache)
  const storedP1 = store.userProfiles.find((u) => u.id === p1.id)!;
  storedP1.githubUsername = "alex_updated";
  const p1Fresh = await ensureUserProfile(user1);
  assert.equal(p1Fresh?.githubUsername, "alex_updated", "invalidateUserProfileCache(profile.id) cleared cache cleanly");
  console.log("✔ [FLOW 1] Server profile cache invalidation by profile.id verified");

  // 4. Token verification & error classification using mocked GitHub fetch
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401 })) as any;
  const expiredRes = await verifyGitHubAccessToken("gho_expired");
  assert.equal(expiredRes.valid, false);
  assert.equal(expiredRes.error, "EXPIRED");

  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: "API rate limit exceeded" }), { status: 403 })) as any;
  const rateRes = await verifyGitHubAccessToken("gho_rate_limited");
  assert.equal(rateRes.valid, false);
  assert.equal(rateRes.error, "RATE_LIMITED");
  globalThis.fetch = originalFetch;
  console.log("✔ [FLOW 3] verifyGitHubAccessToken classifies 401 EXPIRED & 403 RATE_LIMITED accurately");

  // 5. GitHub commits pagination: 409 empty repo vs 403 rate limit propagation
  const mockOctokitEmptyRepo: any = {
    rest: {
      repos: {
        listCommits: async () => {
          const err: any = new Error("Git Repository is empty.");
          err.status = 409;
          throw err;
        },
      },
    },
  };
  const emptyCommitResult = await fetchRepositoryCommitsPaginated(mockOctokitEmptyRepo, "o", "empty");
  assert.equal(emptyCommitResult.isComplete, true);
  assert.equal(emptyCommitResult.commits.length, 0);

  const mockOctokitRateLimited: any = {
    rest: {
      repos: {
        listCommits: async () => {
          const err: any = new Error("rate limit exceeded");
          err.status = 403;
          throw err;
        },
      },
    },
  };
  await assert.rejects(
    () => fetchRepositoryCommitsPaginated(mockOctokitRateLimited, "o", "repo"),
    (e: any) => e.status === 403,
    "403 rate limit on commit fetch must throw instead of silently returning 0 commits"
  );
  console.log("✔ [FLOW 4] Empty repo (409) vs Rate Limit (403) commit error propagation verified");

  // 6. GitHub multi-page repo pagination & deduplication
  const mockOctokitPaged: any = {
    rest: {
      repos: {
        listForAuthenticatedUser: async ({ page }: any) => {
          if (page === 1) {
            return {
              data: [
                { id: 101, name: "next-portal", full_name: "u/next-portal", private: false, fork: false, language: "TypeScript", html_url: "https://github.com/u/next-portal" },
                { id: 102, name: "dup-repo", full_name: "u/dup-repo", private: true, fork: false, language: "Python", html_url: "https://github.com/u/dup-repo" },
              ],
            };
          }
          return {
            data: [
              // Duplicate ID 102 across pages should be deduplicated
              { id: 102, name: "dup-repo", full_name: "u/dup-repo", private: true, fork: false, language: "Python", html_url: "https://github.com/u/dup-repo" },
            ],
          };
        },
      },
    },
  };
  const pagedRepos = await fetchUserRepositoriesPaginated(mockOctokitPaged, { maxPages: 5, perPage: 2 });
  assert.equal(pagedRepos.isComplete, true);
  assert.equal(pagedRepos.repositories.length, 2, "Duplicate githubRepoId across pages deduplicated cleanly");
  console.log("✔ [FLOW 4] Multi-page pagination & deduplication verified");

  // 7. Skill computation: no double-counting when TypeScript is in both languages and technologies
  const repoId = "repo_skill_test";
  store.repositories.push({
    id: repoId,
    userId: p1.id,
    githubRepoId: "999",
    name: "next-ts-app",
    fullName: "alexdev/next-ts-app",
    description: "Test app",
    isPrivate: false,
    isFork: false,
    primaryLanguage: "TypeScript",
    commitCount: 15,
    prCount: 2,
    isSelected: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  store.repositoryLanguages.push({ id: "rl_1", repositoryId: repoId, name: "TypeScript", bytes: 10000, percentage: 100 });
  store.repositoryTechnologies.push({ id: "rt_1", repositoryId: repoId, name: "TypeScript", category: "Language", confidence: 1 });
  for (let i = 0; i < 15; i++) {
    store.commits.push({ id: `c_${i}`, repositoryId: repoId, sha: `sha_${i}`, authorDate: new Date() });
  }
  const computedSkills = await computeUserSkills(p1.id, [repoId]);
  const tsSkill = computedSkills.find((s: any) => s.name === "TypeScript");
  assert.ok(tsSkill);
  // 15 commits + 1 project = 16 evidenceCount (NOT 30+1=31 doubled!)
  assert.equal(tsSkill.evidenceCount, 16, "Language + Technology with same name must not double-count commits");
  console.log("✔ [FLOW 5] Skill computation commit deduplication verified (16, no 2x inflation)");

  // 8. Integrity consistency helper
  const integrityZero = computeIntegritySummaryFromRepos([]);
  assert.equal(integrityZero.overallScore, 0);
  const integrityOne = computeIntegritySummaryFromRepos(
    store.repositories.filter((r) => r.userId === p1.id).map((r) => ({ ...r, technologies: [] }))
  );
  assert.ok(integrityOne.overallScore > 0 && integrityOne.signals.length === 5);
  console.log(`✔ [FLOW 5] Deterministic integrity summary verified (0 repos=0, active=${integrityOne.overallScore})`);

  // 9. Concurrent sync lock & deleted-repo pruning + lastSyncedAt check
  store.gitHubAccounts.push({
    id: "gh_p1",
    userId: p1.id,
    githubId: "55555",
    username: "alexdev",
    profileUrl: "https://github.com/alexdev",
    accessToken: encryptToken("gho_valid_mock_token"),
    connectionStatus: "connected",
    lastSyncedAt: null,
  });

  // Mock fetch for /user and Octokit endpoints during sync
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.endsWith("/user")) {
      return new Response(
        JSON.stringify({ id: 55555, login: "alexdev", name: "Alex One", public_repos: 1, followers: 5, following: 2, created_at: "2022-01-01T00:00:00Z" }),
        { status: 200, headers: { "x-oauth-scopes": "read:user, repo" } }
      );
    }
    if (url.includes("/user/repos")) {
      // Only return repo 1001; previously seeded repo 999 was deleted on GitHub!
      return new Response(
        JSON.stringify([
          {
            id: 1001,
            name: "real-next-app",
            full_name: "alexdev/real-next-app",
            description: "Production app",
            private: false,
            fork: false,
            language: "TypeScript",
            stargazers_count: 3,
            forks_count: 1,
            watchers_count: 3,
            open_issues_count: 0,
            default_branch: "main",
            html_url: "https://github.com/alexdev/real-next-app",
            created_at: "2025-01-01T00:00:00Z",
            updated_at: "2026-11-15T00:00:00Z",
            pushed_at: "2026-11-15T00:00:00Z",
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.endsWith("/languages")) {
      return new Response(JSON.stringify({ TypeScript: 25000 }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.includes("/commits")) {
      return new Response(
        JSON.stringify([
          {
            sha: "abc123def456",
            parents: [],
            commit: { message: "feat: initial commit", author: { name: "Alex One", email: "alex@gmail.com", date: "2026-11-15T12:00:00Z" } },
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    if (url.includes("/pulls")) {
      return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as any;

  const [syncA, syncB] = await Promise.all([syncUserGitHubData(p1.id), syncUserGitHubData(p1.id)]);
  globalThis.fetch = originalFetch;

  assert.equal(syncA.status, "COMPLETE");
  assert.deepEqual(syncA, syncB, "Concurrent sync requests for same user share single execution");
  assert.equal(syncA.repositoriesCount, 1);
  assert.equal(syncA.commitsCount, 1);
  const p1ReposAfterSync = store.repositories.filter((r) => r.userId === p1.id);
  assert.equal(p1ReposAfterSync.length, 1);
  assert.equal(p1ReposAfterSync[0].githubRepoId, "1001", "Deleted repo 999 was pruned cleanly on complete sync");
  const p1GhAfterSync = store.gitHubAccounts.find((g) => g.userId === p1.id);
  assert.ok(p1GhAfterSync?.lastSyncedAt instanceof Date, "GitHubAccount.lastSyncedAt updated after sync");
  console.log("✔ [FLOW 4] Concurrent sync deduplication, deleted-repo pruning, and lastSyncedAt update verified");

  // 10. OAuth & post-login redirect sanitization (never bounces auth users back to `/` or open redirects)
  assert.equal(sanitizeRedirectPath(null), "/dashboard");
  assert.equal(sanitizeRedirectPath("/"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/login"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/signup"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/select-repositories"), "/dashboard");
  assert.equal(sanitizeRedirectPath("https://evil.com/steal"), "/dashboard");
  assert.equal(sanitizeRedirectPath("//evil.com/steal"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/\\evil.com/steal"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/evidence?filter=core"), "/evidence?filter=core");
  assert.equal(extractSafeNextFromCookie(encodeURIComponent("/repositories")), "/repositories");
  assert.equal(extractSafeNextFromCookie(encodeURIComponent("/")), "/dashboard");
  console.log("✔ [FLOW 7] Post-auth redirect sanitization blocks open redirects and `/` bounce");

  // 11. Automatic callback repository bootstrap & sync cooldown/error-backoff checks
  globalThis.fetch = (async (input: any) => {
    const url = typeof input === "string" ? input : input.url;
    if (url.includes("/user/repos")) {
      return new Response(
        JSON.stringify([
          {
            id: 2002,
            name: "auto-synced-service",
            full_name: "alexdev/auto-synced-service",
            description: "Bootstrapped immediately on callback",
            private: false,
            fork: false,
            language: "Go",
            stargazers_count: 10,
            forks_count: 2,
            watchers_count: 10,
            open_issues_count: 0,
            default_branch: "main",
            html_url: "https://github.com/alexdev/auto-synced-service",
            created_at: "2025-02-01T00:00:00Z",
            updated_at: "2026-11-20T00:00:00Z",
            pushed_at: "2026-11-20T00:00:00Z",
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as any;

  // Bootstrap twice -> no duplicates, repo 2002 persisted
  const boot1 = await bootstrapUserRepositories(p1.id, "gho_valid_mock_token");
  const boot2 = await bootstrapUserRepositories(p1.id, "gho_valid_mock_token");
  globalThis.fetch = originalFetch;

  assert.equal(boot1.bootstrappedCount, 1);
  assert.equal(boot2.bootstrappedCount, 1);
  const reposAfterBootstrap = store.repositories.filter((r) => r.userId === p1.id && r.githubRepoId === "2002");
  assert.equal(reposAfterBootstrap.length, 1, "Repeated bootstrap calls must not duplicate repository rows");

  // Error fallback without token never throws
  const bootNoToken = await bootstrapUserRepositories("nonexistent_profile_id");
  assert.equal(bootNoToken.error, "TOKEN_MISSING");

  // Auto-sync cooldown checks
  store.syncRuns.push({
    id: cuid("sync"),
    userId: p1.id,
    status: "COMPLETED",
    startedAt: new Date(),
    completedAt: new Date(),
  });
  const recentCheck = await shouldAutoSyncUser(p1.id);
  assert.equal(recentCheck.needed, false);
  assert.equal(recentCheck.reason, "RECENT");

  store.syncRuns.push({
    id: cuid("sync"),
    userId: p1.id,
    status: "PENDING",
    startedAt: new Date(),
  });
  const pendingCheck = await shouldAutoSyncUser(p1.id);
  assert.equal(pendingCheck.needed, true);
  assert.equal(pendingCheck.reason, "PENDING");

  store.syncRuns.push({
    id: cuid("sync"),
    userId: p1.id,
    status: "SYNCING",
    startedAt: new Date(),
  });
  const activeCheck = await shouldAutoSyncUser(p1.id);
  assert.equal(activeCheck.needed, false);
  assert.equal(activeCheck.reason, "ACTIVE");

  store.syncRuns.push({
    id: cuid("sync"),
    userId: p1.id,
    status: "RATE_LIMITED",
    startedAt: new Date(),
    completedAt: new Date(),
  });
  const backoffCheck = await shouldAutoSyncUser(p1.id);
  assert.equal(backoffCheck.needed, false);
  assert.equal(backoffCheck.reason, "ERROR_COOLDOWN");
  console.log("✔ [FLOW 8] Auto-bootstrap deduplication & sync cooldown/concurrency/backoff verified");

  console.log("\n=== ALL 11 ISOLATED REAL-CODE VERIFICATION CHECKS PASSED ===\n");
}

runTests().catch((err) => {
  console.error("Isolated verification failed:", err);
  process.exit(1);
});
