import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { LiveCommit } from "../lib/useLiveCommits";
import { REPO_ORDER, graphTone, shortDate } from "../lib/data";
import { useNow } from "../lib/clock";
import { Tooltip } from "./Tooltip";
import { Refresh } from "./icons";

type Day = {
  key: string;
  /** UTC midnight of the day, in ms. */
  time: number;
  total: number;
  byRepo: Map<string, number>;
  commits: LiveCommit[];
};

type Week = {
  /** UTC midnight of the week's Sunday. */
  start: number;
  /** Sun…Sat; null for days that haven't happened yet. */
  days: (Day | null)[];
};

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/**
 * Upper bound for the portaled tooltip's height (date + count + per-repo
 * rows + one quoted message), used to decide above-vs-below placement
 * before the element exists. A few pixels of slack either way is fine —
 * placement only flips when clearly needed.
 */
const TIP_H = 200;

/**
 * Intensity ramp, dimmest → busiest. Literal class names only — Tailwind
 * must be able to see them at build time. --g1 is the brightest lightness
 * in index.css, so it sits last: brightest day, most commits.
 */
const LEVELS = ["bg-graph-4", "bg-graph-3", "bg-graph-2", "bg-graph-1"] as const;
const EMPTY_CELL = "bg-surface border border-line";

function levelClass(total: number, max: number): string {
  if (total <= 0) return EMPTY_CELL;
  const level = Math.min(LEVELS.length - 1, Math.ceil((total / max) * LEVELS.length) - 1);
  return LEVELS[level];
}

