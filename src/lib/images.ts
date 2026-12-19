/**
 * Image manifest.
 *
 * Vite hashes every file under src/assets/images at build time, so this glob
 * turns the on-disk layout into a lookup table keyed by path *without*
 * extension — READMEs reference the original `foo.png` while the bundle only
 * contains `foo.webp`, and matching on the stem makes that transparent.
 */
const modules = import.meta.glob("../assets/images/**/*", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

import dimsJson from "../data/images.json";

// Intrinsic pixel dimensions of every bundled screenshot, written by
// `npm run images`. Several are portrait phone captures, so any frame that
// assumed 16:9 would have cropped them to a sliver.
const dims = dimsJson as unknown as Record<string, [number, number]>;

type Entry = { key: string; stem: string; base: string; url: string };

const entries: Entry[] = Object.entries(modules).map(([path, url]) => {
  const key = path.replace("../assets/images/", "");
  const stem = key.replace(/\.[a-z0-9]+$/i, "");
  return { key, stem, base: stem.split("/").pop() || stem, url };
});

const byStem = new Map<string, string>();
for (const e of entries) {
  if (!byStem.has(e.stem)) byStem.set(e.stem, e.url);
}

/**
 * Resolve an image path from a README to a bundled asset URL.
 * Absolute http(s) URLs and data URIs pass through untouched.
 */
export function resolveImage(repo: string, src: string): string | null {
  return imageInfo(repo, src)?.url ?? null;
}

/**
 * Resolve an image and its intrinsic size in one pass, so a README figure can
 * reserve its real box before the bytes arrive (no layout shift on load).
 */
export function imageInfo(
  repo: string,
  src: string
): { url: string; width: number; height: number } | null {
  if (!src) return null;
  if (/^(https?:)?\/\//i.test(src) || src.startsWith("data:") || src.startsWith("blob:")) {
    return { url: src, width: 0, height: 0 };
  }

  const clean = src.replace(/^\.?\//, "").split("?")[0].split("#")[0];
  const stem = clean.replace(/\.[a-z0-9]+$/i, "");

  let hit: string | null = null;
  for (const candidate of [`${repo}/${stem}`, stem]) {
    const found = byStem.get(candidate);
    if (found) {
      hit = found;
      break;
    }
  }

  // Last resort: match on basename, in case a README uses a different prefix.
  if (!hit) {
    const base = stem.split("/").pop() || stem;
    const fallback = entries.find((e) => e.base === base);
    hit = fallback ? fallback.url : null;
  }

  if (!hit) return null;
  const dim = dimensionsFor(repo, clean);
  return { url: hit, width: dim?.[0] ?? 0, height: dim?.[1] ?? 0 };
}

/** All images belonging to a repo, in on-disk order, deduplicated by asset. */
export function imagesFor(repo: string): { key: string; url: string }[] {
  const prefix = `${repo}/`;
  const seen = new Set<string>();
  const out: { key: string; url: string }[] = [];

  for (const e of entries) {
    if (!e.key.startsWith(prefix) || seen.has(e.url)) continue;
    seen.add(e.url);
    out.push({ key: e.key.slice(prefix.length), url: e.url });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Intrinsic width/height of a screenshot, used to reserve the exact box the
 * image will occupy so nothing shifts or gets cropped while it loads.
 */
export function dimensionsFor(repo: string, key: string): [number, number] | null {
  for (const candidate of [`${repo}/${key}`, key]) {
    const hit = dims[candidate];
    if (hit) return hit;
  }
  const base = (key.split("/").pop() || key).replace(/\.[a-z0-9]+$/i, "");
  const match = Object.entries(dims).find(([k]) => (k.split("/").pop() || "").replace(/\.[a-z0-9]+$/i, "") === base);
  return match ? match[1] : null;
}
