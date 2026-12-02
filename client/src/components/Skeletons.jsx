export function CardGridSkeleton({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card animate-pulse p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="h-5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-6 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="mb-4 h-3 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="card flex animate-pulse items-center justify-between gap-3 p-3.5"
        >
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-1.5">
              <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
          <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}
