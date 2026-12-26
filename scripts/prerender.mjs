#!/usr/bin/env node
/**
 * Render every route to static HTML and emit the crawler-facing files.
 *
 * Run after `vite build` and `vite build --ssr`:
 *   node scripts/prerender.mjs
 *
 * For each route it swaps the <!--seo-start--> block in dist/index.html for
 * that route's own head tags, and fills #root with the rendered markup, so a
 * crawler that never executes JavaScript still sees the full README text.
 *
 * It also writes robots.txt, sitemap.xml, llms.txt and llms-full.txt — the
 * files LLM crawlers fetch first.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST = join(ROOT, "dist");
const SSR = join(ROOT, "dist-ssr");
const CONTENT = join(ROOT, "content");

const SEO_START = "<!--seo-start-->";
const SEO_END = "<!--seo-end-->";
const ROOT_DIV = '<div id="root"></div>';

/** Single source of truth for the featured list — shared with src/lib/data.ts. */
const FEATURED = JSON.parse(readFileSync(new URL("../src/data/featured.json", import.meta.url), "utf8"));

const snapshot = JSON.parse(readFileSync(join(ROOT, "src/data/snapshot.json"), "utf8"));

const entry = await import(pathToFileURL(join(SSR, "entry-server.js")).href);
const { render, seoFor, renderSeoHead, PRERENDER_ROUTES, SITE_URL } = entry;

const template = readFileSync(join(DIST, "index.html"), "utf8");

for (const [marker, what] of [
  [SEO_START, "seo-start"],
  [SEO_END, "seo-end"],
  [ROOT_DIV, "#root"],
]) {
  if (!template.includes(marker)) {
    throw new Error(`index.html is missing ${what} — the prerenderer cannot inject into it.`);
  }
}

const buildTime = Date.now();
const stamp = new Date(buildTime).toISOString();

/**
 * Cloudflare maps `/page` to `page.html` before falling back to the SPA
 * shell, so a plain `.html` file gives the canonical URL a 200 with no
 * redirect — unlike a directory, which would 307 to `/page/` and leave the
 * canonical pointing at a URL that bounces.
 */
function outFileFor(route) {
  return route === "/" ? join(DIST, "index.html") : join(DIST, `${route.slice(1)}.html`);
}

const start = template.indexOf(SEO_START);
const end = template.indexOf(SEO_END) + SEO_END.length;
const before = template.slice(0, start);
const after = template.slice(end);

let written = 0;
for (const route of PRERENDER_ROUTES) {
  const seo = seoFor(route);
  const head = [
    renderSeoHead(seo),
    `<meta name="build-time" content="${stamp}" />`,
  ].join("\n    ");

  const body = await render(route, buildTime);
  const page = (before + head + after).replace(ROOT_DIV, `<div id="root">${body}</div>`);

  const dest = outFileFor(route);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, page);
  written++;
  console.log(
    `  ${route.padEnd(24)} -> ${dest.slice(DIST.length + 1)}  (${(page.length / 1024).toFixed(1)} KB)`
  );
}

/* ---------------------------------------------------------------- robots */

writeFileSync(
  join(DIST, "robots.txt"),
  `# crawlers are welcome — including AI and LLM user agents.
# The full text of every page is also available in llms-full.txt.

User-agent: *
Allow: /

User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Bingbot
Allow: /

User-agent: CCBot
Allow: /

User-agent: Bytespider
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`
);

/* --------------------------------------------------------------- sitemap */

const lastmodFor = (route) => {
  if (route === "/") return snapshot.generatedAt.slice(0, 10);
  const repo = snapshot.repos.find((r) => r.name.toLowerCase() === route.slice(1));
  return (repo?.pushedAt || snapshot.generatedAt).slice(0, 10);
};

const urls = PRERENDER_ROUTES.map(
  (route) => `  <url>
    <loc>${SITE_URL}${route}</loc>
    <lastmod>${lastmodFor(route)}</lastmod>
    <changefreq>${route === "/" ? "daily" : "weekly"}</changefreq>
    <priority>${route === "/" ? "1.0" : "0.8"}</priority>
  </url>`
).join("\n");

writeFileSync(
  join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
);

/* --------------------------------------------------------------- llms.txt */

const flatten = (s) => String(s || "").replace(/\s+/g, " ").trim();
const totalCommits = Object.values(snapshot.commits || {}).reduce((n, l) => n + l.length, 0);
const repoLine = (r) => `- [${r.name}](${SITE_URL}/${r.name.toLowerCase()}): ${flatten(r.description)}`;

const featured = FEATURED.map((n) => snapshot.repos.find((r) => r.name === n)).filter(Boolean);
const others = snapshot.repos.filter((r) => !FEATURED.includes(r.name));

writeFileSync(
  join(DIST, "llms.txt"),
  `# proot411

> GitHub profile and project site for proot411 (Proto-agent). ${flatten(
    snapshot.owner.bio
  )} ${snapshot.repos.length} public repositories, ${totalCommits} commits tracked.

This site is a static, prerendered profile. Every page below exists as plain
HTML and can be fetched without JavaScript. Commit counts are rendered from a
bundled snapshot; with JavaScript the page fetches one fresh copy from this
site's own /api/activity endpoint, edge-cached for ten minutes.

## Featured projects

${featured.map(repoLine).join("\n")}

## Other repositories

${others.map(repoLine).join("\n")}

## Pages

- [Overview](${SITE_URL}/): profile, stats, and evidence rows for each featured repository
- [llms-full.txt](${SITE_URL}/llms-full.txt): complete README, AGENTS.md and research docs for every featured project, as Markdown
- [sitemap.xml](${SITE_URL}/sitemap.xml): all prerendered routes

## Notes

- Commit counts and dates come from the GitHub API as of ${snapshot.generatedAt}.
- WinToRTSP has no screenshots in its repository; its page shows a pipeline diagram derived from its README architecture section.
- Repository READMEs are reproduced verbatim, including their safety warnings and AI-authorship notices.
`
);

/* ---------------------------------------------------------- llms-full.txt */

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith(".md")) out.push(full);
  }
  return out;
}

/** README first, then AGENTS.md, then research docs — the reading order. */
const readingOrder = (a, b) => {
  const rank = (p) => (p.endsWith("README.md") ? 0 : p.endsWith("AGENTS.md") ? 1 : 2);
  return rank(a) - rank(b) || a.localeCompare(b);
};

const parts = [
  `# proot411 — full site content`,
  `> Every README, AGENTS.md and research document published on ${SITE_URL}, concatenated as Markdown. Generated ${stamp}.`,
];

for (const name of FEATURED) {
  let files;
  try {
    files = walk(join(CONTENT, name)).sort(readingOrder);
  } catch {
    continue; // a repo with no bundled content is simply skipped
  }

  parts.push(`\n\n---\n\n# ${name}\n\n> ${SITE_URL}/${name.toLowerCase()}`);
  for (const file of files) {
    const rel = posix.join(...file.slice(CONTENT.length + 1).split(/[\\/]/));
    parts.push(`\n\n## Source: ${rel}\n\n${readFileSync(file, "utf8").trim()}`);
  }
}

writeFileSync(join(DIST, "llms-full.txt"), parts.join("") + "\n");

/* ------------------------------------------------------------------ done */

console.log(`\nprerendered ${written} routes`);
console.log("wrote robots.txt, sitemap.xml, llms.txt, llms-full.txt");
