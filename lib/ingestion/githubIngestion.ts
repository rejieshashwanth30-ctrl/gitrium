import { prisma } from "@/lib/db/prisma";
import { createGitHubClient } from "@/lib/github/client";
import { fetchUserRepositoriesPaginated, NormalizedRepository } from "@/lib/github/repositories";
import { fetchRepositoryLanguages, NormalizedLanguage } from "@/lib/github/languages";
import { fetchRepositoryCommitsPaginated } from "@/lib/github/commits";
import { fetchRepositoryPullRequestsPaginated } from "@/lib/github/pullRequests";
import { detectTechnologiesFromRepository } from "@/lib/analysis/technologyAnalysis";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";
import { decryptToken } from "@/lib/security/encryption";
import { verifyGitHubAccessToken } from "@/lib/github/verifyToken";
import { invalidateUserProfileCache } from "@/lib/auth/profileService";

export interface SyncResult {
  repositoriesCount: number;
  commitsCount: number;
  pullRequestsCount: number;
  technologiesCount: number;
  syncedAt: Date;
  status: "COMPLETE" | "PARTIAL" | "FAILED" | "RATE_LIMITED";
  coverage: {
    repositories: "COMPLETE" | "PARTIAL" | "FAILED";
    commits: "COMPLETE" | "PARTIAL" | "FAILED";
    pullRequests: "COMPLETE" | "PARTIAL" | "FAILED";
    languages: "COMPLETE" | "PARTIAL" | "FAILED";
  };
  errors?: string[];
}

// In-memory concurrency guard to prevent duplicate concurrent sync jobs for the same user
const activeSyncJobs = new Map<string, Promise<SyncResult>>();

export const AUTO_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const ERROR_RETRY_COOLDOWN_MS = 60 * 1000;
const STALE_SYNC_TIMEOUT_MS = 3 * 60 * 1000;

export interface AutoSyncCheck {
  needed: boolean;
  reason: "PENDING" | "NEVER_SYNCED" | "STALE" | "RECENT" | "ACTIVE" | "ERROR_COOLDOWN" | "DISCONNECTED";
  lastSyncedAt: Date | null;
}

/**
 * Checks whether automatic GitHub synchronization should run for this user,
 * enforcing recent-sync cooldowns, active job locks, and failure backoff.
 */
export async function shouldAutoSyncUser(
  userId: string,
  cooldownMs: number = AUTO_SYNC_COOLDOWN_MS
): Promise<AutoSyncCheck> {
  if (activeSyncJobs.has(userId)) {
    return { needed: false, reason: "ACTIVE", lastSyncedAt: null };
  }

  const [ghAccount, latestRun] = await Promise.all([
    prisma.gitHubAccount.findUnique({
      where: { userId },
      select: { connectionStatus: true, lastSyncedAt: true, accessToken: true },
    }),
    prisma.syncRun.findFirst({
      where: { userId },
      orderBy: { startedAt: "desc" },
      select: { status: true, startedAt: true, completedAt: true },
    }),
  ]);

  if (!ghAccount || ghAccount.connectionStatus !== "connected" || !ghAccount.accessToken) {
    return { needed: false, reason: "DISCONNECTED", lastSyncedAt: ghAccount?.lastSyncedAt || null };
  }

  if (
    latestRun?.status === "SYNCING" &&
    Date.now() - new Date(latestRun.startedAt).getTime() < STALE_SYNC_TIMEOUT_MS
  ) {
    return { needed: false, reason: "ACTIVE", lastSyncedAt: ghAccount.lastSyncedAt };
  }

  if (latestRun?.status === "PENDING") {
    return { needed: true, reason: "PENDING", lastSyncedAt: ghAccount.lastSyncedAt };
  }

  if (
    latestRun &&
    (latestRun.status === "FAILED" ||
      latestRun.status === "RATE_LIMITED" ||
      latestRun.status === "TOKEN_EXPIRED")
  ) {
    const errorTime = new Date(latestRun.completedAt || latestRun.startedAt).getTime();
    if (Date.now() - errorTime < ERROR_RETRY_COOLDOWN_MS) {
      return { needed: false, reason: "ERROR_COOLDOWN", lastSyncedAt: ghAccount.lastSyncedAt };
    }
  }

  if (!ghAccount.lastSyncedAt) {
    return { needed: true, reason: "NEVER_SYNCED", lastSyncedAt: null };
  }

  if (Date.now() - new Date(ghAccount.lastSyncedAt).getTime() >= cooldownMs) {
    return { needed: true, reason: "STALE", lastSyncedAt: ghAccount.lastSyncedAt };
  }

  return { needed: false, reason: "RECENT", lastSyncedAt: ghAccount.lastSyncedAt };
}

