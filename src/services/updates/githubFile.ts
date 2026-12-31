export const GITHUB_TIMEOUT_MS = 8_000;
export const GITHUB_MAX_RESPONSE_BYTES = 256 * 1024;

export class GitHubFileError extends Error {}

export interface GitHubFileDeps {
  fetch: typeof fetch;
  timeoutMs: number;
}

const defaultDeps: GitHubFileDeps = { fetch: (input, init) => fetch(input, init), timeoutMs: GITHUB_TIMEOUT_MS };

/** Downloads a JSON file, or returns null when it does not exist. Redirects are refused. */
export async function readGitHubJson(url: string, deps: GitHubFileDeps = defaultDeps): Promise<unknown> {
  let text: string;
  try {
    const res = await deps.fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: { Accept: 'application/json, text/plain', 'User-Agent': 'OpenFareScraper-Proxy' },
      signal: AbortSignal.timeout(deps.timeoutMs),
    });
    if (!res.ok) {
      await res.body?.cancel();
      if (res.status === 404) return null;
      throw new GitHubFileError(`GitHub answered HTTP ${res.status}.`);
    }
    text = await readLimited(res);
  } catch (error) {
    if (error instanceof GitHubFileError) throw error;
    if (error instanceof Error && error.name === 'TimeoutError') throw new GitHubFileError('GitHub did not answer in time.');
    throw new GitHubFileError('GitHub could not be reached.');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new GitHubFileError('GitHub returned invalid JSON.');
  }
}

async function readLimited(res: Response): Promise<string> {
  if (!res.body) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Leaving the loop by throwing also cancels the download
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > GITHUB_MAX_RESPONSE_BYTES) throw new GitHubFileError('The file on GitHub was too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
