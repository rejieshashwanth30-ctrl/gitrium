import { Octokit } from "octokit";

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;

function isTransientStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function githubFetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(input, {
        ...init,
        signal: init?.signal || controller.signal,
      });
      clearTimeout(timeoutId);

      if (isTransientStatus(response.status) && attempt < MAX_RETRIES) {
        await new Promise((res) => setTimeout(res, 300 * Math.pow(2, attempt)));
        continue;
      }

      return response;
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;
      if (attempt < MAX_RETRIES) {
        await new Promise((res) => setTimeout(res, 300 * Math.pow(2, attempt)));
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("GitHub API request failed");
}

export function createGitHubClient(accessToken?: string): Octokit {
  return new Octokit({
    auth: accessToken || undefined,
    request: {
      fetch: githubFetchWithRetry,
    },
  });
}
