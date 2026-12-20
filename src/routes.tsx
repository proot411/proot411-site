import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { PageSkeleton } from "./components/PageSkeleton";
import { Seo } from "./components/Seo";

// The project route owns the markdown engine and every README, AGENTS.md and
// research document — keeping it out of the initial bundle means the home page
// ships without ~500 KB of documentation renderer.
const ProjectPage = lazy(() =>
  import("./pages/ProjectPage").then((m) => ({ default: m.ProjectPage }))
);

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Anchor links inside a document, plus a clean top-of-page on navigation. */
function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({
            behavior: prefersReducedMotion() ? "auto" : "smooth",
            block: "start",
          });
        } else {
          window.scrollTo(0, 0);
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

/**
 * The route tree plus everything that is not a router: head tags, scroll
 * behaviour and the Suspense boundary. Shared verbatim by the browser entry
 * (inside BrowserRouter) and the prerender entry (inside StaticRouter) so the
 * two cannot drift apart.
 */
export function AppRoutes() {
  return (
    <>
      <Seo />
      <ScrollManager />
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/:repo" element={<ProjectPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