function startOfUtcDay(t: number): number {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** UTC midnight of the Sunday that starts t's week. */
function startOfUtcWeek(t: number): number {
  const day = startOfUtcDay(t);
  return day - new Date(day).getUTCDay() * DAY_MS;
}

function dayKey(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * The hero visual: a GitHub-style contribution heatmap — one square per day,
 * Sunday-aligned week columns, brightness as commit count. The window spans
 * the account's first commit to the current week, so there are never dead
 * weeks before the history starts.
 *
 * Entrance animation ("swipe"): cells rise into place column by column via
 * `.heatmap-cell` in index.css, staggered on the `--col` variable. It is
 * pure CSS on the prerendered markup, so it runs from the very first paint —
 * no hydration wait, no JS timer — and reduced motion gets the finished grid
 * immediately.
 */
export function CommitHeatmap({
  commits,
  status,
  offline,
  updatedAt,
  refreshing,
  onRefresh,
}: {
  commits: LiveCommit[];
  status: "fetched" | "snapshot";
  offline: boolean;
  updatedAt: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const now = useNow(15_000);
  // The hovered cell plus its viewport rect: the tooltip is portaled to
  // <body> and positioned from these numbers, because any ancestor with
  // overflow-x (the mobile scroll wrapper) would clip an absolutely
  // positioned child that pokes outside it.
  const [hover, setHover] = useState<{
    w: number;
    d: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Scrolling or resizing moves the cell under a fixed-position tooltip —
  // drop it rather than leave it pointing at empty space.
  useEffect(() => {
    if (!hover) return;
    const clear = () => setHover(null);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [hover]);

  const grid = useMemo(() => {
    const dated = commits.filter((c) => c.date);

    let min = Infinity;
    for (const c of dated) min = Math.min(min, new Date(c.date!).getTime());
    // No dated commits at all: fall back to the current week so the layout
    // still renders (and the status line stays visible) instead of vanishing.
    const firstDay = startOfUtcDay(isFinite(min) ? min : now);
    const today = startOfUtcDay(now);

    const map = new Map<string, Day>();
    for (let t = firstDay; t <= today; t += DAY_MS) {
      const key = dayKey(t);
      map.set(key, { key, time: t, total: 0, byRepo: new Map(), commits: [] });
    }
    for (const c of dated) {
      const bucket = map.get(dayKey(new Date(c.date!).getTime()));
      if (!bucket) continue;
      bucket.total += 1;
      bucket.byRepo.set(c.repo, (bucket.byRepo.get(c.repo) || 0) + 1);
      bucket.commits.push(c);
    }

    const weeks: Week[] = [];
    for (let t = startOfUtcWeek(firstDay); t <= startOfUtcWeek(today); t += WEEK_MS) {
      const days: (Day | null)[] = [];
      for (let i = 0; i < 7; i++) {
        const time = t + i * DAY_MS;
        days.push(time > today ? null : map.get(dayKey(time)) ?? null);
      }
      weeks.push({ start: t, days });
    }

    let max = 1;
    let total = 0;
    let activeDays = 0;
    const repoTotals = new Map<string, number>();
    for (const d of map.values()) {
      if (d.total > max) max = d.total;
      if (d.total > 0) activeDays += 1;
      total += d.total;
      for (const [repo, n] of d.byRepo) repoTotals.set(repo, (repoTotals.get(repo) ?? 0) + n);
    }

    return { weeks, max, total, activeDays, today, repoTotals };
  }, [commits, now]);

  /** Month labels sit above the week whose Saturday lands in a new month. */
  const months = useMemo(() => {
    const out: { index: number; label: string }[] = [];
    let last = -Infinity;
    grid.weeks.forEach((w, i) => {
      const saturday = w.start + 6 * DAY_MS;
      const month = new Date(saturday).getUTCMonth();
      const prev = i > 0 ? new Date(grid.weeks[i - 1].start + 6 * DAY_MS).getUTCMonth() : -1;
      // Skip labels closer than two weeks to the previous one — a month that
      // starts mid-week right after another (Sept → Oct here) would print
      // "SEPT 2026" and "OCT 2026" on top of each other.
      if (month !== prev && i - last >= 2) {
        out.push({
          index: i,
          label: new Date(saturday).toLocaleDateString("en-GB", {
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }),
        });
        last = i;
      }
    });
    return out;
  }, [grid.weeks]);

  // Featured repos first, then anything the fetched snapshot knows about that
  // the bundled one doesn't (a repo created after the last build).
  const legend = useMemo(() => {
    const present = new Set(grid.repoTotals.keys());
    return [
      ...REPO_ORDER.filter((r) => present.has(r)),
      ...[...present].filter((r) => !REPO_ORDER.includes(r)),
    ];
  }, [grid.repoTotals]);

  const active = hover ? grid.weeks[hover.w]?.days[hover.d] : null;
  const weekCount = grid.weeks.length;

  // Fixed position for the portaled tooltip: below the cell when there is
  // room, flipped above when it would run off the bottom, clamped inside
  // the viewport horizontally. Computed only while hovering — never during
  // SSR or the hydration render — so `window` is always safe to touch.
  let tip: { left: number; top?: number; bottom?: number } | null = null;
  if (hover && active) {
    const half = 112; // half of w-56
    const belowTop = hover.y + hover.height + 8;
    const showBelow = belowTop + TIP_H <= window.innerHeight - 8;
    const left = Math.min(
      Math.max(hover.x + hover.width / 2, half + 8),
      window.innerWidth - half - 8
    );
    tip = showBelow
      ? { left, top: belowTop }
      : { left, bottom: window.innerHeight - hover.y + 8 };
  }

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
              <span className="font-medium text-fg">{grid.total}</span> commits across{" "}
              <span className="font-medium text-fg">{grid.activeDays}</span> active days ·{" "}
              <span className="font-medium text-fg">{legend.length}</span> repositories
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-fg-3">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  status === "fetched" ? "bg-graph-1" : "bg-fg-3"
                }`}
                aria-hidden="true"
              />
              {refreshing
                ? updatedAt
                  ? "refetching…"
                  : "fetching…"
                : status === "fetched"
                  ? updatedAt
                    ? `fetched ${relLabel(now, updatedAt)}`
                    : "fetched"
                  : offline
                    ? "bundled snapshot · offline"
                    : "bundled snapshot"}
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

        {/* --- grid + side panel --- */}
        <div className="mt-8 flex flex-wrap items-start gap-x-12 gap-y-8">
          <div className="overflow-x-auto pb-1">
            <div className="heatmap relative">
              {/* month labels, offset past the weekday column */}
              <div
                className="relative mb-1.5 h-4"
                style={{ paddingLeft: "calc(var(--wd) + var(--gap))" }}
              >
                {months.map((m) => (
                  <span
                    key={`${m.label}-${m.index}`}
                    className="absolute top-0 font-mono text-[10px] uppercase tracking-widest text-fg-3"
                    style={{
                      left: `calc(var(--wd) + var(--gap) + ${m.index} * (var(--cell) + var(--gap)))`,
                    }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>

              <div className="flex" style={{ gap: "var(--gap)" }}>
                {/* weekday column — Mon/Wed/Fri only, like GitHub */}
                <div
                  className="grid font-mono text-[10px] uppercase tracking-wider text-fg-3"
                  style={{
                    gridTemplateRows: "repeat(7, var(--cell))",
                    rowGap: "var(--gap)",
                    width: "var(--wd)",
                  }}
                  aria-hidden="true"
                >
                  {["", "Mon", "", "Wed", "", "Fri", ""].map((label, i) => (
                    <span key={i} className="flex items-center justify-end leading-none">
                      {label}
                    </span>
                  ))}
                </div>

                {/* the cells: one grid, auto-flowing column by column */}
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `repeat(${weekCount}, var(--cell))`,
                    gridTemplateRows: "repeat(7, var(--cell))",
                    gridAutoFlow: "column",
                    gap: "var(--gap)",
                  }}
                  onMouseLeave={() => setHover(null)}
                >
                  {grid.weeks.map((week, wi) =>
                    week.days.map((day, di) => {
                      const dimmed = hover !== null && !(hover.w === wi && hover.d === di);
                      const cellStyle = { "--col": String(wi) } as CSSProperties;

                      // Beyond today: same empty square, but not a claim about
                      // a day that hasn't happened — so no label, no hover.
                      if (!day) {
                        return (
                          <div
                            key={`future-${wi}-${di}`}
                            aria-hidden="true"
                            className={`heatmap-cell relative rounded-[2px] ${EMPTY_CELL} transition-opacity duration-150 ${
                              dimmed ? "opacity-45" : ""
                            }`}
                            style={cellStyle}
                          />
                        );
                      }

                      const isToday = day.time === grid.today;
                      const record = (el: HTMLDivElement) => {
                        const r = el.getBoundingClientRect();
                        setHover({
                          w: wi,
                          d: di,
                          x: r.x,
                          y: r.y,
                          width: r.width,
                          height: r.height,
                        });
                      };
                      return (
                        <div
                          key={day.key}
                          tabIndex={-1}
                          aria-label={`${shortDate(new Date(day.time).toISOString())}: ${day.total} commit${day.total === 1 ? "" : "s"}`}
                          onMouseEnter={(e) => record(e.currentTarget)}
                          onFocus={(e) => record(e.currentTarget)}
                          className={`heatmap-cell relative cursor-default rounded-[2px] transition-opacity duration-150 ${
                            levelClass(day.total, grid.max)
                          } ${isToday ? "ring-1 ring-fg-3" : ""} ${
                            dimmed ? "opacity-45" : ""
                          }`}
                          style={cellStyle}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* --- side panel: intensity ramp + per-repo totals --- */}
          <div className="min-w-[240px] flex-1">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-fg-3">
              <span>Less</span>
              <span className={`h-3 w-3 rounded-[2px] ${EMPTY_CELL}`} aria-hidden="true" />
              {LEVELS.map((lvl) => (
                <span key={lvl} className={`h-3 w-3 rounded-[2px] ${lvl}`} aria-hidden="true" />
              ))}
              <span>More</span>
            </div>

            <h3 className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
              By repository
            </h3>
            <ul className="mt-3 grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
              {legend.map((repo) => (
                <li
                  key={repo}
                  className="flex items-center justify-between gap-3 font-mono text-[11px] text-fg-3"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-sm ${graphTone(repo)}`} />
                    <span className="truncate">{repo}</span>
                  </span>
                  <span className="tabular-nums">{grid.repoTotals.get(repo) ?? 0}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Tooltip lives in a portal on <body>: the mobile scroll wrapper
            (overflow-x-auto) forces overflow-y to clip as well, which would
            chop an absolutely positioned tooltip down to a sliver. Fixed
            positioning also keeps it clear of every ancestor's stacking. */}
        {tip && active &&
          createPortal(
            <div
              className="pointer-events-none fixed z-50 w-56 rounded-md border border-line-strong bg-raised p-3 shadow-lg"
              style={{
                left: tip.left,
                top: tip.top,
                bottom: tip.bottom,
                transform: "translateX(-50%)",
              }}
            >
              <div className="font-mono text-[11px] uppercase tracking-widest text-fg-3">
                {shortDate(new Date(active.time).toISOString())}
              </div>
              <div className="mt-1 text-sm font-medium text-fg">
                {active.total} commit{active.total === 1 ? "" : "s"}
              </div>
              <ul className="mt-2 space-y-1">
                {[...active.byRepo.entries()].map(([repo, n]) => (
                  <li key={repo} className="flex items-center justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-fg-2">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${graphTone(repo)}`} />
                      <span className="truncate">{repo}</span>
                    </span>
                    <span className="font-mono text-fg-3">{n}</span>
                  </li>
                ))}
              </ul>
              {active.commits[0] && (
                <p className="mt-2 border-t border-line pt-2 text-xs leading-snug text-fg-3">
                  <span className="line-clamp-2">“{active.commits[0].message}”</span>
                </p>
              )}
            </div>,
            document.body
          )}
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
