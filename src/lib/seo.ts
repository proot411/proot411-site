import avatarUrl from "../assets/avatar.webp";
import { data, FEATURED_ORDER, type Repo } from "./data";
import { coverFor } from "./covers";

/**
 * Single source of truth for per-route metadata.
 *
 * The prerender script writes these tags into the static HTML, and the <Seo>
 * component applies the same values on client-side navigation — so a crawler
 * that never runs JavaScript and a visitor who clicks through the SPA always
 * see identical titles, descriptions and structured data.
 */

const RAW_SITE_URL = import.meta.env.VITE_SITE_URL ?? "https://proto-agent.synthlabs.top";

/** Origin with no trailing slash, e.g. "https://proto-agent.synthlabs.top". */
export const SITE_URL = String(RAW_SITE_URL).replace(/\/+$/, "");

export const SITE_NAME = "proot411";

/** "a, b and c" — generated from FEATURED_ORDER so a newly featured project
 *  can never make this copy go stale. */
function listNames(names: string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const HOME_DESCRIPTION = `Projects, research and documentation of proot411 — ${listNames(
  FEATURED_ORDER
)}.`;

export type Seo = {
  title: string;
  description: string;
  /** Canonical path relative to the origin. Always "/" for the home page. */
  path: string;
  /** Absolute URL, or null when the route has no image worth sharing. */
  image: string | null;
  imageAlt: string;
  jsonLd: Record<string, unknown> | null;
  noindex: boolean;
};

/** Collapse a path to "/article" form — no trailing slash, no duplicate slashes. */
export function normalizePath(pathname: string): string {
  const trimmed = "/" + (pathname || "").replace(/^\/+/, "");
  const withoutTrailing = trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
  return withoutTrailing === "" ? "/" : withoutTrailing;
}

/** Absolute URL for a path or asset reference that may already be absolute. */
function absolute(ref: string): string {
  if (/^(https?:)?\/\//i.test(ref) || ref.startsWith("data:")) return ref;
  return SITE_URL + (ref.startsWith("/") ? ref : `/${ref}`);
}

/** Trim to roughly one search-result line without cutting a word in half. */
function clamp(text: string, max = 158): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:—-]+$/, "") + "…";
}

function escapeJsonLd(value: unknown): string {
  // A literal "</" inside JSON would terminate the script element early.
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function homeSeo(): Seo {
  return {
    title: `${SITE_NAME} — projects, research and documentation`,
    description: HOME_DESCRIPTION,
    path: "/",
    image: avatarUrl,
    imageAlt: `${SITE_NAME} avatar`,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${SITE_URL}/#website`,
          url: `${SITE_URL}/`,
          name: SITE_NAME,
          description: HOME_DESCRIPTION,
          inLanguage: "en",
          publisher: { "@id": `${SITE_URL}/#person` },
        },
        {
          "@type": "Person",
          "@id": `${SITE_URL}/#person`,
          name: data.owner.name || data.owner.login,
          alternateName: data.owner.login,
          description: data.owner.bio,
          url: `${SITE_URL}/`,
          image: absolute(data.owner.avatar),
          sameAs: ["https://github.com/proot411"],
        },
      ],
    },
    noindex: false,
  };
}

function repoSeo(repo: Repo, path: string): Seo {
  const cover = coverFor(repo.name);
  const description = clamp(repo.description);
  const featured = FEATURED_ORDER.includes(repo.name);

  return {
    title: `${repo.name} · ${SITE_NAME}`,
    description,
    path,
    image: cover ? absolute(cover) : null,
    imageAlt: `${repo.name} screenshot`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "SoftwareSourceCode",
      name: repo.name,
      description: repo.description,
      url: absolute(path),
      codeRepository: repo.url,
      programmingLanguage: repo.language ?? undefined,
      dateCreated: repo.createdAt || undefined,
      dateModified: repo.pushedAt || undefined,
      keywords: repo.topics.length ? repo.topics.join(", ") : undefined,
      license: repo.license ? `https://spdx.org/licenses/${repo.license}.html` : undefined,
      author: { "@id": `${SITE_URL}/#person` },
      isPartOf: featured
        ? { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: `${SITE_URL}/` }
        : undefined,
      interactionStatistic: [
        {
          "@type": "InteractionCounter",
          interactionType: "https://schema.org/LikeAction",
          userInteractionCount: repo.stars,
        },
        {
          "@type": "InteractionCounter",
          interactionType: "https://schema.org/CommentAction",
          userInteractionCount: repo.openIssues,
        },
      ],
    },
    noindex: false,
  };
}

function notFoundSeo(path: string): Seo {
  return {
    title: `Not found · ${SITE_NAME}`,
    description: "This page does not exist.",
    path,
    image: null,
    imageAlt: "",
    jsonLd: null,
    noindex: true,
  };
}

/** Resolve the metadata for any pathname, including unknown routes. */
export function seoFor(pathname: string): Seo {
  const path = normalizePath(pathname);
  if (path === "/") return homeSeo();

  const slug = path.slice(1).toLowerCase();
  const repo = data.repos.find((r) => r.name.toLowerCase() === slug);
  if (repo) return repoSeo(repo, path);

  return notFoundSeo(path);
}

/** Routes rendered to static HTML at build time.
 *
 * Every repository the router can resolve gets a file: `/:repo` matches any
 * slug, so a known repo without prerendered markup would be served the home
 * page's HTML and hydration would find two different trees. Unknown slugs
 * (which render NotFound) are deliberately excluded — see main.tsx.
 */
export const PRERENDER_ROUTES: string[] = [
  "/",
  ...data.repos.map((repo) => `/${repo.name.toLowerCase()}`),
];

/**
 * The <head> block for a route, as an HTML string. Used only by the prerender
 * script — the client updates the same tags imperatively via <Seo>.
 */
export function renderSeoHead(seo: Seo): string {
  const url = absolute(seo.path);
  const tags: string[] = [];

  tags.push(`<title>${escapeText(seo.title)}</title>`);
  tags.push(`<meta name="description" content="${escapeAttr(seo.description)}" />`);
  tags.push(`<link rel="canonical" href="${escapeAttr(url)}" />`);
  if (seo.noindex) tags.push(`<meta name="robots" content="noindex, nofollow" />`);

  tags.push(`<meta property="og:title" content="${escapeAttr(seo.title)}" />`);
  tags.push(`<meta property="og:description" content="${escapeAttr(seo.description)}" />`);
  tags.push(`<meta property="og:url" content="${escapeAttr(url)}" />`);
  tags.push(`<meta property="og:type" content="website" />`);
  tags.push(`<meta property="og:site_name" content="${escapeAttr(SITE_NAME)}" />`);
  tags.push(`<meta property="og:locale" content="en_US" />`);
  if (seo.image) {
    tags.push(`<meta property="og:image" content="${escapeAttr(seo.image)}" />`);
    tags.push(`<meta property="og:image:alt" content="${escapeAttr(seo.imageAlt)}" />`);
  }

  tags.push(`<meta name="twitter:card" content="${seo.image ? "summary_large_image" : "summary"}" />`);
  tags.push(`<meta name="twitter:title" content="${escapeAttr(seo.title)}" />`);
  tags.push(`<meta name="twitter:description" content="${escapeAttr(seo.description)}" />`);
  if (seo.image) tags.push(`<meta name="twitter:image" content="${escapeAttr(seo.image)}" />`);

  if (seo.jsonLd) {
    tags.push(`<script type="application/ld+json">${escapeJsonLd(seo.jsonLd)}</script>`);
  }

  return tags.join("\n    ");
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
