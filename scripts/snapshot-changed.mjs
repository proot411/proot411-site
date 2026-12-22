#!/usr/bin/env node
/**
 * Reports whether src/data/snapshot.json differs from the committed version
 * in any way that matters. Used by the refresh workflow to decide whether a
 * commit (and therefore a site rebuild) is warranted.
 *
 * `generatedAt` is deliberately excluded: it moves on every single run, so
 * including it would push a commit — and trigger a Cloudflare build — once an
 * hour even when nothing about the data changed.
 *
 * Sets `changed=true|false` on $GITHUB_OUTPUT when running in Actions.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REL = "src/data/snapshot.json";

/** Parse → drop volatile fields → re-stringify, so formatting never matters. */
function normalize(raw) {
  const snapshot = JSON.parse(raw);
  delete snapshot.generatedAt;
  return JSON.stringify(snapshot);
}

let head;
try {
  head = execFileSync("git", ["show", `HEAD:${REL}`], { cwd: ROOT, encoding: "utf8" });
} catch {
  head = null; // file is new — always worth committing
}

const worktree = readFileSync(resolve(ROOT, REL), "utf8");
const changed = head === null || normalize(head) !== normalize(worktree);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

console.log(
  changed
    ? "snapshot data changed — commit and rebuild warranted"
    : "snapshot data unchanged (only generatedAt moved) — nothing to do"
);
