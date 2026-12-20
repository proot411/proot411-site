import type { LiveCommit } from "../lib/useLiveCommits";
import { graphTone, relTime } from "../lib/data";
import { useNow } from "../lib/clock";

/** The live edge of the feed — the newest commits we know about, newest first. */
export function LiveFeed({ commits, limit = 8 }: { commits: LiveCommit[]; limit?: number }) {
  // Relative ages go stale while the tab sits open; re-read the clock each
  // minute. The first render still uses the build time so hydration matches.
  const now = useNow(60_000);
  const recent = commits.filter((c) => c.date).slice(0, limit);

  if (recent.length === 0) {
    return (
      <div className="rounded-md border border-line bg-surface p-4">
        <p className="text-sm text-fg-3">No commit data yet.</p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-line rounded-md border border-line bg-surface">
      {recent.map((c) => (
        <li key={`${c.sha}-${c.repo}`}>
          <a
            href={c.url}
            target="_blank"
            rel="noreferrer noopener"
            className="block px-4 py-3 transition-colors hover:bg-raised"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-fg-3">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${graphTone(c.repo)}`} />
                <span className="truncate">{c.repo}</span>
              </span>
              <time className="shrink-0 font-mono text-[10px] text-fg-3" dateTime={c.date || undefined}>
                {relTime(c.date, now)}
              </time>
            </div>
            <p className="mt-1 truncate text-[13px] leading-snug text-fg-2">{c.message}</p>
          </a>
        </li>
      ))}
    </ol>
  );
}
