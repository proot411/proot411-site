import { useEffect } from "react";
import useSWR from "swr";
import { data, type Commit, type Snapshot } from "./data";

export type LiveCommit = Commit & { repo: string };

const API = "https://api.github.com/users/proot411/events/public?per_page=100";
const STORAGE_KEY = "proot411:events";
const RESOLVED_KEY = "proot411:resolved-pushes";
/** staleTime — SWR's deduping window. Revalidates at most once per minute. */
const STALE_MS = 60_000;
/**
 * Poll cadence. GitHub allows 60 unauthenticated requests an hour, shared
 * between this poll and the compare calls below — three minutes leaves
 * ~40/hour for resolving pushes, which is far more than the account produces.
 */
const REFRESH_MS = 180_000;
/** Never spend more than this many compare calls on a single refresh. */
const MAX_RESOLVE_PER_REFRESH = 5;

type GhEvent = {
  id: string;
  type: string;
  created_at: string;
  repo: { name: string };
  payload?: {
    ref?: string;
    /** Since ~2025 GitHub omits these from public events and sends SHAs. */
    head?: string;
    before?: string;
    push_id?: number;
    commits?: { sha: string; message: string; author?: { name?: string } }[];
  };
};

/** Timestamp of the last successful API response, for the "updated Ns ago" label. */
let lastSuccessAt = 0;

/**
 * Commit SHAs the bundled snapshot already knows about. A push whose tip is
 * here needs no compare call — this is what keeps a reload from re-spending
 * API budget on pushes we already resolved.
 */
const knownShas = new Set<string>();
for (const list of Object.values(data.commits)) for (const c of list) knownShas.add(c.sha);

function readResolvedPushes(): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(RESOLVED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeResolvedPushes(set: Set<string>) {
  try {
    // Bounded: the events feed only ever holds ~100 entries.
    localStorage.setItem(RESOLVED_KEY, JSON.stringify([...set].slice(-200)));
  } catch {
    /* quota/private mode — worst case we re-resolve on the next load */
  }
}

/**
 * GitHub's public events payload no longer includes the commits a push made —
 * only the tip (`head`) and the previous tip (`before`). Resolve the range
 * through the compare API so the live layer actually has something to show.
 *
 * Each push is resolved at most once: SHAs already in the snapshot are skipped,
 * and everything else is remembered in localStorage so a reload costs nothing.
 * Failures are left unpopulated and simply fall back to the snapshot.
 */
async function resolvePushCommits(events: GhEvent[]): Promise<void> {
  if (typeof fetch === "undefined") return;

  const resolved = readResolvedPushes();
  const pending = events.filter((e) => {
    if (e.type !== "PushEvent") return false;
    const p = e.payload;
    if (!p || p.commits || !p.head || !p.before) return false;
    if (knownShas.has(p.head)) return false;
    if (p.push_id !== undefined && resolved.has(String(p.push_id))) return false;
    return true;
  });

  if (pending.length === 0) return;

  await Promise.all(
    pending.slice(0, MAX_RESOLVE_PER_REFRESH).map(async (e) => {
      const p = e.payload!;
      // An all-zero `before` means the ref was created here; there is no range
      // to compare, and nothing to remember either.
      if (/^0+$/.test(p.before!)) return;

      try {
        const url = `https://api.github.com/repos/${e.repo.name}/compare/${p.before}...${p.head}`;
        const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
        // Only remember a push once it resolved. Marking it before the request
        // would let one rate-limit response drop those commits for good.
        if (!res.ok) return;
        const cmp = (await res.json()) as {
          commits?: { sha: string; commit?: { message?: string; author?: { name?: string } } }[];
        };
        if (Array.isArray(cmp.commits)) {
          p.commits = cmp.commits.map((c) => ({
            sha: c.sha,
            message: c.commit?.message ?? "",
            author: { name: c.commit?.author?.name },
          }));
        }
        if (p.push_id !== undefined) resolved.add(String(p.push_id));
      } catch {
        /* offline — leave it; mergeCommits falls back to the snapshot */
      }
    })
  );

  writeResolvedPushes(resolved);
}

function fetcher(url: string) {
  return (async () => {
    const res = await fetch(url, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub responded ${res.status}`);
    const events = (await res.json()) as GhEvent[];
    await resolvePushCommits(events);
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
