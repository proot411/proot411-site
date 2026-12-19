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
| `npm run dev` | Dev server with HMR |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run data` | Re-fetch repos/commits from the GitHub API → `src/data/snapshot.json` |
| `npm run content` | Re-extract READMEs, `AGENTS.md` and `docs/` → `content/` |
| `npm run images` | Re-download and re-encode repo screenshots → `src/assets/images/` + `src/data/images.json` |

The three pipeline scripts are idempotent and independent — re-run only the one whose source
changed. `npm run data` needs `gh` authenticated; `npm run images` needs `gh`, `curl` and
ImageMagick.

## Data flow

```
GitHub API ──► scripts/fetch-data.mjs ──► src/data/snapshot.json   (build-time fallback)
GitHub API ──► useLiveCommits (SWR)     (runtime, 60s dedupe, localStorage cache)
README.md ──► scripts/build-content.mjs ──► content/<repo>/*.md
*.png/*.jpg ─► scripts/optimize-images.mjs ─► src/assets/images/*.webp + images.json
```

At runtime the site reads `https://api.github.com/users/proot411/events/public`. Anonymous
requests get 60/hour, so the bundled snapshot is `fallbackData` and a localStorage copy is the
second layer — the graph and feed keep working when the API rate-limits a visitor.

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
then renders its own in-app "No such page" screen for genuinely missing routes — no platform
error page is shipped. There is deliberately no `_redirects` file: a `/*` catch-all there would
rewrite asset requests too, since Cloudflare applies those rules even when a file matches.

To deploy from your machine:

```bash
npm run build
npx wrangler deploy
```

For a sub-path deployment rather than the root, set `VITE_BASE_PATH` when building:

```bash
VITE_BASE_PATH=/some-prefix/ npm run build
```

`.github/workflows/deploy.yml` is a leftover GitHub Pages pipeline and is not used by the
Cloudflare deployment; it can be deleted.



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
