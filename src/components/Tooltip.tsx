import type { ReactNode } from "react";

/**
 * Tooltip for icon-only controls (UX rule 13).
 * Renders a real title attribute for accessibility plus a positioned label
 * on hover / keyboard focus. No dependency, no gradient, no glass.
 */
export function Tooltip({
  label,
  children,
  side = "bottom",
}: {
  label: string;
  children: ReactNode;
  side?: "top" | "bottom";
}) {
  const pos =
    side === "bottom"
      ? "top-full mt-2 left-1/2 -translate-x-1/2"
      : "bottom-full mb-2 left-1/2 -translate-x-1/2";

  return (
    <span className="group/tt relative inline-flex" title={label}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none hidden absolute ${pos} z-50 whitespace-nowrap rounded border border-line bg-raised px-2 py-1 font-mono text-[11px] tracking-wide text-fg-2 opacity-0 shadow-sm transition-opacity duration-150 group-hover/tt:block group-focus-within/tt:block group-hover/tt:opacity-100 group-focus-within/tt:opacity-100`}
      >
        {label}
      </span>
    </span>
  );
}
