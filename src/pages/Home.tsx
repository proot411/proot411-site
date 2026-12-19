import { useEffect } from "react";
import avatarUrl from "../assets/avatar.webp";
import { SiteHeader } from "../components/SiteHeader";
import { CommitTimeline } from "../components/CommitTimeline";
import { LiveFeed } from "../components/LiveFeed";
import { ProjectRow } from "../components/ProjectRow";
import { Mark } from "../components/Mark";
import { ArrowUpRight } from "../components/icons";
import { coverFor } from "../lib/covers";
import {
  data,
  FEATURED_ORDER,
  activeDays,
  repoMeta,
  shortDate,
  totalCommits,
  type Repo,
} from "../lib/data";
import { useLiveCommits } from "../lib/useLiveCommits";

function earliestCommit(): string | null {
  let min: string | null = null;
  for (const list of Object.values(data.commits)) {
    for (const c of list) {
      if (c.date && (!min || c.date < min)) min = c.date;
    }
  }
  return min;
}

export function Home() {
  const { commits, status, updatedAt, refreshing, refresh } = useLiveCommits();

  useEffect(() => {
    document.title = "proot411";
  }, []);

  const featured: Repo[] = FEATURED_ORDER.map((n) => repoMeta(n)).filter(
    (r): r is Repo => Boolean(r)
  );
  const others = data.repos.filter((r) => !r.featured);

  const counts: Record<string, number> = {};
  for (const c of commits) counts[c.repo] = (counts[c.repo] || 0) + 1;

  const stats = [
    { label: "Repositories", value: String(data.owner.publicRepos) },
    { label: "Commits", value: String(totalCommits()) },
    { label: "Active days", value: String(activeDays()) },
    { label: "First commit", value: shortDate(earliestCommit()) },
  ];

  const bio = (data.owner.bio || "").replace(/\r\n/g, "\n").trim();

  return (
    <>
      <SiteHeader />

      <main>
        {/* ---------- Hero: wordmark + verbatim bio + factual stats ---------- */}
        <section className="mx-auto max-w-6xl px-5 pb-14 pt-16">
          <div className="flex items-center gap-5">
            <img
              src={avatarUrl}
              alt={`${data.owner.login} avatar`}
              className="h-16 w-16 shrink-0 rounded-full border border-line bg-surface"
              width={64}
              height={64}
            />
            <div className="min-w-0">
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
                GitHub · since {shortDate(data.owner.createdAt)}
              </div>
              <h1 className="mt-1.5 truncate text-4xl font-semibold leading-none tracking-tightest text-fg md:text-6xl">
                {data.owner.login}
              </h1>
            </div>
          </div>

          {bio && (
            <p className="mt-7 max-w-2xl whitespace-pre-line text-base leading-relaxed text-fg-2">
              {bio}
            </p>
          )}

          <a
            href="https://github.com/proot411"
            target="_blank"
            rel="noreferrer noopener"
            className="mt-5 inline-flex items-center gap-1.5 text-sm text-fg-3 underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
          >
            github.com/proot411
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <dl className="mt-10 grid grid-cols-2 gap-y-6 border-t border-line pt-8 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="border-l border-line pl-4 first:border-l-0 first:pl-0 sm:border-l sm:pl-5 sm:first:border-l-0 sm:first:pl-0">
                <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-3">
                  {s.label}
                </dt>
                <dd className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tightest text-fg">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ---------- The graph is the hero ---------- */}
        <CommitTimeline
          commits={commits}
          status={status}
          updatedAt={updatedAt}
          refreshing={refreshing}
          onRefresh={refresh}
        />

        {/* ---------- Live feed ---------- */}
        <section className="mx-auto max-w-6xl px-5 py-12">
          <div className="grid gap-8 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
                Latest commits
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-fg-2">
                Read straight from the GitHub events API and merged with the bundled
                snapshot, so the list keeps working when the API rate-limits an
                anonymous visitor.
              </p>
            </div>
            <LiveFeed commits={commits} limit={6} />
          </div>
        </section>

        {/* ---------- Evidence rows ---------- */}
        <section id="projects" className="mx-auto max-w-6xl scroll-mt-16 px-5 pb-14">
          <div className="flex items-baseline justify-between border-b border-line pb-4">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
              Projects
            </h2>
            <span className="font-mono text-[11px] text-fg-3">
              {featured.length} of {data.repos.length} repositories
            </span>
          </div>

          <div>
            {featured.map((repo) => (
              <ProjectRow
                key={repo.name}
                repo={repo}
                commitCount={counts[repo.name] || 0}
                coverUrl={coverFor(repo.name)}
              />
            ))}
          </div>
        </section>

        {/* ---------- Remaining repositories ---------- */}
        <section className="mx-auto max-w-6xl px-5 pb-20">
          <h2 className="mb-4 font-mono text-[11px] uppercase tracking-[0.18em] text-fg-3">
            Other repositories
          </h2>
          <ul className="divide-y divide-line border-y border-line">
            {others.map((r) => (
              <li key={r.name}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-surface"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="truncate font-mono text-sm text-fg group-hover:underline">
                      {r.name}
                    </span>
                    <span className="hidden truncate text-xs text-fg-3 sm:block">
                      {r.description}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-fg-3">
                    {r.language || "—"} · {shortDate(r.pushedAt)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Mark className="h-5 w-5" />
            <span className="font-mono text-xs text-fg-3">
              {data.owner.login} · repository data from the GitHub API
            </span>
          </div>
          <a
            href="https://github.com/proot411"
            target="_blank"
            rel="noreferrer noopener"
            className="flex items-center gap-1.5 font-mono text-xs text-fg-3 transition-colors hover:text-fg"
          >
            github.com/proot411
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </footer>
    </>
  );
}
