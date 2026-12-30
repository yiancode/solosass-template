export default function DashboardLoading() {
  const stats = ["credits", "plan", "usage"];
  const rows = ["row-1", "row-2", "row-3"];

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:p-8 lg:py-10 animate-pulse">
      <div className="mb-6">
        <div className="h-8 w-64 bg-muted rounded" />
        <div className="h-4 w-48 max-w-full bg-muted rounded mt-2" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 mb-5">
        {stats.map((stat) => (
          <div
            key={stat}
            className="min-w-0 rounded-xl border p-4 sm:p-6 space-y-3 max-sm:first:col-span-2"
          >
            <div className="h-3 w-20 bg-muted rounded" />
            <div className="h-8 w-16 bg-muted rounded" />
            <div className="h-3 w-24 max-w-full bg-muted rounded" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mb-8">
        <div className="h-10 w-32 bg-muted rounded" />
        <div className="h-10 w-36 bg-muted rounded" />
      </div>
      <div className="rounded-lg border p-6 space-y-4">
        <div className="h-5 w-40 bg-muted rounded" />
        {rows.map((row) => (
          <div key={row} className="flex items-center justify-between py-2 border-b last:border-0">
            <div className="h-4 w-48 max-w-full bg-muted rounded" />
            <div className="h-4 w-20 bg-muted rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
