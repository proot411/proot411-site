import useSWR from "swr";
import { data, type Commit, type Snapshot } from "./data";

export type LiveCommit = Commit & { repo: string };

/**
 * The page's data source is `GET /api/activity` — a Cloudflare Worker that
 * builds a fresh snapshot with the token from the Secrets Store and caches
 * one build on the edge for ten minutes. It is fetched **once, when the page
 * loads**: no polling, no "live" claim, and no anonymous GitHub API budget
 * spent per visitor. If the endpoint is unreachable, the bundled build-time
 * snapshot covers every render — the site has never needed localStorage.
 */
const API = "/api/activity";
/** SWR dedupe window — a reload inside a minute reuses the in-flight response. */
const DEDUPE_MS = 60_000;

/** Timestamp of the last successful fetch, for the "fetched Ns ago" label. */
let lastSuccessAt = 0;

async function fetcher(url: string): Promise<Snapshot> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`activity endpoint responded ${res.status}`);
  const snap = (await res.json()) as Snapshot;
  if (!snap || typeof snap !== "object" || !snap.commits || !Array.isArray(snap.repos)) {
    throw new Error("malformed activity payload");
  }
  lastSuccessAt = Date.now();
  return snap;
}

function flatten(snap: Snapshot): LiveCommit[] {
  const out: LiveCommit[] = [];
  for (const [repo, list] of Object.entries(snap.commits)) {
    for (const c of list) out.push({ ...c, repo });
  }
  return out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export type LiveState = {
  commits: LiveCommit[];
  /** "fetched" = fresh from /api/activity; "snapshot" = bundled build data. */
  status: "fetched" | "snapshot";
  /** The endpoint answered with an error — the snapshot is all there is. */
  offline: boolean;
  updatedAt: number | null;
  refresh: () => void;
  refreshing: boolean;
};

/**
 * Commit data for the graph, feed and project pages.
 *
 * The first render always uses the bundled snapshot — the same data the
 * prerenderer wrote into the static HTML — so hydration matches exactly; the
 * fetched copy swaps in after mount. There is deliberately no localStorage
 * seeding: anything read from storage during the first render would disagree
 * with the server's markup.
 */
export function useLiveCommits(): LiveState {
  const { data: fresh, error, isValidating, mutate } = useSWR<Snapshot>(API, fetcher, {
    dedupingInterval: DEDUPE_MS,
    refreshInterval: 0, // fetch on load only — nothing polls
    revalidateOnFocus: false,
    revalidateIfStale: true,
    revalidateOnReconnect: true,
    shouldRetryOnError: false,
  });

  const commits = fresh ? flatten(fresh) : flatten(data);

  return {
    commits,
    status: fresh ? "fetched" : "snapshot",
    offline: Boolean(error),
    updatedAt: fresh ? lastSuccessAt : null,
    refresh: () => void mutate(),
    refreshing: isValidating,
  };
}
