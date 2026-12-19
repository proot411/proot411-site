import { useEffect, useState } from "react";

type Heading = { id: string; text: string; level: number };

/**
 * Scroll-synced table of contents. Tracks the last heading that has crossed
 * the header line, which behaves better than an IntersectionObserver on the
 * very long READMEs where sections are often shorter than the root margin.
 */
export function Toc({ headings, storageKey }: { headings: Heading[]; storageKey: string }) {
  const [active, setActive] = useState(headings[0]?.id ?? "");

  useEffect(() => {
    const ids = headings.map((h) => h.id);
    if (ids.length === 0) return;
    let raf = 0;

    const measure = () => {
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 120) current = id;
        else break;
      }
      setActive(current);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [headings]);

  if (headings.length === 0) return null;

  const list = (
    <ol className="space-y-0.5">
      {headings.map((h) => {
        const isActive = active === h.id;
        return (
          <li key={`${storageKey}-${h.id}`}>
            <a
              href={`#${h.id}`}
              aria-current={isActive ? "true" : undefined}
              className={`block truncate rounded px-2.5 py-1.5 text-[13px] leading-snug transition-colors ${
                h.level >= 3 ? "pl-6 text-fg-3" : "text-fg-3"
              } ${isActive ? "bg-raised text-fg" : "hover:bg-surface hover:text-fg-2"}`}
            >
              {h.text}
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      {/* Desktop: sticky rail */}
      <aside className="hidden lg:block">
        <div className="sticky top-20 max-h-[calc(100vh-7rem)] overflow-y-auto pb-8 pr-2">
          <div className="mb-3 px-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-3">
            On this page
          </div>
          {list}
        </div>
      </aside>

      {/* Mobile: disclosure */}
      <details className="group mb-8 rounded-md border border-line bg-surface lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-fg-2">
          <span className="font-mono text-[11px] uppercase tracking-widest text-fg-3">
            On this page
          </span>
          <span className="transition-transform group-open:rotate-180">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4" aria-hidden="true">
              <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </summary>
        <div className="border-t border-line px-2 py-2">{list}</div>
      </details>
    </>
  );
}
