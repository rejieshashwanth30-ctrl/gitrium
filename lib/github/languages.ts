import { Octokit } from "octokit";

export interface NormalizedLanguage {
  name: string;
  bytes: number;
  percentage: number;
}

export async function fetchRepositoryLanguages(
  octokit: Octokit,
  owner: string,
  repo: string
): Promise<NormalizedLanguage[]> {
  try {
    const { data } = await octokit.rest.repos.listLanguages({
      owner,
      repo,
    });

    const totalBytes = Object.values(data).reduce<number>((acc, bytes) => acc + Number(bytes), 0);
    if (totalBytes === 0) return [];

    return Object.entries(data).map(([name, bytes]) => ({
      name,
      bytes: Number(bytes),
      percentage: Number(((Number(bytes) / totalBytes) * 100).toFixed(1)),
    }));
  } catch (error: any) {
    const status = error?.status;
    if (status === 401 || status === 403 || status === 429 || (status && status >= 500)) {
      throw error;
    }
    console.warn(`Could not fetch languages for ${owner}/${repo}:`, error?.message || error);
    return [];
  }
}

