/**
 * The site's only server-side code.
 *
 * `GET /api/activity` returns a freshly built snapshot of the account's
 * repositories and commits. Why it exists: the browser used to poll GitHub's
 * public events API directly — 60 anonymous requests an hour shared across
 * every visitor, and that feed has been lagging by days. The Worker holds a
 * token from the Secrets Store instead (binding `GITHUB_TOKEN` → secret
 * `commit-monitor`), reads the authoritative commits endpoint, and caches
 * one build on the edge so ten minutes of page loads share a single ~12
 * request sweep. The client fetches it once, when the page loads.
 *
 * Routing: wrangler.jsonc sets `run_worker_first: ["/api/*"]`, so only API
 * paths reach this script; everything else is served straight from assets.
 * Any failure answers 503 and the client keeps its bundled snapshot.
 */

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /**
   * The GitHub token, read the same way whichever form it takes:
   * - Secrets Store binding (`secrets_store_secrets` in wrangler.jsonc) →
   *   an object resolved with `.get()`;
   * - plain Worker secret (dashboard → Settings → Variables and Secrets) →
   *   a string. Wrangler never deletes dashboard secrets on deploy.
   * Neither ever reaches the browser. A missing binding throws, which the
   * fetch handler turns into a 503 the client answers with its bundled
   * snapshot.
   */
  GITHUB_TOKEN: string | { get(): Promise<string> };
};

async function readToken(env: Env): Promise<string> {
  const v = env.GITHUB_TOKEN;
  if (typeof v === "string") return v;
  if (v && typeof v.get === "function") return await v.get();
  throw new Error("GITHUB_TOKEN binding missing");
}

const OWNER = "proot411";
const FEATURED = ["OpenWatch", "CamIP", "WinToRTSP", "ms2109-d7-hdmi-led"];
/**
 * Commits made by the scheduled refresh workflow. Excluded for the same
 * reason scripts/fetch-data.mjs excludes them: the bundled snapshot hides
 * them, so the fetched view must too — otherwise loading the page would
 * suddenly add "chore(data): refresh commit snapshot" rows to the feed.
 */
const BOT_AUTHOR = "github-actions[bot]";

/** One edge-cache generation. Beyond this the next page load rebuilds. */
const TTL_MS = 10 * 60_000;
/** Any URL will do — the cache key never leaves this Worker. */
const CACHE_URL = "https://proot411-site.internal/api/activity";

type GhRepo = {
  name: string;
  description: string | null;
  language: string | null;
  topics?: string[];
  created_at: string;
  pushed_at: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  license: { spdx_id?: string | null } | null;
  html_url: string;
  default_branch: string;
  size: number;
};

type GhCommit = {
  sha: string;
  commit: {
    message?: string;
    author?: { name?: string; date?: string } | null;
    committer?: { name?: string; date?: string } | null;
  };
  html_url?: string;
};

type GhProfile = {
  login?: string;
  name?: string;
  bio?: string;
  avatar_url?: string;
  public_repos?: number;
  created_at?: string;
};

async function gh<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "proot411-site-worker",
    },
  });
  // Any failure throws: a partially built snapshot would silently *remove*
  // commits from the graph, which is worse than serving the bundled one.
  if (!res.ok) throw new Error(`GitHub responded ${res.status} for ${path}`);
  return (await res.json()) as T;
}

/** Mirrors scripts/fetch-data.mjs — same shape, so the client sees one type. */
async function buildSnapshot(token: string) {
  const repos = await gh<GhRepo[]>(`users/${OWNER}/repos?per_page=100&sort=pushed`, token);

  const commits: Record<
    string,
    { sha: string; message: string; date: string | null; author: string | null; url: string }[]
  > = {};
  // Sequential on purpose: eleven parallel calls invite GitHub's secondary
  // rate limit, and this whole sweep runs at most once per ten minutes.
  for (const r of repos) {
    const list = await gh<GhCommit[]>(`repos/${OWNER}/${r.name}/commits?per_page=100`, token);
    commits[r.name] = list
      .filter(
        (c) =>
          c.commit.author?.name !== BOT_AUTHOR && c.commit.committer?.name !== BOT_AUTHOR
      )
      .map((c) => ({
      sha: c.sha,
      message: (c.commit.message || "").split("\n")[0].slice(0, 200),
      date: c.commit.author?.date || c.commit.committer?.date || null,
      author: c.commit.author?.name || null,
      url: c.html_url || `https://github.com/${OWNER}/${r.name}/commit/${c.sha}`,
    }));
  }

  const profile = await gh<GhProfile>(`users/${OWNER}`, token);

  return {
    generatedAt: new Date().toISOString(),
    owner: {
      login: profile.login || OWNER,
      name: profile.name || OWNER,
      bio: profile.bio || "",
      avatar: profile.avatar_url || "",
      publicRepos: profile.public_repos ?? repos.length,
      createdAt: profile.created_at || null,
    },
    featured: FEATURED,
    repos: repos.map((r) => ({
      name: r.name,
      description: r.description || "",
      language: r.language || null,
      topics: r.topics || [],
      createdAt: r.created_at,
      pushedAt: r.pushed_at,
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      openIssues: r.open_issues_count || 0,
      license: r.license?.spdx_id || null,
      url: r.html_url,
      defaultBranch: r.default_branch,
      size: r.size,
      featured: FEATURED.includes(r.name),
    })),
    commits,
  };
}

function json(data: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });
}

/** The Cache API lives on globalThis in Workers; typed loosely to stay lib-independent. */
function edgeCache(): { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> } | undefined {
  return (globalThis as { caches?: { default?: unknown } }).caches?.default as
    | { match(key: string): Promise<Response | undefined>; put(key: string, res: Response): Promise<void> }
    | undefined;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    // Defensive: with run_worker_first = ["/api/*"] nothing else should land
    // here, but if it does, hand it to the static assets rather than 404.
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (pathname !== "/api/activity") return json({ error: "not found" }, 404);
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);

    const cache = edgeCache();

    // Serve a recent build without touching GitHub at all. The age check is
    // explicit rather than trusting Cache API staleness semantics.
    if (cache) {
      const hit = await cache.match(CACHE_URL);
      const generatedAt = Number(hit?.headers.get("x-generated-at") ?? 0);
      if (hit && Date.now() - generatedAt < TTL_MS) {
        const headers = new Headers(hit.headers);
        headers.set("x-cache", "HIT");
        return new Response(hit.body, { status: 200, headers });
      }
    }

    try {
      const token = await readToken(env);
      const snapshot = await buildSnapshot(token);
      const headers: Record<string, string> = {
        "cache-control": "public, max-age=600",
        "x-generated-at": String(Date.now()),
        "x-cache": "MISS",
      };
      const res = json(snapshot, 200, headers);
      if (cache) {
        // Best effort: a full or unavailable cache must not fail the response.
        try {
          await cache.put(CACHE_URL, res.clone());
        } catch {
          /* keep serving; the next request simply rebuilds */
        }
      }
      return res;
    } catch {
      // Missing binding, bad token, GitHub outage or rate limit — the client
      // falls back to the bundled snapshot, so 503 is the honest answer.
      return json({ error: "unavailable" }, 503, { "cache-control": "no-store" });
    }
  },
};
