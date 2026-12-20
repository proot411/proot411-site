import { useEffect } from "react";
import useSWR from "swr";
import { data, type Commit, type Snapshot } from "./data";

export type LiveCommit = Commit & { repo: string };

const API = "https://api.github.com/users/proot411/events/public?per_page=100";
const STORAGE_KEY = "proot411:events";
/** staleTime — SWR's deduping window. Revalidates at most once per minute. */
const STALE_MS = 60_000;
/** Poll cadence. Well inside GitHub's unauthenticated 60 req/h budget. */
const REFRESH_MS = 120_000;

type GhEvent = {
  id: string;
  type: string;
  created_at: string;
  repo: { name: string };
  payload?: {
    ref?: string;
    commits?: { sha: string; message: string; author?: { name?: string } }[];
  };
};

/** Timestamp of the last successful API response, for the "updated Ns ago" label. */
let lastSuccessAt = 0;

function fetcher(url: string) {
  return (async () => {
    const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
    const events = (await res.json()) as GhEvent[];
    lastSuccessAt = Date.now();
    return events;
  })();
}

/**
 * Read the cross-session cache. Only ever called from an effect: reading it
 * during render would crash on the server (no `localStorage`) and would give
 * the browser a first render that disagrees with the prerendered HTML.
 */
function readCache(): GhEvent[] | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at: number; events: GhEvent[] };
    // Only trust the cached payload for a minute — beyond that it is stale but
    // still far better than an empty screen while the network catches up.
    return Date.now() - parsed.at < STALE_MS ? parsed.events : null;
  } catch {
    return null;
  }
}

function writeCache(events: GhEvent[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ at: Date.now(), events }));
  } catch {
    /* private mode / quota — the network layer is the real cache anyway */
  }
}

export function eventsToCommits(events: GhEvent[]): LiveCommit[] {
  const out: LiveCommit[] = [];
  for (const e of events) {
    if (e.type !== "PushEvent") continue;
    const repo = e.repo.name.split("/").pop() || e.repo.name;
    for (const c of e.payload?.commits || []) {
      out.push({
        sha: c.sha,
        message: (c.message || "").split("\n")[0].slice(0, 200),
        date: e.created_at,
        author: c.author?.name || null,
        url: `https://github.com/${e.repo.name}/commit/${c.sha}`,
        repo,
      });
    }
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

/** Every commit we know about: bundled snapshot, plus whatever the live feed added. */
export function mergeCommits(live: LiveCommit[]): LiveCommit[] {
  const seen = new Set<string>();
  const out: LiveCommit[] = [];

  for (const c of live) {
    if (!c.sha || seen.has(c.sha)) continue;
    seen.add(c.sha);
    out.push(c);
  }
  for (const [repo, list] of Object.entries(data.commits)) {
    for (const c of list) {
      if (seen.has(c.sha)) continue;
      seen.add(c.sha);
      out.push({ ...c, repo });
    }
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export type LiveState = {
  commits: LiveCommit[];
  /** "live" = fresh from the API, "cached" = snapshot or stale local cache. */
  status: "live" | "cached";
  updatedAt: number | null;
  refresh: () => void;
  refreshing: boolean;
};

/**
 * Live commit feed. SWR gives us request deduplication, a 60 s stale window,
 * focus/reconnect revalidation and a background poll — and falls back to the
 * bundled snapshot when GitHub rate-limits us, so the page never goes blank.
 *
 * The cross-session localStorage cache is deliberately *not* passed as
 * `fallbackData`: that would make the browser's first render differ from the
 * prerendered HTML and hydration would throw the server markup away. It is
 * seeded after mount instead.
 */
export function useLiveCommits(): LiveState {
  const { data: events, error, isValidating, mutate } = useSWR<GhEvent[]>(API, fetcher, {
    dedupingInterval: STALE_MS,
    refreshInterval: REFRESH_MS,
    revalidateOnFocus: false,
    revalidateIfStale: true,
    revalidateOnReconnect: true,
    shouldRetryOnError: false,
    onSuccess: (d) => writeCache(d),
  });

  // Seed from the previous session's cache once we're on the client. SWR
  // revalidates right after, so this only covers the gap before the response.
  useEffect(() => {
    const cached = readCache();
    if (cached && cached.length > 0) void mutate(cached, false);
    // `mutate` is stable for the lifetime of the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const live = events ? eventsToCommits(events) : [];

  return {
    commits: mergeCommits(live),
    status: !error && events && events.length > 0 ? "live" : "cached",
    updatedAt: lastSuccessAt || null,
    refresh: () => void mutate(),
    refreshing: isValidating,
  };
}

/** Snapshot-only view, used when a page renders before the live layer resolves. */
export function snapshotCommits(): LiveCommit[] {
  const out: LiveCommit[] = [];
  for (const [repo, list] of Object.entries((data as Snapshot).commits)) {
    for (const c of list) out.push({ ...c, repo });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}
