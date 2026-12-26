import { Card } from '../ui/Card'
import { formatStatusLabel } from '../../utils/formatters'

const STATUS_ORDER = [
  'draft',
  'analyzing',
  'validated',
  'in_progress',
  'completed',
  'archived',
]

export function StatusBreakdownCard({ projectsByStatus = {}, totalProjects = 0 }) {
  const entries = Object.entries(projectsByStatus)
    .filter(([, count]) => typeof count === 'number' && count > 0)
    .sort(([a], [b]) => {
      const idxA = STATUS_ORDER.indexOf(a)
      const idxB = STATUS_ORDER.indexOf(b)
      if (idxA === -1 && idxB === -1) return a.localeCompare(b)
      if (idxA === -1) return 1
      if (idxB === -1) return -1
      return idxA - idxB
    })

  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-[#11120f]">
            Projects by Status
          </h2>
          <p className="text-[13px] text-[#454839]">
            Distribution across your startup pipeline
          </p>
        </div>
        <span className="font-mono text-[13px] font-medium text-[#454839]">
          {totalProjects} total
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-5 text-[13px] text-[#454839]">
          Status breakdown will appear once you create your first startup project.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {entries.map(([status, count]) => {
            const pct = totalProjects > 0 ? Math.round((count / totalProjects) * 100) : 0
            return (
              <div key={status} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#11120f]">
                    {formatStatusLabel(status)}
                  </span>
                  <span className="font-mono text-[#454839]">
                    {count} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#eff1e8]">
                  <div
                    className="h-full rounded-full bg-[#11120f] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
