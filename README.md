# proot411.github.io

A dark, monochrome profile site for [github.com/proot411](https://github.com/proot411), built
around a live commit graph and one documentation-grade page per featured repository.

- **Home** — oversized `proot411` wordmark, the verbatim GitHub bio, a factual stat row, an
  account-wide daily commit timeline, a live feed read from the GitHub events API, and
  full-width evidence rows with real screenshots.
- **Project pages** — `OpenWatch`, `CamIP`, `WinToRTSP`, `ms2109-d7-hdmi-led`, each rendered
  from that repository's own README with a scroll-synced table of contents, structured
  callouts for safety/authorship notices, an image gallery, and the repo's `AGENTS.md` and
  `docs/` research.

No CMS, no backend. Everything is static files plus one unauthenticated GitHub API call.

## Stack

Vite · React 18 · TypeScript · Tailwind CSS · react-router · react-markdown · SWR · Geist

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server with HMR (no prerender — SEO tags fall back to defaults) |
| `npm run build` | Type-check, build the client, then prerender every route into `dist/` |
| `npm run prerender` | Re-run just the SSR build + prerender (after `vite build`) |
| `npm run preview` | Serve `dist/` locally |
| `npm run data` | Re-fetch repos/commits from the GitHub API → `src/data/snapshot.json` |
| `npm run content` | Re-extract READMEs, `AGENTS.md` and `docs/` → `content/` |
| `npm run images` | Re-download and re-encode repo screenshots → `src/assets/images/` + `src/data/images.json` |

The three pipeline scripts are idempotent and independent — re-run only the one whose source
changed. `npm run data` needs `gh` authenticated; `npm run images` needs `gh`, `curl` and
ImageMagick.

`.github/workflows/refresh-data.yml` runs `npm run data` **hourly**, so the snapshot no longer
goes stale between manual runs. It commits only when the data actually changed
(`scripts/snapshot-changed.mjs` ignores `generatedAt`, `pushedAt` and `size`, and `fetch-data.mjs`
skips the workflow's own `github-actions[bot]` commits — without both guards the schedule would
rebuild the site once an hour forever). The commit pushes to `main`, which triggers the Cloudflare
build, so the prerendered HTML, sitemap and `llms` files follow along automatically. The build runs
before the commit, so a bad snapshot fails the job and the live site keeps serving the last good
build.

## SEO and LLM discoverability

The site is **prerendered**: `vite build --ssr src/entry-server.tsx` produces a server bundle,
and `scripts/prerender.mjs` renders every route to static HTML. A crawler that never executes
JavaScript still reads the full README — the OpenWatch page ships **6,259 words** of real text.

| File in `dist/` | Purpose |
| --- | --- |
| `index.html`, `<repo>.html` | Full markup per route, plus that route's own `<head>` |
| `robots.txt` | Allows all crawlers, explicitly naming GPTBot, ClaudeBot, PerplexityBot, Google-Extended, Bingbot, CCBot and Bytespider; points at the sitemap |
| `sitemap.xml` | All 9 routes with `lastmod` from each repo's `pushedAt` |
| `llms.txt` | [llmstxt.org](https://llmstxt.org) map: bio, per-repo summaries, page links |
| `llms-full.txt` | Every README, `AGENTS.md` and research doc concatenated — 220 KB, 15 sources |

**`src/lib/seo.ts`** is the single source of truth for titles, descriptions, canonical URLs,
Open Graph, Twitter cards and JSON-LD (`WebSite` + `Person` on the home page,
`SoftwareSourceCode` per repository). The prerender script writes those tags into static HTML;
`<Seo>` applies the identical values on client-side navigation, so a no-JS crawler and an SPA
visitor always see the same head. Unknown routes get `noindex, nofollow`.

**`src/lib/clock.ts`** makes the first render deterministic. The server renders at build time
and the browser at view time, so anything derived from wall-clock time — the graph's day
buckets, axis labels, "26d ago" — would otherwise produce different markup and hydration would
discard it. Both sides start from the build timestamp (the browser reads it back from a
`<meta name="build-time">` tag), and only after hydration does the browser switch to real time.
Dates are pinned to `timeZone: "UTC"` for the same reason.

Hydration adopts the prerendered markup via `hydrateRoot`, except on paths that were never
prerendered — those are served the home page's HTML by the SPA fallback, so `main.tsx`
discards it and renders fresh instead of throwing React error #418.

## Data flow

```
GitHub API ──► scripts/fetch-data.mjs ──► src/data/snapshot.json   (build-time fallback)
GitHub API ──► useLiveCommits (SWR)     (runtime, 60s dedupe, localStorage cache)
README.md ──► scripts/build-content.mjs ──► content/<repo>/*.md
*.png/*.jpg ─► scripts/optimize-images.mjs ─► src/assets/images/*.webp + images.json
SSR bundle ──► scripts/prerender.mjs ──► dist/<route>.html + robots/sitemap/llms
```

At runtime the site reads `https://api.github.com/users/proot411/events/public`. Anonymous
requests get 60/hour, so the bundled snapshot is the fallback and a localStorage copy is the
second layer — seeded from an effect after mount, never during render, because reading it
server-side would crash and would make the browser's first render disagree with the HTML.
The graph and feed keep working when the API rate-limits a visitor.

`src/data/images.json` records the intrinsic pixel size of every screenshot so the gallery can
reserve the exact box each image will occupy. Several CamIP captures are portrait phone
screenshots; without this they would be cropped to slivers.

## Deploying

The site deploys to **Cloudflare Workers** as an assets-only Worker — there is no server
code. `wrangler.jsonc` is the source of truth:

```jsonc
{
  "name": "proot411-site",
  "compatibility_date": "2026-12-19",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

`not_found_handling: "single-page-application"` makes any path with no matching file serve
`index.html` with a `200`, so deep links such as `/openwatch` survive a hard refresh. The app
then renders its own in-app "No such page" screen for genuinely missing routes, marked
`noindex` — no platform error page is shipped. There is deliberately no `_redirects` file: a
`/*` catch-all there would rewrite asset requests too, since Cloudflare applies those rules
even when a file matches.

Prerendered routes are written as flat `.html` files (`dist/openwatch.html`), which Cloudflare
maps to `/openwatch` directly — a directory would instead 307 to `/openwatch/` and leave the
canonical pointing at a URL that bounces.

`SITE_URL` (canonical, `og:url`, sitemap, `llms.txt`) defaults to
`https://proto-agent.synthlabs.top` and is overridable at build time:

```bash
VITE_SITE_URL=https://example.com npm run build
```

To deploy from your machine:

```bash
npm run build
npx wrangler deploy
```

For a sub-path deployment rather than the root, set `VITE_BASE_PATH` when building:

```bash
VITE_BASE_PATH=/some-prefix/ npm run build
```


## Design notes

- **Monochrome.** The only colour on the site is the commit graph, driven by two CSS
  variables in `src/index.css`:

  ```css
  --graph-hue: 142;
  --graph-sat: 55%; /* set to 0% for a fully monochrome graph */
  ```

- **One typeface.** Geist Sans for everything, Geist Mono for data, labels and code.
- **Evidence rows, not cards.** The four featured repositories are full-width rows with a
  real screenshot and real commit counts, not a bento grid.
- **WinToRTSP has no screenshots.** Its visual slots are filled by `PipelineDiagram`, built
  from the architecture section of its own README. Drop a screenshot into the repo and
  re-run `npm run images` to swap it out.
- **The READMEs are shown as written.** Safety warnings, AI-authorship disclosures and
  limitation notes become structured callouts with their original wording intact.
