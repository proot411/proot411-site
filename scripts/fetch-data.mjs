#!/usr/bin/env node
/**
 * Fetches real commit + repo data from the GitHub API into public/data/snapshot.json
 * Requires: gh CLI authenticated (or GITHUB_TOKEN env var).
 *
 * Run: npm run data
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OWNER = "proot411";

/** Single source of truth for the featured list — shared with src/lib/data.ts. */
const FEATURED = JSON.parse(readFileSync(new URL("../src/data/featured.json", import.meta.url), "utf8"));

/**
 * Commits made by the scheduled refresh workflow itself. They are excluded so
 * the snapshot never records its own pushes — otherwise every run sees its own
 * previous commit as new data, commits again, and the schedule rebuilds the
 * site once an hour forever.
 */
const BOT_AUTHOR = "github-actions[bot]";

function gh(path) {
  const token = process.env.GITHUB_TOKEN;
  const args = ["api", path];
  if (token) args.push("-H", `Authorization: Bearer ${token}`);
  const out = execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}

function safe(path, fallback) {
  try {
    return gh(path);
  } catch {
    return fallback;
  }
}

const repos = safe(`users/${OWNER}/repos?per_page=100&sort=pushed`, []);

const byName = Object.fromEntries(repos.map((r) => [r.name, r]));

const perRepo = {};
for (const r of repos) {
  const commits = safe(`repos/${OWNER}/${r.name}/commits?per_page=100`, []);
  perRepo[r.name] = commits
    .filter((c) => c.commit.author?.name !== BOT_AUTHOR && c.commit.committer?.name !== BOT_AUTHOR)
    .map((c) => ({
    sha: c.sha,
    message: (c.commit.message || "").split("\n")[0].slice(0, 200),
    date: c.commit.author?.date || c.commit.committer?.date || null,
    author: c.commit.author?.name || null,
    url: c.html_url,
  }));
}

const profile = safe(`users/${OWNER}`, {});

const snapshot = {
  generatedAt: new Date().toISOString(),
  owner: {
    login: profile.login || OWNER,
    name: profile.name || OWNER,
    bio: profile.bio || "",
    avatar: profile.avatar_url || "",
    publicRepos: profile.public_repos ?? repos.length,
    createdAt: profile.created_at || null,
  },
  featured: FEATURED,
  repos: repos.map((r) => ({
    name: r.name,
    description: r.description || "",
    language: r.language || null,
    topics: r.topics || [],
    createdAt: r.created_at,
    pushedAt: r.pushed_at,
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    openIssues: r.open_issues_count || 0,
    license: r.license?.spdx_id || null,
    url: r.html_url,
    defaultBranch: r.default_branch,
    size: r.size,
    featured: FEATURED.includes(r.name),
  })),
  commits: perRepo,
};

mkdirSync(resolve(ROOT, "src/data"), { recursive: true });
writeFileSync(resolve(ROOT, "src/data/snapshot.json"), JSON.stringify(snapshot, null, 2));

const total = Object.values(perRepo).reduce((n, c) => n + c.length, 0);
const days = new Set();
for (const list of Object.values(perRepo)) {
  for (const c of list) if (c.date) days.add(c.date.slice(0, 10));
}
console.log(`snapshot.json written — ${repos.length} repos, ${total} commits, ${days.size} active days`);
