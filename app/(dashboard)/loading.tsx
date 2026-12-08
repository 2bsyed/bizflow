export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-6 animate-pulse" aria-busy="true" aria-label="Loading workspace">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-48 rounded bg-outline/70" />
          <div className="h-4 w-72 rounded bg-surface border border-outline" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded bg-surface border border-outline" />
          <div className="h-9 w-32 rounded bg-outline/70" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="px-5 py-4 bg-surface border border-outline rounded-md flex flex-col gap-2.5"
          >
            <div className="h-3 w-24 rounded bg-outline/60" />
            <div className="h-6 w-32 rounded bg-surface-subtle border border-outline" />
          </div>
        ))}
      </div>

      <div className="bg-surface border border-outline rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-outline bg-surface-subtle flex items-center justify-between gap-4">
          <div className="h-4 w-40 rounded bg-outline/60" />
          <div className="h-4 w-24 rounded bg-outline/60" />
        </div>
        <div className="divide-y divide-outline">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="px-4 py-3.5 grid grid-cols-4 gap-4 items-center">
              <div className="h-3.5 w-24 rounded bg-surface-subtle border border-outline" />
              <div className="h-3.5 w-36 rounded bg-surface-subtle border border-outline" />
              <div className="h-5 w-20 rounded-full bg-surface-subtle border border-outline" />
              <div className="h-3.5 w-20 rounded bg-surface-subtle border border-outline justify-self-end" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
