export default function AppRouteLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading page">
      <div className="flex items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-40 rounded skeleton" />
          <div className="h-4 w-64 max-w-[75vw] rounded skeleton" />
        </div>
        <div className="h-9 w-28 rounded-lg skeleton" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <div key={item} className="h-24 rounded-xl skeleton" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-[320px] rounded-xl skeleton lg:col-span-2" />
        <div className="h-[320px] rounded-xl skeleton" />
      </div>
      <div className="h-[280px] rounded-xl skeleton" />
    </div>
  );
}
