import { Link } from "react-router-dom";
import type { Repo } from "../lib/data";
import { shortDate, relTime } from "../lib/data";
import { useNow } from "../lib/clock";
import { ArrowRight } from "./icons";
import { PipelineDiagram } from "./PipelineDiagram";
import { SmartImage } from "./SmartImage";

function slug(repoName: string) {
  return repoName.toLowerCase();
}

/**
 * Evidence row, not a marketing card (audit rule 10): a real screenshot from
 * the repository, one factual sentence, and a metadata line. The whole row is
 * the click target.
 */
export function ProjectRow({
  repo,
  commitCount,
  coverUrl,
}: {
  repo: Repo;
  commitCount: number;
  coverUrl: string | null;
}) {
  // Corrected to real time after mount; first render matches the prerendered HTML.
  const now = useNow(0);

  return (
    <Link
      to={`/${slug(repo.name)}`}
      className="group grid grid-cols-1 items-start gap-5 border-b border-line py-7 transition-colors first:pt-0 hover:border-line-strong md:grid-cols-[260px_1fr_auto] md:gap-8"
    >
      <div className="aspect-video w-full overflow-hidden rounded-md border border-line bg-surface">
        {coverUrl ? (
          <SmartImage
            src={coverUrl}
            alt={`${repo.name} screenshot`}
            className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
            imgClassName="object-cover object-top"
          />
        ) : (
          <PipelineDiagram compact className="h-full" />
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-xl font-semibold tracking-tightest text-fg">{repo.name}</h3>
          {repo.language && (
            <span className="font-mono text-[11px] uppercase tracking-widest text-fg-3">
              {repo.language}
            </span>
          )}
        </div>

        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-fg-2">{repo.description}</p>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-fg-3">
          <span>{commitCount} commits</span>
          <span className="text-line-strong">·</span>
          <span>{repo.license || "no license"}</span>
          <span className="text-line-strong">·</span>
          <span title={shortDate(repo.pushedAt)}>
            pushed {relTime(repo.pushedAt, now)}
          </span>
        </div>
      </div>

      <div className="hidden h-full items-center md:flex">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-fg-3 transition-all duration-200 group-hover:border-line-strong group-hover:text-fg md:translate-x-0 md:group-hover:translate-x-1">
          <ArrowRight className="h-4 w-4" />
        </span>
      </div>
    </Link>
  );
}