async function resolveGitHubAccessToken(
  userId: string,
  githubAccessToken?: string
): Promise<string | null> {
  let token = githubAccessToken || "";
  if (token && token.includes(":")) {
    token = decryptToken(token);
  }
  if (!token) {
    try {
      const ghAccount = await prisma.gitHubAccount.findUnique({
        where: { userId },
        select: { accessToken: true },
      });
      if (ghAccount?.accessToken) {
        token = decryptToken(ghAccount.accessToken);
      }
    } catch (err: any) {
      console.warn("[GitHub Sync] Database account token lookup failed:", err?.message);
    }
  }
  return token || null;
}

async function upsertRepositoryRecord(
  userId: string,
  repoData: NormalizedRepository,
  markAnalyzed: boolean
) {
  const metadataFields = {
    name: repoData.name,
    fullName: repoData.fullName,
    description: repoData.description,
    isPrivate: repoData.isPrivate,
    isFork: repoData.isFork,
    primaryLanguage: repoData.primaryLanguage,
    stars: repoData.stars,
    forks: repoData.forks,
    watchers: repoData.watchers,
    openIssues: repoData.openIssues,
    defaultBranch: repoData.defaultBranch,
    repoUrl: repoData.repoUrl,
    updatedAt: repoData.updatedAt,
    pushedAt: repoData.pushedAt,
    ...(markAnalyzed ? { analysisStatus: "completed" } : {}),
  };

  return prisma.repository.upsert({
    where: {
      userId_githubRepoId: {
        userId,
        githubRepoId: repoData.githubRepoId,
      },
    },
    update: metadataFields,
    create: {
      userId,
      githubRepoId: repoData.githubRepoId,
      ...metadataFields,
      createdAt: repoData.createdAt,
      analysisStatus: markAnalyzed ? "completed" : "pending",
    },
  });
}

/**
 * Fast repository metadata bootstrap executed immediately on OAuth callback.
 * Indexes repository records right away without waiting for commit/PR/language fanout.
 */
export async function bootstrapUserRepositories(
  userId: string,
  githubAccessToken?: string
): Promise<{ bootstrappedCount: number; isComplete: boolean; error?: string }> {
  try {
    const token = await resolveGitHubAccessToken(userId, githubAccessToken);
    if (!token) {
      return { bootstrappedCount: 0, isComplete: false, error: "TOKEN_MISSING" };
    }

    const octokit = createGitHubClient(token);
    const repoResult = await fetchUserRepositoriesPaginated(octokit, { maxPages: 2, perPage: 100 });
    const repos = repoResult.repositories;

    const BATCH_SIZE = 10;
    for (let i = 0; i < repos.length; i += BATCH_SIZE) {
      await Promise.all(
        repos.slice(i, i + BATCH_SIZE).map((repoData) => upsertRepositoryRecord(userId, repoData, false))
      );
    }

    if (repos.length === 0 && repoResult.isComplete) {
      const now = new Date();
      await prisma.gitHubAccount.updateMany({
        where: { userId },
        data: { lastSyncedAt: now, totalCommits: 0, totalPRs: 0 },
      }).catch(() => {});
      await prisma.syncRun.updateMany({
        where: { userId, status: "PENDING" },
        data: {
          status: "COMPLETED",
          completedAt: now,
          repositoriesProcessed: 0,
          commitsProcessed: 0,
          pullRequestsProcessed: 0,
        },
      }).catch(() => {});
    }

    return { bootstrappedCount: repos.length, isComplete: repoResult.isComplete };
  } catch (err: any) {
    console.warn("[GitHub Bootstrap] Non-fatal bootstrap error:", err?.message || err);
    return { bootstrappedCount: 0, isComplete: false, error: err?.message || "BOOTSTRAP_FAILED" };
  }
}

