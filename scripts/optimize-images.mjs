#!/usr/bin/env node
/**
 * Mirrors repo images into public/images/<repo>/ and re-encodes them to WebP
 * so the site ships ~26 MB of raw photos as a few hundred KB.
 *
 * Run: npm run images
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, statSync, readFileSync } from "node:fs";
import { dirname, join, resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OWNER = "proot411";
const OUT_ROOT = resolve(ROOT, "src/assets/images");
const MAX_W = 1600;

/** Single source of truth for the featured list — shared with src/lib/data.ts. */
const REPOS = JSON.parse(readFileSync(new URL("../src/data/featured.json", import.meta.url), "utf8"));
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
const SKIP = /(^|\/)README\.md$/i;

function gh(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 }));
}

function download(url, dest) {
  execFileSync("curl", ["-sSL", "-o", dest, url], { maxBuffer: 64 * 1024 * 1024 });
}

function reencode(src, dest, isGif) {
  if (isGif) {
    // Animated: copying beats re-encoding (IM6 flattens GIF animation).
    execFileSync("cp", [src, dest]);
    return;
  }
  const r = spawnSync("cwebp", ["-q", "82", "-resize", String(MAX_W), "0", src, "-o", dest], {
    encoding: "utf8",
  });
  if (r.status !== 0) {
    // Fallback if cwebp rejects the input: let ImageMagick write the WebP.
    execFileSync("convert", [src, "-resize", `${MAX_W}x`, "-quality", "82", dest]);
  }
}

let totalIn = 0;
let totalOut = 0;

for (const repo of REPOS) {
  const branch = gh(`repos/${OWNER}/${repo}`).default_branch;
  const tree = gh(`repos/${OWNER}/${repo}/git/trees/${branch}?recursive=1`);
  const files = tree.tree.filter(
    (t) => t.type === "blob" && IMAGE_EXT.test(t.path) && !SKIP.test(t.path)
  );

  for (const f of files) {
    const rel = f.path;
    const dest = join(OUT_ROOT, repo, rel);
    mkdirSync(dirname(dest), { recursive: true });

    const isGif = /\.gif$/i.test(rel);
    const outExt = isGif ? ".gif" : ".webp";
    const finalDest = dest.replace(IMAGE_EXT, outExt);

    const url = `https://raw.githubusercontent.com/${OWNER}/${repo}/${branch}/${rel
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;

    const tmp = join(tmpdir(), `dl-${Date.now()}-${Math.random().toString(36).slice(2)}${rel.match(IMAGE_EXT)[0]}`);
    try {
      download(url, tmp);
      const inSize = statSync(tmp).size;
      reencode(tmp, finalDest, isGif);
      const outSize = statSync(finalDest).size;
      totalIn += inSize;
      totalOut += outSize;
      const pct = ((1 - outSize / inSize) * 100).toFixed(0);
      console.log(
        `${repo}/${rel}  ${(inSize / 1024).toFixed(0)} KB -> ${(outSize / 1024).toFixed(0)} KB  (-${pct}%)`
      );
    } catch (e) {
      console.warn(`skip ${repo}/${rel}: ${e.message}`);
    } finally {
      if (existsSync(tmp)) execFileSync("rm", ["-f", tmp]);
    }
  }
}

// Profile avatar
try {
  const profile = gh(`users/${OWNER}`);
  const dest = resolve(ROOT, "src/assets/avatar.webp");
  const tmp = join(tmpdir(), `avatar-${Date.now()}.png`);
  download(`${profile.avatar_url}&v=4`, tmp);
  reencode(tmp, dest, false);
  console.log(`avatar.webp  ${(statSync(dest).size / 1024).toFixed(0)} KB`);
  execFileSync("rm", ["-f", tmp]);
} catch (e) {
  console.warn(`avatar failed: ${e.message}`);
}

// Record intrinsic dimensions so the gallery can reserve the exact aspect
// ratio of every screenshot — several are portrait phone captures and a
// fixed 16:9 frame would crop them to a sliver.
const dims = {};
const files = spawnSync("find", [OUT_ROOT, "-type", "f"], { encoding: "utf8" })
  .stdout.trim()
  .split("\n")
  .filter(Boolean);

for (const file of files) {
  const rel = file.slice(OUT_ROOT.length + 1);
  try {
    // `[0]` limits the read to the first frame — without it an animated GIF
    // emits one geometry per frame with no separator, corrupting the height.
    const out = execFileSync("identify", ["-format", "%w %h\n", `${file}[0]`], { encoding: "utf8" });
    const [w, h] = out.trim().split(/\s+/).map(Number);
    if (w && h) dims[rel] = [w, h];
  } catch {
    /* skip anything identify cannot read */
  }
}
mkdirSync(resolve(ROOT, "src/data"), { recursive: true });
writeFileSync(resolve(ROOT, "src/data/images.json"), JSON.stringify(dims, null, 2) + "\n");
console.log(`\nimage manifest: ${Object.keys(dims).length} entries -> src/data/images.json`);

console.log(`\ntotal images: ${(totalIn / 1024 / 1024).toFixed(1)} MB -> ${(totalOut / 1024 / 1024).toFixed(2)} MB`);
