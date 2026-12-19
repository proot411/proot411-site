import { Link } from "react-router-dom";
import { SiteHeader } from "../components/SiteHeader";
import { Mark } from "../components/Mark";

export function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-24">
        <Mark className="h-8 w-8" />
        <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tightest text-fg md:text-4xl">
          No such page
        </h1>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-fg-2">
          That URL does not match a repository or a section of this site.
        </p>
        <Link
          to="/"
          className="mt-8 inline-flex items-center gap-2 rounded border border-line-strong px-4 py-2 text-sm font-medium text-fg transition-colors hover:bg-fg hover:text-bg"
        >
          Back to overview
        </Link>
      </main>
    </>
  );
}
