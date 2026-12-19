import { Link, NavLink } from "react-router-dom";
import { Mark } from "./Mark";
import { Tooltip } from "./Tooltip";
import { GitHub } from "./icons";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5">
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="proot411 — home">
          <Mark className="h-6 w-6" />
          <span className="font-mono text-[13px] font-medium tracking-tight text-fg">proot411</span>
        </Link>

        <nav className="flex items-center gap-0.5">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `rounded px-3 py-1.5 text-sm transition-colors ${
                isActive ? "text-fg" : "text-fg-3 hover:text-fg-2"
              }`
            }
          >
            Overview
          </NavLink>
          <Link
            to="/#projects"
            className="rounded px-3 py-1.5 text-sm text-fg-3 transition-colors hover:text-fg-2"
          >
            Projects
          </Link>
          <a
            href="https://github.com/proot411"
            target="_blank"
            rel="noreferrer noopener"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded text-fg-3 transition-colors hover:text-fg"
            aria-label="GitHub profile"
          >
            <Tooltip label="github.com/proot411">
              <GitHub className="h-[17px] w-[17px]" />
            </Tooltip>
          </a>
        </nav>
      </div>
    </header>
  );
}
