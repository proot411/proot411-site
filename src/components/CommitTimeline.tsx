import { useEffect, useMemo, useRef, useState } from "react";
import type { LiveCommit } from "../lib/useLiveCommits";
import { REPO_ORDER, graphTone, shortDate } from "../lib/data";
import { Tooltip } from "./Tooltip";
import { Refresh } from "./icons";

type Day = {
  key: string;
  date: Date;
  total: number;
  byRepo: Map<string, number>;
  commits: LiveCommit[];
};

const DAY_MS = 86_400_000;
const CHART_H = 208;

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function startOfUtcDay(t: number) {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * The hero visual: one bar per day, stacked by repository, spanning the
 * account's entire life so the axis never shows dead weeks before the first
 * commit. The right edge is always today.
 */
export function CommitTimeline({
  commits,
  status,
  updatedAt,
  refreshing,
  onRefresh,
}: {
  commits: LiveCommit[];
  status: "live" | "cached";
  updatedAt: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const wrapRef = useRef<HTMLDivElement>(null);

  // Tick so the "updated Ns ago" label and the live edge stay honest.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const days = useMemo<Day[]>(() => {
    const dated = commits.filter((c) => c.date);
    if (dated.length === 0) return [];

    let min = Infinity;
    for (const c of dated) min = Math.min(min, new Date(c.date!).getTime());

    const start = startOfUtcDay(min);
    const end = startOfUtcDay(now);
    const map = new Map<string, Day>();

    for (let t = start; t <= end; t += DAY_MS) {
      const d = new Date(t);
      map.set(dayKey(d), { key: dayKey(d), date: d, total: 0, byRepo: new Map(), commits: [] });
    }
    for (const c of dated) {
      const d = new Date(c.date!);
      const bucket = map.get(dayKey(d));
      if (!bucket) continue;
      bucket.total += 1;
      bucket.byRepo.set(c.repo, (bucket.byRepo.get(c.repo) || 0) + 1);
      bucket.commits.push(c);
    }
    return [...map.values()];
  }, [commits, now]);

  const max = Math.max(1, ...days.map((d) => d.total));

  const months = useMemo(() => {
    const seen = new Set<string>();
    const out: { key: string; index: number; label: string }[] = [];
    days.forEach((d, i) => {
      const k = `${d.date.getUTCFullYear()}-${d.date.getUTCMonth()}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({
        key: k,
        index: i,
        label: d.date.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }),
      });
    });
    return out;
  }, [days]);

  const legend = useMemo(() => {
    const present = new Set(days.flatMap((d) => [...d.byRepo.keys()]));
    return REPO_ORDER.filter((r) => present.has(r));
  }, [days]);

  if (days.length === 0) return null;

  const active = hover !== null ? days[hover] : null;
  const total = days.reduce((n, d) => n + d.total, 0);
  const edgeLabel = new Date(now).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });

  return (
    <section id="activity" className="border-y border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-10">
        {/* --- header row --- */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
              Commit activity
            </h2>
            <p className="mt-2 text-sm text-fg-2">
              <span className="font-medium text-fg">{total}</span> commits across{" "}
              <span className="font-medium text-fg">{days.length}</span> days ·{" "}
              <span className="font-medium text-fg">{legend.length}</span> repositories
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-fg-3">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status === "live" ? "bg-graph-1" : "bg-fg-3"
                }`}
                aria-hidden="true"
              />
              {refreshing
                ? "refreshing…"
                : status === "live"
                  ? updatedAt
                    ? `live · updated ${relLabel(now, updatedAt)}`
                    : "live"
                  : "cached snapshot"}
            </span>
            <Tooltip label="Refresh commit data">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh commit data"
                aria-busy={refreshing}
                className="flex h-7 w-7 items-center justify-center rounded border border-line text-fg-3 transition-colors hover:border-line-strong hover:text-fg disabled:cursor-wait disabled:border-line-strong disabled:text-fg-2"
              >
                <Refresh className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* --- chart --- */}
        <div ref={wrapRef} className="relative mt-8 overflow-x-auto pb-1">
          <div className="relative min-w-[680px]">
            <div
              className="flex items-end gap-[2px]"
              style={{ height: CHART_H }}
              onMouseLeave={() => setHover(null)}
            >
              {days.map((day, i) => {
                const barH = day.total === 0 ? 0 : Math.max(3, (day.total / max) * CHART_H);
                let offset = 0;
                const segments: { repo: string; h: number; bottom: number }[] = [];

                for (const repo of REPO_ORDER) {
                  const n = day.byRepo.get(repo) || 0;
                  if (!n) continue;
                  const h = (n / max) * CHART_H;
                  segments.push({ repo, h, bottom: offset });
                  offset += h;
                }

                const edge = i < 3 ? "left-0 translate-x-0" : i > days.length - 4 ? "right-0 translate-x-0" : "left-1/2 -translate-x-1/2";

                return (
                  <div
                    key={day.key}
                    className="relative h-full flex-1 min-w-[4px] cursor-default"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    tabIndex={-1}
                    aria-label={`${shortDate(day.date.toISOString())}: ${day.total} commits`}
                  >
                    {day.total > 0 && (
                      <div
                        className={`absolute inset-x-0 transition-opacity duration-150 ${
                          hover === null || hover === i ? "opacity-100" : "opacity-45"
                        }`}
                        style={{ bottom: 0, height: barH }}
                      >
                        {segments.map((s) => (
                          <div
                            key={s.repo}
                            className={`absolute inset-x-0 ${graphTone(s.repo)}`}
                            style={{ bottom: s.bottom, height: Math.max(2, s.h - 1) }}
                          />
                        ))}
                      </div>
                    )}

                    {/* today marker */}
                    {i === days.length - 1 && (
                      <div className="absolute inset-x-0 bottom-0 top-0 border-x border-dashed border-line-strong" />
                    )}

                    {active && hover === i && (
                      <div
                        className={`absolute z-30 mb-2 w-56 rounded-md border border-line-strong bg-raised p-3 shadow-lg ${edge}`}
                        style={{ bottom: barH + 8 }}
                      >
                        <div className="font-mono text-[11px] uppercase tracking-widest text-fg-3">
                          {shortDate(day.date.toISOString())}
                        </div>
                        <div className="mt-1 text-sm font-medium text-fg">
                          {day.total} commit{day.total === 1 ? "" : "s"}
                        </div>
                        <ul className="mt-2 space-y-1">
                          {[...day.byRepo.entries()].map(([repo, n]) => (
                            <li key={repo} className="flex items-center justify-between gap-3 text-xs">
                              <span className="flex items-center gap-2 truncate text-fg-2">
                                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${graphTone(repo)}`} />
                                <span className="truncate">{repo}</span>
                              </span>
                              <span className="font-mono text-fg-3">{n}</span>
                            </li>
                          ))}
                        </ul>
                        {day.commits[0] && (
                          <p className="mt-2 border-t border-line pt-2 text-xs leading-snug text-fg-3">
                            <span className="line-clamp-2">“{day.commits[0].message}”</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* baseline */}
            <div className="h-px w-full bg-line" />

            {/* month axis */}
            <div className="relative mt-2 h-4">
              {months.map((m) => (
                <span
                  key={m.key}
                  className="absolute font-mono text-[10px] uppercase tracking-widest text-fg-3"
                  style={{ left: `${(m.index / days.length) * 100}%` }}
                >
                  {m.label}
                </span>
              ))}
              <span className="absolute right-0 font-mono text-[10px] uppercase tracking-widest text-fg-3">
                today · {edgeLabel}
              </span>
            </div>
          </div>
        </div>

        {/* --- legend --- */}
        <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          {legend.map((repo) => (
            <li key={repo} className="flex items-center gap-2 font-mono text-[11px] text-fg-3">
              <span className={`h-2 w-2 rounded-sm ${graphTone(repo)}`} />
              {repo}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function relLabel(now: number, updatedAt: number) {
  const s = Math.max(0, Math.round((now - updatedAt) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}
