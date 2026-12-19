/** The site mark: three bars of increasing height — a miniature commit graph. */
export function Mark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-raised" />
      <rect x="6.5" y="17" width="4" height="8" rx="1.2" className="fill-fg" opacity="0.45" />
      <rect x="14" y="11" width="4" height="14" rx="1.2" className="fill-fg" opacity="0.75" />
      <rect x="21.5" y="6" width="4" height="19" rx="1.2" className="fill-fg" />
    </svg>
  );
}
