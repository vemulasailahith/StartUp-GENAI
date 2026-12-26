export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-36 rounded-2xl bg-[#11120f]/15" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-[#e5e7df] bg-white p-5"
          >
            <div className="h-7 w-16 rounded bg-[#eff1e8]" />
            <div className="mt-3 h-4 w-28 rounded bg-[#eff1e8]" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 h-72 rounded-xl border border-[#e5e7df] bg-white p-6" />
        <div className="lg:col-span-5 h-72 rounded-xl border border-[#e5e7df] bg-white p-6" />
      </div>
    </div>
  )
}
