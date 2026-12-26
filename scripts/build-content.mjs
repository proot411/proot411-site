#!/usr/bin/env node
/**
 * Downloads the raw research content (README, AGENTS.md, docs/) for each
 * featured repo into content/<repo>/ so the site renders the real thing.
 *
 * Run: npm run content
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OWNER = "proot411";
const CONTENT = resolve(ROOT, "content");

/** Single source of truth for the featured list — shared with src/lib/data.ts. */
const REPOS = JSON.parse(readFileSync(new URL("../src/data/featured.json", import.meta.url), "utf8"));

function gh(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
}

function writeFile(base, path, content) {
  const dest = join(base, path);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, content);
  return dest;
}

function fetchFile(repo, path) {
  let meta;
  try {
    meta = gh(`repos/${OWNER}/${repo}/contents/${path}`);
  } catch {
    return null; // 404 — most repos have no AGENTS.md, and that is fine.
  }
  if (Array.isArray(meta)) return null;
  return Buffer.from(meta.content, "base64").toString("utf8");
}

function fetchDir(repo, path) {
  let entries;
  try {
    entries = gh(`repos/${OWNER}/${repo}/contents/${path}`);
  } catch {
    return [];
  }
  return Array.isArray(entries) ? entries.filter((e) => e.type === "file") : [];
}

for (const repo of REPOS) {
  const base = join(CONTENT, repo);
  if (existsSync(base)) rmSync(base, { recursive: true, force: true });
  mkdirSync(base, { recursive: true });

  const readme = fetchFile(repo, "README.md");
  if (readme) writeFile(base, "README.md", readme);

  const agents = fetchFile(repo, "AGENTS.md");
  if (agents) writeFile(base, "AGENTS.md", agents);

  const docs = fetchDir(repo, "docs");
  for (const d of docs) {
    if (!/\.md$/i.test(d.name)) continue;
    const body = fetchFile(repo, `docs/${d.name}`);
    if (body) writeFile(base, `docs/${d.name}`, body);
  }

  const n = docs.filter((d) => /\.md$/i.test(d.name)).length;
  console.log(
    `${repo}: README.md${agents ? " + AGENTS.md" : ""}${n ? ` + ${n} docs/*.md` : ""}`
  );
}

console.log(`\ncontent/ written to ${CONTENT}`);
