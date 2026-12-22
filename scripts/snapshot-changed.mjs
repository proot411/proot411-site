#!/usr/bin/env node
/**
 * Reports whether src/data/snapshot.json differs from the committed version
 * in any way that matters. Used by the refresh workflow to decide whether a
 * commit (and therefore a site rebuild) is warranted.
 *
 * Volatile fields are excluded on purpose. `generatedAt` moves on every run,
 * and the workflow's own push moves `pushedAt`/`size` — committing on any of
 * them would rebuild the site once an hour forever with no new data.
 * A genuine push always changes the commit list, which is compared in full.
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
  // The workflow's own push moves these on proot411-site every run, even when
  // no real work happened. A genuine push always changes the commit list too,
  // so nothing worth rebuilding is lost by ignoring them here.
  for (const repo of snapshot.repos ?? []) {
    delete repo.pushedAt;
    delete repo.size;
  }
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
