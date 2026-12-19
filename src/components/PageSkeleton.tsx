import { Mark } from "./Mark";

/** Route-level skeleton: mirrors the header, hero and content column of a project page. */
export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5">
      <div className="flex h-14 items-center justify-between border-b border-line">
        <div className="flex items-center gap-2.5">
          <Mark className="h-6 w-6" />
          <div className="skeleton h-3 w-20" />
        </div>
        <div className="skeleton h-3 w-28" />
      </div>

      <div className="skeleton mt-8 h-3 w-32" />

      <div className="mt-6 grid gap-8 border-b border-line pb-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <div className="skeleton h-9 w-64" />
          <div className="skeleton mt-5 h-4 w-full max-w-xl" />
          <div className="skeleton mt-2.5 h-4 w-4/5 max-w-lg" />
          <div className="mt-7 flex gap-4">
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-4 w-24" />
            <div className="skeleton h-4 w-24" />
          </div>
          <div className="mt-7 flex gap-3">
            <div className="skeleton h-9 w-40" />
            <div className="skeleton h-9 w-36" />
          </div>
        </div>
        <div className="skeleton aspect-video w-full" />
      </div>

      <div className="mt-8 flex gap-2">
        <div className="skeleton h-9 w-24" />
        <div className="skeleton h-9 w-28" />
        <div className="skeleton h-9 w-32" />
      </div>

      <div className="grid gap-10 pb-24 pt-8 lg:grid-cols-[210px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <div className="skeleton mb-4 h-3 w-24" />
          <div className="skeleton h-3 w-full" />
          <div className="skeleton mt-2.5 h-3 w-11/12" />
          <div className="skeleton mt-2.5 h-3 w-10/12" />
          <div className="skeleton mt-2.5 h-3 w-11/12" />
          <div className="skeleton mt-6 h-3 w-full" />
          <div className="skeleton mt-2.5 h-3 w-9/12" />
        </div>
        <div>
          <div className="skeleton h-7 w-2/3" />
          <div className="skeleton mt-6 h-4 w-full" />
          <div className="skeleton mt-2.5 h-4 w-full" />
          <div className="skeleton mt-2.5 h-4 w-5/6" />
          <div className="skeleton mt-8 h-40 w-full" />
          <div className="skeleton mt-6 h-4 w-full" />
          <div className="skeleton mt-2.5 h-4 w-4/5" />
        </div>
      </div>
    </div>
  );
}
