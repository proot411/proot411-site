import { resolveImage } from "./images";

/**
 * The cover image shown in each project's evidence row, chosen from the
 * repository's own screenshots. WinToRTSP has none, so it gets a diagram
 * built from its README instead (see PipelineDiagram).
 */
const COVERS: Record<string, string> = {
  OpenWatch: "images/OpenWatch_test.png",
  CamIP: "demo/screenshots/Demo-dashboard1.png",
  "ms2109-d7-hdmi-led": "images/kinda_finish_product.jpg",
  // CamLink's files are named for the far end of the pipeline: `obs.png` is
  // its own web dashboard, `dashboard.png` is the OBS side.
  CamLink: "docs/obs.png",
};

export function coverFor(repo: string): string | null {
  const rel = COVERS[repo];
  if (!rel) return null;
  return resolveImage(repo, rel);
}
