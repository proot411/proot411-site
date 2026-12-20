import { useEffect, useState } from "react";

/**
 * One clock for the server and the browser.
 *
 * The site is prerendered at build time, so anything derived from wall-clock
 * time — the commit graph's day buckets, axis labels, "26d ago" — is rendered
 * on the server with the build timestamp. If the browser then rendered those
 * same strings with `Date.now()` on a later day, hydration would see different
 * markup and React would throw it away.
 *
 * So: the first render on both sides uses the build time (the server sets it
 * explicitly, the browser reads it back from a `<meta name="build-time">`
 * tag), and only after hydration does the browser switch to real time.
 */

let buildTime: number | null = null;

/** Called by the prerender entry so the HTML and the meta tag agree exactly. */
export function setBuildTime(t: number): void {
  buildTime = t;
}

function resolveBuildTime(): number {
  if (buildTime !== null) return buildTime;

  if (typeof document !== "undefined") {
    const raw = document.querySelector('meta[name="build-time"]')?.getAttribute("content");
    if (raw) {
      const parsed = Date.parse(raw);
      if (!Number.isNaN(parsed)) {
        buildTime = parsed;
        return buildTime;
      }
    }
  }

  // No prerender (dev server, or the tag is missing) — wall clock is fine
  // because there is no server markup to disagree with.
  buildTime = Date.now();
  return buildTime;
}

/** Time used by the first render. Identical on server and client. */
export function initialNow(): number {
  return resolveBuildTime();
}

/** The build timestamp, for writing the matching `<meta>` tag. */
export function getBuildTime(): number {
  return resolveBuildTime();
}

/**
 * The current time as React state: starts at the build time so hydration
 * matches, then advances to real time once mounted, then optionally ticks.
 *
 * @param tickMs - re-read the clock every N ms; 0 to only correct once.
 */
export function useNow(tickMs = 0): number {
  const [now, setNow] = useState(resolveBuildTime);

  useEffect(() => {
    setNow(Date.now());
    if (tickMs <= 0) return;
    const id = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(id);
  }, [tickMs]);

  return now;
}
