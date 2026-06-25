export default function AdminLoading() {
  const stats = ["users", "subscriptions", "requests", "revenue"];
  const rows = ["row-1", "row-2", "row-3", "row-4", "row-5"];

  return (
    <div className="p-6 space-y-6 animate-pulse">
      <div>
        <div className="h-7 w-32 bg-muted rounded" />
        <div className="h-4 w-24 bg-muted rounded mt-2" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat} className="rounded-lg border p-6 space-y-3">
            <div className="h-3 w-20 bg-muted rounded" />
            <div className="h-8 w-12 bg-muted rounded" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border p-6 space-y-4">
        <div className="h-5 w-40 bg-muted rounded" />
        <div className="rounded-lg border overflow-hidden">
          <div className="h-10 bg-muted/50" />
          {rows.map((row) => (
            <div key={row} className="flex items-center gap-4 px-4 py-3 border-t">
              <div className="h-4 w-20 bg-muted rounded" />
              <div className="h-4 w-24 bg-muted rounded" />
              <div className="h-4 w-16 bg-muted rounded" />
              <div className="h-4 w-12 bg-muted rounded ml-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