/**
 * Ingests and synchronizes real GitHub data for an authenticated user.
 * Normalizes and stores evidence while preventing duplicates and handling partial failures.
 */
export async function syncUserGitHubData(
  userId: string,
  githubAccessToken?: string
): Promise<SyncResult> {
  // Concurrency guard: return existing in-flight job if one is already running
  if (activeSyncJobs.has(userId)) {
    console.log(`[GitHub Sync] In-flight sync already active for user ${userId}, awaiting existing job.`);
    return activeSyncJobs.get(userId)!;
  }

  const syncPromise = executeSync(userId, githubAccessToken).finally(() => {
    activeSyncJobs.delete(userId);
  });

  activeSyncJobs.set(userId, syncPromise);
  return syncPromise;
}

async function executeSync(
  userId: string,
  githubAccessToken?: string
): Promise<SyncResult> {
  const syncedAt = new Date();
  const errors: string[] = [];

  let syncRunId: string | null = null;
  try {
    // 0. Auto-heal any stale SYNCING runs (> 3 minutes old) to prevent perpetual spinning
    await prisma.syncRun.updateMany({
      where: {
        userId,
        status: "SYNCING",
        startedAt: { lt: new Date(Date.now() - 3 * 60 * 1000) },
      },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorCode: "SYNC_TIMEOUT",
        errorMessageSafe: "Previous synchronization timed out or was interrupted.",
      },
    });

    // Database-backed concurrency guard: check if another instance/tab is actively syncing
    const inProgressRun = await prisma.syncRun.findFirst({
      where: {
        userId,
        status: "SYNCING",
        startedAt: { gte: new Date(Date.now() - 3 * 60 * 1000) },
      },
    });

    if (inProgressRun) {
      console.log(`[GitHub Sync] In-progress sync ${inProgressRun.id} active for user ${userId}. Returning in-progress result.`);
      return {
        repositoriesCount: inProgressRun.repositoriesProcessed,
        commitsCount: inProgressRun.commitsProcessed,
        pullRequestsCount: inProgressRun.pullRequestsProcessed,
        technologiesCount: 0,
        syncedAt: inProgressRun.startedAt,
        status: "PARTIAL",
        coverage: {
          repositories: "PARTIAL",
          commits: "PARTIAL",
          pullRequests: "PARTIAL",
          languages: "PARTIAL",
        },
      };
    }

    const pendingRun = await prisma.syncRun.findFirst({
      where: { userId, status: "PENDING" },
      orderBy: { startedAt: "desc" },
    });

    if (pendingRun) {
      syncRunId = pendingRun.id;
      await prisma.syncRun.update({
        where: { id: syncRunId },
        data: { status: "SYNCING", startedAt: new Date() },
      });
    } else {
      const newRun = await prisma.syncRun.create({
        data: { userId, status: "SYNCING" },
      });
      syncRunId = newRun.id;
    }
  } catch (runErr: any) {
    console.warn("[GitHub Sync] SyncRun init notice:", runErr?.message);
  }

  const coverage: SyncResult["coverage"] = {
    repositories: "FAILED",
    commits: "FAILED",
    pullRequests: "FAILED",
    languages: "FAILED",
  };

  // 1. Resolve access token
  const token = (await resolveGitHubAccessToken(userId, githubAccessToken)) || undefined;

  if (!token) {
    if (syncRunId) {
      await prisma.syncRun.update({
        where: { id: syncRunId },
        data: {
          status: "FAILED",
          completedAt: new Date(),
          errorCode: "TOKEN_MISSING",
          errorMessageSafe: "No GitHub access token found. Please connect your GitHub account.",
        },
      }).catch(() => {});
    }

    return {
      repositoriesCount: 0,
      commitsCount: 0,
      pullRequestsCount: 0,
      technologiesCount: 0,
      syncedAt,
      status: "FAILED",
      coverage,
      errors: ["No GitHub access token found. Please connect your GitHub account."],
    };
  }

  // 2. Validate token against GitHub API authenticated endpoint
  console.log(`[GitHub Sync] Verifying access token against GitHub API for user ${userId}...`);
  const verification = await verifyGitHubAccessToken(token);

  if (!verification.valid) {
    console.error(`[GitHub Sync] Token verification failed: ${verification.error} - ${verification.errorMessage}`);
    
    // Mark connection status as expired/disconnected in database
    try {
      await prisma.gitHubAccount.updateMany({
        where: { userId },
        data: { connectionStatus: "expired", updatedAt: new Date() },
      });
      await prisma.userProfile.update({
        where: { id: userId },
        data: { githubConnected: false, updatedAt: new Date() },
      });
      invalidateUserProfileCache(userId);
    } catch {
      // Ignore database cleanup errors
    }

    if (syncRunId) {
      await prisma.syncRun.update({
        where: { id: syncRunId },
        data: {
          status: verification.error === "RATE_LIMITED" ? "RATE_LIMITED" : "TOKEN_EXPIRED",
          completedAt: new Date(),
          errorCode: verification.error,
          errorMessageSafe: verification.errorMessage || "Token validation failed",
        },
      }).catch(() => {});
    }

    return {
      repositoriesCount: 0,
      commitsCount: 0,
      pullRequestsCount: 0,
      technologiesCount: 0,
      syncedAt,
      status: verification.error === "RATE_LIMITED" ? "RATE_LIMITED" : "FAILED",
      coverage,
      errors: [verification.errorMessage || "GitHub authorization expired. Please reconnect your GitHub account."],
    };
  }

  console.log(`[GitHub Sync] Token verified successfully for @${verification.user?.login} (ID: ${verification.user?.id})`);

  const accountAgeYears = verification.user?.createdAt
    ? Number(
        Math.max(
          0,
          (Date.now() - new Date(verification.user.createdAt).getTime()) / (1000 * 60 * 60 * 24 * 365.25)
        ).toFixed(1)
      )
    : 0;

  // Ensure GitHubAccount is kept up to date with verified username and identity
  try {
    if (verification.user) {
      await prisma.gitHubAccount.updateMany({
        where: { userId },
        data: {
          username: verification.user.login,
          githubId: verification.user.id,
          avatarUrl: verification.user.avatarUrl,
          publicRepos: verification.user.publicRepos,
          followers: verification.user.followers,
          following: verification.user.following,
          accountAgeYears,
          connectionStatus: "connected",
          updatedAt: new Date(),
        },
      });
    }
  } catch {
    // Non-fatal
  }

  const octokit = createGitHubClient(token);

  // 3. Fetch user repositories (paginated up to 10 pages / 1,000 repositories, 100/page)
  let repos: NormalizedRepository[] = [];
  let reposComplete = false;
  try {
    const repoResult = await fetchUserRepositoriesPaginated(octokit, { maxPages: 10, perPage: 100 });
    repos = repoResult.repositories;
    reposComplete = repoResult.isComplete;
    coverage.repositories = reposComplete ? "COMPLETE" : "PARTIAL";
    if (!reposComplete) {
      errors.push("Repository list pagination reached limit; some older repositories may not be included.");
    }
    console.log(`[GitHub Sync] Fetched ${repos.length} repositories (complete=${reposComplete}) for @${verification.user?.login}`);
  } catch (err: any) {
    const isUnauthorized = err?.status === 401;
    const isRateLimited = err?.status === 403 || err?.status === 429;
    const errorMsg = isUnauthorized
      ? "GitHub access token has expired or been revoked. Please reconnect."
      : isRateLimited
      ? "GitHub API rate limit exceeded during repository fetch"
      : err?.message || "Repository fetch failed";
    errors.push(errorMsg);
    console.error(`[GitHub Sync] Failed to fetch repositories:`, errorMsg);
    if (syncRunId) {
      await prisma.syncRun.update({
        where: { id: syncRunId },
        data: {
          status: isUnauthorized ? "TOKEN_EXPIRED" : isRateLimited ? "RATE_LIMITED" : "FAILED",
          completedAt: new Date(),
          errorCode: isUnauthorized ? "TOKEN_EXPIRED" : isRateLimited ? "RATE_LIMITED" : "REPO_FETCH_FAILED",
          errorMessageSafe: errorMsg,
        },
      }).catch(() => {});
    }

    return {
      repositoriesCount: 0,
      commitsCount: 0,
      pullRequestsCount: 0,
      technologiesCount: 0,
      syncedAt,
      status: isRateLimited ? "RATE_LIMITED" : "FAILED",
      coverage,
      errors,
    };
  }

  // When repository list is complete, prune deleted/inaccessible repositories for this user
  if (reposComplete) {
    try {
      const currentGithubIds = repos.map((r) => r.githubRepoId);
      await prisma.repository.deleteMany({
        where: {
          userId,
          ...(currentGithubIds.length > 0 ? { githubRepoId: { notIn: currentGithubIds } } : {}),
        },
      });
    } catch (pruneErr: any) {
      console.warn("[GitHub Sync] Stale repository cleanup notice:", pruneErr?.message);
    }
  }

  if (repos.length === 0) {
    await prisma.gitHubAccount.updateMany({
      where: { userId },
      data: {
        lastSyncedAt: syncedAt,
        totalCommits: 0,
        totalPRs: 0,
      },
    }).catch(() => {});

    await prisma.userProfile.update({
      where: { id: userId },
      data: { githubConnected: true, updatedAt: syncedAt },
    }).catch(() => {});
    invalidateUserProfileCache(userId);

    if (syncRunId) {
      await prisma.syncRun.update({
        where: { id: syncRunId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          repositoriesProcessed: 0,
          commitsProcessed: 0,
          pullRequestsProcessed: 0,
          errorCode: null,
          errorMessageSafe: null,
        },
      }).catch(() => {});
    }

    return {
      repositoriesCount: 0,
      commitsCount: 0,
      pullRequestsCount: 0,
      technologiesCount: 0,
      syncedAt,
      status: "COMPLETE",
      coverage: {
        repositories: "COMPLETE",
        commits: "COMPLETE",
        pullRequests: "COMPLETE",
        languages: "COMPLETE",
      },
    };
  }

  let totalTechnologies = 0;
  let commitFailures = 0;
  let prFailures = 0;
  let languageFailures = 0;
  let partialCommitsDetected = false;
  let partialPRsDetected = false;
  let rateLimitedAbort = false;
  let tokenRevokedAbort = false;

  const processSingleRepo = async (repoData: NormalizedRepository) => {
    if (rateLimitedAbort || tokenRevokedAbort) return;

    const [owner, repoName] = repoData.fullName.split("/");

    // 4. Fetch languages from GitHub
    let languages: NormalizedLanguage[] = [];
    try {
      languages = await fetchRepositoryLanguages(octokit, owner, repoName);
    } catch (err: any) {
      if (err?.status === 401) tokenRevokedAbort = true;
      else if (err?.status === 403 || err?.status === 429) rateLimitedAbort = true;
      languageFailures++;
    }

    // 5. Detect technologies deterministically
    const technologies = detectTechnologiesFromRepository(repoData.name, languages);
    totalTechnologies += technologies.length;

    try {
      // 6. Safe upsert Repository record with deduplication
      const repository = await upsertRepositoryRecord(userId, repoData, true);

      // 7. Upsert Languages & prune removed languages
      const langNames = languages.map((l) => l.name);
      await prisma.repositoryLanguage.deleteMany({
        where: {
          repositoryId: repository.id,
          ...(langNames.length > 0 ? { name: { notIn: langNames } } : {}),
        },
      });
      for (const lang of languages) {
        await prisma.repositoryLanguage.upsert({
          where: {
            repositoryId_name: {
              repositoryId: repository.id,
              name: lang.name,
            },
          },
          update: {
            bytes: lang.bytes,
            percentage: lang.percentage,
          },
          create: {
            repositoryId: repository.id,
            name: lang.name,
            bytes: lang.bytes,
            percentage: lang.percentage,
          },
        });
      }

      // 8. Upsert Technologies & prune stale detections
      const techNames = technologies.map((t) => t.name);
      await prisma.repositoryTechnology.deleteMany({
        where: {
          repositoryId: repository.id,
          ...(techNames.length > 0 ? { name: { notIn: techNames } } : {}),
        },
      });
      for (const tech of technologies) {
        await prisma.repositoryTechnology.upsert({
          where: {
            repositoryId_name: {
              repositoryId: repository.id,
              name: tech.name,
            },
          },
          update: {
            category: tech.category,
            confidence: tech.confidence,
          },
          create: {
            repositoryId: repository.id,
            name: tech.name,
            category: tech.category,
            confidence: tech.confidence,
          },
        });
      }

      // 9. Fetch Commits & PRs for non-fork repositories
      if (!repoData.isFork && !rateLimitedAbort && !tokenRevokedAbort) {
        try {
          const commitRes = await fetchRepositoryCommitsPaginated(octokit, owner, repoName, {
            maxPages: 10,
            perPage: 100,
            maxTotalCommits: 1000,
          });
          if (!commitRes.isComplete) {
            partialCommitsDetected = true;
          }

          for (const commit of commitRes.commits) {
            await prisma.commit.upsert({
              where: {
                repositoryId_sha: {
                  repositoryId: repository.id,
                  sha: commit.sha,
                },
              },
              update: {
                message: commit.message,
                authorName: commit.authorName,
                authorDate: commit.authorDate,
              },
              create: {
                repositoryId: repository.id,
                sha: commit.sha,
                message: commit.message,
                authorName: commit.authorName,
                authorEmail: commit.authorEmail,
                authorDate: commit.authorDate,
                filesChanged: commit.filesChanged,
                additions: commit.additions,
                deletions: commit.deletions,
                isMergeCommit: commit.isMergeCommit,
              },
            });
          }
        } catch (err: any) {
          if (err?.status === 401) tokenRevokedAbort = true;
          else if (err?.status === 403 || err?.status === 429) rateLimitedAbort = true;
          commitFailures++;
        }

        // 10. Fetch PRs (paginated up to 5 pages / 500 PRs per repository)
        if (!rateLimitedAbort && !tokenRevokedAbort) {
          try {
            const prRes = await fetchRepositoryPullRequestsPaginated(octokit, owner, repoName, {
              maxPages: 5,
              perPage: 100,
              maxTotalPRs: 500,
            });
            if (!prRes.isComplete) {
              partialPRsDetected = true;
            }

            for (const pr of prRes.pullRequests) {
              await prisma.pullRequest.upsert({
                where: {
                  repositoryId_number: {
                    repositoryId: repository.id,
                    number: pr.number,
                  },
                },
                update: {
                  title: pr.title,
                  state: pr.state,
                  mergedAt: pr.mergedAt,
                },
                create: {
                  repositoryId: repository.id,
                  number: pr.number,
                  title: pr.title,
                  state: pr.state,
                  createdAt: pr.createdAt,
                  mergedAt: pr.mergedAt,
                  author: pr.author,
                  reviewsCount: pr.reviewsCount,
                  commentsCount: pr.commentsCount,
                },
              });
            }
          } catch (err: any) {
            if (err?.status === 401) tokenRevokedAbort = true;
            else if (err?.status === 403 || err?.status === 429) rateLimitedAbort = true;
            prFailures++;
          }
        }

        // Update repository counters with exact database row counts for 100% data integrity
        const [totalRepoCommits, totalRepoPRs] = await Promise.all([
          prisma.commit.count({ where: { repositoryId: repository.id } }),
          prisma.pullRequest.count({ where: { repositoryId: repository.id } }),
        ]);

        await prisma.repository.update({
          where: { id: repository.id },
          data: {
            commitCount: totalRepoCommits,
            prCount: totalRepoPRs,
            evidenceStrength:
              totalRepoCommits >= 25
                ? "Strong Evidence"
                : totalRepoCommits >= 5
                ? "Moderate Evidence"
                : "Limited Evidence",
          },
        });
      }
    } catch (dbErr: any) {
      console.warn(`[GitHub Sync] Database write skipped for ${repoData.fullName}:`, dbErr?.message || dbErr);
    }
  };

  // Bounded concurrency batching (3 repos at a time) for reliability within serverless time limits
  const BATCH_SIZE = 3;
  for (let i = 0; i < repos.length; i += BATCH_SIZE) {
    if (rateLimitedAbort || tokenRevokedAbort) break;
    const batch = repos.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map((repoData) => processSingleRepo(repoData)));
  }

  if (rateLimitedAbort) {
    errors.push("GitHub API rate limit reached during sync; remaining repositories will sync on retry.");
  }
  if (tokenRevokedAbort) {
    errors.push("GitHub access token expired or was revoked during sync. Please reconnect GitHub.");
  }

  // Authoritative DB totals across user repositories
  const dbRepos = await prisma.repository.findMany({
    where: { userId },
    select: {
      description: true,
      commitCount: true,
      prCount: true,
      technologies: { select: { name: true, category: true } },
    },
  });

  const totalCommits = dbRepos.reduce((sum, r) => sum + (r.commitCount || 0), 0);
  const totalPRs = dbRepos.reduce((sum, r) => sum + (r.prCount || 0), 0);
  const integritySummary = computeIntegritySummaryFromRepos(dbRepos);

  // Update GitHubAccount, UserProfile, and DeveloperAnalysis atomically
  try {
    await prisma.gitHubAccount.updateMany({
      where: { userId },
      data: {
        lastSyncedAt: syncedAt,
        totalCommits,
        totalPRs,
        connectionStatus: tokenRevokedAbort ? "expired" : "connected",
        updatedAt: syncedAt,
      },
    });
    await prisma.userProfile.update({
      where: { id: userId },
      data: {
        githubConnected: !tokenRevokedAbort,
        updatedAt: syncedAt,
      },
    });
    await prisma.developerAnalysis.upsert({
      where: { userId },
      update: {
        overallIntegrityScore: integritySummary.overallScore,
        analyzedAt: syncedAt,
      },
      create: {
        userId,
        overallIntegrityScore: integritySummary.overallScore,
        analyzedAt: syncedAt,
      },
    });
    invalidateUserProfileCache(userId);
  } catch {
    // Non-fatal
  }

  coverage.languages = languageFailures === 0 ? "COMPLETE" : languageFailures < repos.length ? "PARTIAL" : "FAILED";
  coverage.commits =
    commitFailures === 0 && !partialCommitsDetected && !rateLimitedAbort && !tokenRevokedAbort
      ? "COMPLETE"
      : commitFailures < repos.length
      ? "PARTIAL"
      : "FAILED";
  coverage.pullRequests =
    prFailures === 0 && !partialPRsDetected && !rateLimitedAbort && !tokenRevokedAbort
      ? "COMPLETE"
      : prFailures < repos.length
      ? "PARTIAL"
      : "FAILED";

  const isPartial =
    !reposComplete ||
    commitFailures > 0 ||
    prFailures > 0 ||
    languageFailures > 0 ||
    partialCommitsDetected ||
    partialPRsDetected ||
    rateLimitedAbort;

  const finalSyncRunStatus = tokenRevokedAbort
    ? "TOKEN_EXPIRED"
    : rateLimitedAbort
    ? "RATE_LIMITED"
    : isPartial
    ? "PARTIAL"
    : "COMPLETED";

  const finalResultStatus: SyncResult["status"] = tokenRevokedAbort
    ? "FAILED"
    : rateLimitedAbort
    ? "RATE_LIMITED"
    : isPartial
    ? "PARTIAL"
    : "COMPLETE";

  if (syncRunId) {
    await prisma.syncRun.update({
      where: { id: syncRunId },
      data: {
        status: finalSyncRunStatus,
        completedAt: new Date(),
        repositoriesProcessed: dbRepos.length,
        commitsProcessed: totalCommits,
        pullRequestsProcessed: totalPRs,
        errorCode:
          finalSyncRunStatus === "COMPLETED"
            ? null
            : finalSyncRunStatus === "RATE_LIMITED"
            ? "RATE_LIMITED"
            : finalSyncRunStatus === "TOKEN_EXPIRED"
            ? "TOKEN_EXPIRED"
            : "PARTIAL_SUCCESS",
        errorMessageSafe: errors.length > 0 ? errors.join("; ") : null,
      },
    }).catch(() => {});
  }

  console.log(`[GitHub Sync] Synchronized ${dbRepos.length} repos, ${totalCommits} commits, ${totalPRs} PRs (status=${finalResultStatus}).`);

  return {
    repositoriesCount: dbRepos.length,
    commitsCount: totalCommits,
    pullRequestsCount: totalPRs,
    technologiesCount: totalTechnologies,
    syncedAt,
    status: finalResultStatus,
    coverage,
    errors: errors.length > 0 ? errors : undefined,
  };
}
