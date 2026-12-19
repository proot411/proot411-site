import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { SiteHeader } from "../components/SiteHeader";
import { Markdown, extractHeadings, extractImageAlts } from "../components/Markdown";
import { Toc } from "../components/Toc";
import { Gallery } from "../components/Gallery";
import { SmartImage } from "../components/SmartImage";
import { PipelineDiagram } from "../components/PipelineDiagram";
import { ArrowLeft, ArrowUpRight } from "../components/icons";
import { getAgents, getDocs, getReadme } from "../lib/content";
import { coverFor } from "../lib/covers";
import { imagesFor } from "../lib/images";
import { data, shortDate, relTime, type Repo } from "../lib/data";
import { useLiveCommits } from "../lib/useLiveCommits";
import { NotFound } from "./NotFound";

type TabId = "readme" | "agents" | "research" | "gallery";

export function ProjectPage() {
  const { repo: slug } = useParams();
  const repo: Repo | undefined = data.repos.find((r) => r.name.toLowerCase() === slug);

  const [tab, setTab] = useState<TabId>("readme");
  const [docPath, setDocPath] = useState<string | null>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    // Deep links may land on a #heading — honour the browser's first scroll and
    // only reset the view when the visitor actually navigates to another repo.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setTab("readme");
    setDocPath(null);
    window.scrollTo(0, 0);
  }, [slug]);

  useEffect(() => {
    document.title = repo ? `${repo.name} · proot411` : "Not found · proot411";
  }, [repo]);

  const { commits } = useLiveCommits();

  const readme = repo ? getReadme(repo.name) : "";
  const agents = repo ? getAgents(repo.name) : null;
  const docs = repo ? getDocs(repo.name) : [];
  const gallery = repo ? imagesFor(repo.name) : [];
  const alts = useMemo(() => extractImageAlts(readme), [readme]);

  if (!repo) return <NotFound />;

  const commitCount = commits.filter((c) => c.repo === repo.name).length;
  const cover = coverFor(repo.name);

  const tabs: { id: TabId; label: string }[] = [
    { id: "readme", label: "README" },
    ...(agents ? [{ id: "agents" as TabId, label: "AGENTS.md" }] : []),
    ...(docs.length ? [{ id: "research" as TabId, label: `Research · ${docs.length}` }] : []),
    ...(gallery.length ? [{ id: "gallery" as TabId, label: `Gallery · ${gallery.length}` }] : []),
  ];

  const activeDoc = docs.find((d) => d.path === docPath) ?? docs[0] ?? null;
  const source =
    tab === "readme" ? readme : tab === "agents" ? agents ?? "" : tab === "research" ? activeDoc?.source ?? "" : "";

  const headings = tab === "gallery" ? [] : extractHeadings(source);

  return (
    <>
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-5">
        {/* ---------- breadcrumb ---------- */}
        <nav className="flex items-center gap-2 pt-8 font-mono text-[11px] uppercase tracking-widest text-fg-3">
          <Link to="/" className="flex items-center gap-1 transition-colors hover:text-fg">
            <ArrowLeft className="h-3.5 w-3.5" />
            Overview
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-fg-2">{repo.name}</span>
        </nav>

        {/* ---------- header ---------- */}
        <header className="mt-6 grid gap-8 border-b border-line pb-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tightest text-fg md:text-4xl">
                {repo.name}
              </h1>
              {repo.language && (
                <span className="rounded border border-line px-2 py-0.5 font-mono text-[11px] uppercase tracking-widest text-fg-3">
                  {repo.language}
                </span>
              )}
            </div>

            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-fg-2">
              {repo.description}
            </p>

            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] text-fg-3">
              {[
                ["commits", String(commitCount)],
                ["license", repo.license || "none"],
                ["stars", String(repo.stars)],
                ["issues", String(repo.openIssues)],
                ["pushed", relTime(repo.pushedAt)],
                ["created", shortDate(repo.createdAt)],
              ].map(([label, value]) => (
                <li key={label} className="flex gap-1.5">
                  <span className="text-fg-3">{label}</span>
                  <span className="text-fg-2" title={label === "pushed" ? shortDate(repo.pushedAt) : undefined}>
                    {value}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={repo.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2 rounded border border-line-strong px-4 py-2 text-sm font-medium text-fg transition-colors hover:bg-fg hover:text-bg"
              >
                View on GitHub
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded px-4 py-2 text-sm text-fg-3 transition-colors hover:text-fg"
              >
                <ArrowLeft className="h-4 w-4" />
                All projects
              </Link>
            </div>
          </div>

          <div className="aspect-video w-full overflow-hidden rounded-md border border-line bg-surface lg:aspect-auto lg:h-[202px]">
            {cover ? (
              <SmartImage
                src={cover}
                alt={`${repo.name} screenshot`}
                className="h-full w-full"
                imgClassName="object-cover object-top"
                eager
              />
            ) : (
              <PipelineDiagram compact className="h-full" />
            )}
          </div>
        </header>

        {/* ---------- tabs ---------- */}
        <div className="mt-8 flex flex-wrap gap-1 border-b border-line">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`-mb-px border-b px-3.5 py-2.5 font-mono text-[12px] tracking-wide transition-colors ${
                tab === t.id
                  ? "border-fg text-fg"
                  : "border-transparent text-fg-3 hover:text-fg-2"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ---------- content ---------- */}
        <div className="grid gap-10 pb-24 pt-8 lg:grid-cols-[210px_minmax(0,1fr)]">
          {tab !== "gallery" && <Toc headings={headings} storageKey={`${repo.name}-${tab}`} />}

          <div className={tab === "gallery" ? "min-w-0 lg:col-span-2" : "min-w-0"}>
            {tab === "gallery" && <Gallery repo={repo.name} alts={alts} />}

            {tab === "research" && (
              <div className="mb-8 flex flex-wrap gap-2">
                {docs.map((d) => (
                  <button
                    key={d.path}
                    type="button"
                    onClick={() => setDocPath(d.path)}
                    className={`rounded border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                      activeDoc?.path === d.path
                        ? "border-line-strong bg-raised text-fg"
                        : "border-line text-fg-3 hover:text-fg-2"
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            )}

            {tab !== "gallery" && source && <Markdown source={source} repo={repo.name} />}

            {tab !== "gallery" && !source && (
              <p className="text-sm text-fg-3">This document is not available.</p>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-8">
          <a
            href={repo.url}
            target="_blank"
            rel="noreferrer noopener"
            className="flex items-center gap-1.5 font-mono text-xs text-fg-3 transition-colors hover:text-fg"
          >
            github.com/{data.owner.login}/{repo.name}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </footer>
    </>
  );
}
