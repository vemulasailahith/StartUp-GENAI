import { ArrowRight, MapPin, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
  getStatusBadgeVariant,
} from '../../utils/formatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

export function ProjectCard({ project, onEdit, onDelete }) {
  return (
    <Card
      surface="white"
      className="p-5 flex flex-col justify-between gap-4 hover:border-[#11120f]/40 transition-colors"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center rounded-md bg-[#eff1e8] px-2.5 py-1 text-[12px] font-medium text-[#454839]">
            {project.industry}
          </span>
          <Badge variant={getStatusBadgeVariant(project.status)}>
            {formatStatusLabel(project.status)}
          </Badge>
        </div>

        <div>
          <Link
            to={`/projects/${project.id}`}
            className="text-[17px] font-semibold leading-6 text-[#11120f] hover:underline underline-offset-4 line-clamp-1"
          >
            {project.title}
          </Link>
          <p className="mt-1.5 text-[13px] leading-[20px] text-[#454839] line-clamp-2">
            {project.description}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-[#e5e7df] pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#454839]">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin size={13} className="shrink-0" />
            <span className="truncate">{project.target_location}</span>
          </span>
          <span className="font-mono font-medium text-[#11120f]">
            {formatCurrency(project.initial_budget, project.currency)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] text-[#77796f]">
            Updated {formatDateTime(project.updated_at || project.created_at)}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(project)}
              className="rounded-lg p-1.5 text-[#454839] hover:bg-[#eff1e8] hover:text-[#11120f] transition-colors cursor-pointer"
              aria-label={`Edit ${project.title}`}
              title="Edit project"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(project)}
              className="rounded-lg p-1.5 text-[#454839] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
              aria-label={`Delete ${project.title}`}
              title="Delete project"
            >
              <Trash2 size={15} />
            </button>
            <Link
              to={`/projects/${project.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#11120f] px-3 py-1.5 text-[12px] font-medium text-[#c8ff00] hover:bg-[#20221c] transition-colors"
            >
              <span>Open</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>
    </Card>
  )
}
