import { Writable } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { AppRoutes } from "./routes";
import { setBuildTime } from "./lib/clock";

export { SITE_URL, PRERENDER_ROUTES, seoFor, renderSeoHead, normalizePath } from "./lib/seo";

/**
 * Render one route to a complete HTML fragment for `<div id="root">`.
 *
 * `renderToPipeableStream` with `onAllReady` rather than `renderToString`
 * because ProjectPage is a lazy() boundary — renderToString would emit the
 * skeleton fallback instead of the README, which is the entire point of
 * prerendering.
 */
export function render(url: string, buildTime: number): Promise<string> {
  setBuildTime(buildTime);

  return new Promise((resolve, reject) => {
    let settled = false;

    const { pipe } = renderToPipeableStream(
      <>
        <StaticRouter location={url}>
          <AppRoutes />
        </StaticRouter>
      </>,
      {
        onAllReady() {
          if (settled) return;
          settled = true;

          const chunks: Buffer[] = [];
          const sink = new Writable({
            write(chunk, _enc, cb) {
              chunks.push(Buffer.isBuffer(chunk) ? Buffer.from(chunk) : Buffer.from(String(chunk)));
              cb();
            },
            final(cb) {
              const html = Buffer.concat(chunks).toString("utf8");
              // React's node stream occasionally emits a 2048-byte chunk whose
              // final byte is padding rather than content. Left in place it
              // becomes a literal U+FFFD in the served HTML, so drop it —
              // U+0000 is not valid in HTML anyway and never carries meaning.
              if (html.includes("\u0000")) {
                console.warn(
                  `[prerender] stripped ${html.split("\u0000").length - 1} stray NUL byte(s) from render output`
                );
                resolve(html.replace(/\u0000/g, ""));
              } else {
                resolve(html);
              }
              cb();
            },
          });
          sink.on("error", reject);
          pipe(sink);
        },
        onShellError(err) {
          if (settled) return;
          settled = true;
          reject(err instanceof Error ? err : new Error(String(err)));
        },
        onError(err) {
          // React calls this for recoverable errors too; only a shell failure
          // (handled above) should abort the render.
          if (!settled) console.error("[prerender]", err);
        },
      }
    );
  });
}
