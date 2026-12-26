import { ArrowRight, FolderPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  formatDateTime,
  formatStatusLabel,
  getStatusBadgeVariant,
} from '../../utils/formatters'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

export function RecentProjectsCard({ projects = [] }) {
  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#11120f]">
            Recent Projects
          </h2>
          <p className="text-[13px] text-[#454839]">
            Most recently updated startup workspaces
          </p>
        </div>
        <Link
          to="/projects"
          className="text-[13px] font-medium text-[#11120f] hover:underline underline-offset-4"
        >
          View all
        </Link>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-8 flex flex-col items-center text-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <FolderPlus size={20} />
          </div>
          <div>
            <p className="text-[15px] font-medium text-[#11120f]">
              No startup projects yet
            </p>
            <p className="mt-1 max-w-sm text-[13px] text-[#454839]">
              Create your first startup project to run AI validation, market
              research, financial modeling, and investor exports.
            </p>
          </div>
          <Link to="/projects" className="mt-1">
            <Button size="sm">
              <span>Create Startup</span>
              <ArrowRight size={15} />
            </Button>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[#e5e7df]">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="group flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1 transition-colors hover:bg-[#f7f8f3]/70 -mx-2 px-2 rounded-lg"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-[#11120f] group-hover:underline underline-offset-4">
                  {project.title}
                </p>
                <p className="mt-0.5 text-[12px] text-[#454839]">
                  Updated {formatDateTime(project.updated_at || project.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Badge variant={getStatusBadgeVariant(project.status)}>
                  {formatStatusLabel(project.status)}
                </Badge>
                <ArrowRight
                  size={15}
                  className="text-[#77796f] group-hover:text-[#11120f] transition-colors"
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </Card>
  )
}
