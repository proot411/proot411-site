/**
 * WinToRTSP ships no screenshots at all, so its visual slot is filled with a
 * diagram of the pipeline described in its own README — real content, not
 * decoration. Drop a screenshot into the repo and this slot swaps to it.
 */
const STAGES = [
  { id: "01", name: "Screen capture", short: "Capture", detail: "DXGI Desktop Duplication · GDI · WinForms" },
  { id: "02", name: "H.264 encoder", short: "H.264", detail: "Media Foundation hardware · FFmpeg fallback" },
  { id: "03", name: "Embedded RTSP server", short: "RTSP", detail: "RFC 2326 · RFC 6184 · RFC 2617 digest auth" },
  { id: "04", name: "Web dashboard", short: "Dashboard", detail: "Kestrel minimal API · SSE live metrics" },
];

export function PipelineDiagram({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    // 2×2 grid: fits the 16:9 evidence-row frame without clipping.
    return (
      <div
        className={`grid h-full grid-cols-2 gap-1.5 p-3 ${className}`}
        aria-label="WinToRTSP pipeline: capture, encode, RTSP server, web dashboard"
        title="Pipeline diagram taken from the WinToRTSP README"
      >
        {STAGES.map((s) => (
          <div
            key={s.id}
            className="flex flex-col justify-center rounded border border-line bg-bg px-2.5 py-2"
          >
            <span className="font-mono text-[9px] tracking-[0.16em] text-fg-3">{s.id}</span>
            <span className="mt-0.5 text-[11px] font-medium leading-tight tracking-tight text-fg">
              {s.short}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col justify-center gap-2 rounded-md border border-line bg-surface px-4 py-5 ${className}`}
      aria-label="WinToRTSP pipeline: capture, encode, RTSP server, web dashboard"
    >
      {STAGES.map((s, i) => (
        <div key={s.id}>
          <div className="flex items-center gap-3 rounded border border-line bg-bg px-3 py-2.5">
            <span className="font-mono text-[10px] tracking-widest text-fg-3">{s.id}</span>
            <span className="text-sm font-medium tracking-tight text-fg">{s.name}</span>
          </div>
          <p className="mt-1 pl-9 font-mono text-[11px] leading-relaxed text-fg-3">{s.detail}</p>
          {i < STAGES.length - 1 && (
            <div className="ml-[19px] h-3 w-px bg-line" aria-hidden="true" />
          )}
        </div>
      ))}
    </div>
  );
}
