import snapshot from "../data/snapshot.json";
import featured from "../data/featured.json";

export type Commit = {
  sha: string;
  message: string;
  date: string | null;
  author: string | null;
  url: string;
};

export type Repo = {
  name: string;
  description: string;
  language: string | null;
  topics: string[];
  createdAt: string;
  pushedAt: string;
  stars: number;
  forks: number;
  openIssues: number;
  license: string | null;
  url: string;
  defaultBranch: string;
  size: number;
  featured: boolean;
};

export type Snapshot = {
  generatedAt: string;
  owner: {
    login: string;
    name: string;
    bio: string;
    avatar: string;
    publicRepos: number;
    createdAt: string | null;
  };
  featured: string[];
  repos: Repo[];
  commits: Record<string, Commit[]>;
};

export const data = snapshot as unknown as Snapshot;

/** Featured repos, in order — each gets a full evidence row on the home page.
 *  Also read by scripts/{fetch-data,prerender,build-content,optimize-images}.mjs. */
export const FEATURED_ORDER: string[] = featured;

export function repoMeta(name: string): Repo | undefined {
  return data.repos.find((r) => r.name === name);
}

export function allCommits(): Commit[] {
  return Object.entries(data.commits).flatMap(([repo, list]) =>
    list.map((c) => ({ ...c, repo }))
  ) as (Commit & { repo: string })[];
}

/** Every commit flattened with its repo, newest first. */
export function commitsWithRepo(): (Commit & { repo: string })[] {
  const out: (Commit & { repo: string })[] = [];
  for (const [repo, list] of Object.entries(data.commits)) {
    for (const c of list) out.push({ ...c, repo });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export function activeDays(): number {
  const set = new Set<string>();
  for (const list of Object.values(data.commits)) {
    for (const c of list) if (c.date) set.add(c.date.slice(0, 10));
  }
  return set.size;
}

export function totalCommits(): number {
  return Object.values(data.commits).reduce((n, l) => n + l.length, 0);
}

/**
 * Dates are pinned to UTC. The server renders in UTC and a visitor's browser
 * may not be, so without an explicit zone the same timestamp would format to
 * two different days and hydration would discard the server's markup.
 * Commit history is UTC by definition anyway, so this also matches the graph.
 */
export function shortDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Relative age. `now` is threaded in rather than read from the clock so the
 * server and the browser's first render agree — see `src/lib/clock.ts`.
 */
export function relTime(iso: string | null, now: number): string {
  if (!iso) return "—";
  const diff = now - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}
