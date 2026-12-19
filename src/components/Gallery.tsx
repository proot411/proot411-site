import { dimensionsFor, imagesFor } from "../lib/images";
import { SmartImage } from "./SmartImage";

function captionKey(path: string) {
  return path.replace(/\.[a-z0-9]+$/i, "").replace(/^\.?\//, "");
}

export function Gallery({ repo, alts }: { repo: string; alts: Record<string, string> }) {
  const images = imagesFor(repo);
  if (images.length === 0) return null;

  const byKey = new Map<string, string>();
  for (const [k, v] of Object.entries(alts)) byKey.set(captionKey(k), v);

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {images.map((img) => {
        const caption = byKey.get(captionKey(img.key));
        const dim = dimensionsFor(repo, img.key);
        // Reserve the screenshot's own box so nothing shifts on load. The
        // ratio is clamped so a portrait phone capture stays a readable
        // figure instead of a full-screen column; object-contain keeps every
        // pixel of the capture visible either way.
        const ratio = dim ? Math.min(Math.max(dim[0] / dim[1], 0.62), 2.2) : 16 / 9;

        return (
          <figure key={img.url} className="group">
            <div
              className="overflow-hidden rounded-md border border-line bg-surface"
              style={{ aspectRatio: String(ratio) }}
            >
              <SmartImage
                src={img.url}
                alt={caption || img.key}
                className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                imgClassName="object-contain"
              />
            </div>
            <figcaption className="mt-2 text-xs leading-snug text-fg-3">
              {caption || img.key}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
