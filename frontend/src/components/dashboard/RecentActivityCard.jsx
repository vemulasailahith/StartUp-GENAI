import { Activity } from 'lucide-react'
import { formatDateTime } from '../../utils/formatters'
import { Card } from '../ui/Card'

export function RecentActivityCard({ activity = [] }) {
  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div>
        <h2 className="text-[16px] font-semibold text-[#11120f]">
          Recent Activity
        </h2>
        <p className="text-[13px] text-[#454839]">
          Latest updates across your startup projects
        </p>
      </div>

      {activity.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-6 flex flex-col items-center text-center gap-2">
          <Activity size={20} className="text-[#77796f]" />
          <p className="text-[14px] font-medium text-[#11120f]">
            No recent activity
          </p>
          <p className="text-[12px] text-[#454839]">
            Activity will appear here as you create and update startup projects.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#e5e7df]">
          {activity.map((item, index) => (
            <li
              key={`${item.entity_id}-${item.type}-${index}`}
              className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-[#11120f]">
                  {item.title}
                </p>
                <p className="mt-0.5 text-[12px] text-[#454839]">
                  {item.description}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-[#77796f]">
                {formatDateTime(item.timestamp)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
