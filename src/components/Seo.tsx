import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { seoFor, SITE_URL, type Seo } from "../lib/seo";

/**
 * Keeps the document head in sync with the current route.
 *
 * The prerender script writes these same tags into each route's static HTML,
 * so a crawler that never runs JavaScript and a visitor navigating the SPA
 * always agree. This component only has to cover the second case — on the
 * server it is inert, because effects do not run during SSR.
 */
export function Seo() {
  const { pathname } = useLocation();

  useEffect(() => {
    applySeo(seoFor(pathname));
  }, [pathname]);

  return null;
}

function upsert(selector: string, make: () => Element): Element {
  const existing = document.head.querySelector(selector);
  if (existing) return existing;
  const el = make();
  document.head.appendChild(el);
  return el;
}

function setMeta(attr: "name" | "property", key: string, content: string) {
  const el = upsert(`meta[${attr}="${key}"]`, () => {
    const m = document.createElement("meta");
    m.setAttribute(attr, key);
    return m;
  });
  el.setAttribute("content", content);
}

/** Mutate the live document head to match `seo`. */
export function applySeo(seo: Seo): void {
  document.title = seo.title;

  setMeta("name", "description", seo.description);

  const canonical = seo.path.startsWith("http") ? seo.path : `${SITE_URL}${seo.path}`;
  const link = upsert('link[rel="canonical"]', () => {
    const l = document.createElement("link");
    l.setAttribute("rel", "canonical");
    return l;
  }) as HTMLLinkElement;
  link.href = canonical;

  const robots = upsert('meta[name="robots"]', () => {
    const m = document.createElement("meta");
    m.setAttribute("name", "robots");
    return m;
  });
  robots.setAttribute("content", seo.noindex ? "noindex, nofollow" : "index, follow");

  setMeta("property", "og:title", seo.title);
  setMeta("property", "og:description", seo.description);
  setMeta("property", "og:url", canonical);
  setMeta("property", "og:type", "website");
  setMeta("property", "og:site_name", "proot411");

  setMeta("name", "twitter:card", seo.image ? "summary_large_image" : "summary");
  setMeta("name", "twitter:title", seo.title);
  setMeta("name", "twitter:description", seo.description);

  if (seo.image) {
    setMeta("property", "og:image", seo.image);
    setMeta("property", "og:image:alt", seo.imageAlt);
    setMeta("name", "twitter:image", seo.image);
  } else {
    document.head.querySelectorAll('meta[property="og:image"], meta[name="twitter:image"]')
      .forEach((el) => el.remove());
  }

  // Match the prerendered tag too (no data-seo attribute) so we update it in
  // place instead of adding a second JSON-LD block to the document.
  const script = upsert('script[type="application/ld+json"]', () => {
    const s = document.createElement("script");
    s.type = "application/ld+json";
    s.setAttribute("data-seo", "");
    return s;
  });
  script.textContent = seo.jsonLd ? JSON.stringify(seo.jsonLd).replace(/</g, "\\u003c") : "";
}
