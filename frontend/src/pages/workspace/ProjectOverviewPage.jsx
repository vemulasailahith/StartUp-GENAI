import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  FileText,
  Globe,
  IndianRupee,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
  getStatusBadgeVariant,
} from '../../utils/formatters'

const QUICK_ACTIONS = [
  {
    label: 'Analyze Idea',
    path: 'idea-analysis',
    icon: Lightbulb,
    desc: 'Problem, USP & target segments',
  },
  {
    label: 'Validate Idea',
    path: 'idea-validation',
    icon: ShieldCheck,
    desc: 'Feasibility score & risk audit',
  },
  {
    label: 'Research Market',
    path: 'market-research',
    icon: Globe,
    desc: 'Trends, personas & sources',
  },
  {
    label: 'Build Business Plan',
    path: 'business-plan',
    icon: FileText,
    desc: '12-section investor narrative',
  },
  {
    label: 'View Financial Planning',
    path: 'financial-planning',
    icon: IndianRupee,
    desc: 'INR unit economics & break-even',
  },
]

export function ProjectOverviewPage() {
  const { project, reportsData, milestonesData } = useOutletContext()

  const progress = milestonesData?.progress ?? null
  const recentReports = reportsData?.items ?? []
  const totalReports = reportsData?.total ?? 0
  const recentMilestones = (milestonesData?.items ?? []).slice(0, 4)

  return (
    <div className="flex flex-col gap-6">
      {/* Key Project Attributes */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card surface="white" className="p-5">
          <p className="text-[12px] font-medium text-[#454839]">Initial Budget</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-[#11120f]">
            {formatCurrency(project.initial_budget, project.currency)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[#77796f]">
            Currency: {project.currency}
          </p>
        </Card>

        <Card surface="white" className="p-5">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#454839]">
            <MapPin size={13} />
            <span>Target Location</span>
          </p>
          <p className="mt-1 text-[15px] font-medium text-[#11120f]">
            {project.target_location}
          </p>
        </Card>

        <Card surface="white" className="p-5">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#454839]">
            <Users size={13} />
            <span>Target Customers</span>
          </p>
          <p className="mt-1 text-[15px] font-medium text-[#11120f]">
            {project.target_customers}
          </p>
        </Card>

        <Card surface="white" className="p-5">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#454839]">
            <Calendar size={13} />
            <span>Timeline</span>
          </p>
          <p className="mt-1 text-[13px] font-medium text-[#11120f]">
            Created{' '}
            <span className="font-mono">
              {formatDateTime(project.created_at)}
            </span>
          </p>
          <p className="mt-0.5 text-[12px] text-[#454839]">
            Updated{' '}
            <span className="font-mono">
              {formatDateTime(project.updated_at || project.created_at)}
            </span>
          </p>
        </Card>
      </section>

      {/* Main Content Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Idea Summary */}
          <Card surface="white" className="p-6 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#11120f]">
                Startup Idea Overview
              </h2>
              <Badge variant={getStatusBadgeVariant(project.status)}>
                {formatStatusLabel(project.status)}
              </Badge>
            </div>
            <p className="text-[14px] leading-[23px] text-[#454839] whitespace-pre-line">
              {project.description}
            </p>
            <div className="border-t border-[#e5e7df] pt-3 flex flex-wrap gap-4 text-[12px] text-[#454839]">
              <span>
                Industry:{' '}
                <strong className="font-medium text-[#11120f]">
                  {project.industry}
                </strong>
              </span>
              <span>
                Saved Reports:{' '}
                <strong className="font-mono font-medium text-[#11120f]">
                  {totalReports}
                </strong>
              </span>
            </div>
          </Card>

          {/* Quick Actions */}
          <Card surface="white" className="p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#11120f]">
                Workspace Quick Actions
              </h2>
              <p className="text-[13px] text-[#454839]">
                Jump directly to a venture module
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {QUICK_ACTIONS.map(({ label, path, icon: Icon, desc }) => (
                <Link
                  key={path}
                  to={`/projects/${project.id}/${path}`}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-3.5 hover:border-[#11120f] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#11120f] text-[#c8ff00]">
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#11120f]">
                        {label}
                      </p>
                      <p className="truncate text-[12px] text-[#454839]">
                        {desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    size={15}
                    className="shrink-0 text-[#77796f] group-hover:text-[#11120f]"
                  />
                </Link>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Column: Real Milestone Progress & Saved Activity */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <Card surface="white" className="p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-[#11120f]">
                  Milestone Progress
                </h2>
                <p className="text-[13px] text-[#454839]">
                  Derived from saved project milestones
                </p>
              </div>
              <Link
                to={`/projects/${project.id}/milestones`}
                className="text-[12px] font-medium text-[#11120f] hover:underline underline-offset-4"
              >
                Open
              </Link>
            </div>

            {!progress || progress.total === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-5 text-[13px] text-[#454839]">
                No milestones recorded yet. Milestone progress will appear here
                once milestones are created.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#11120f]">
                    {progress.completed} of {progress.total} completed
                  </span>
                  <span className="font-mono font-semibold text-[#11120f]">
                    {Math.round(progress.completion_percent)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eff1e8]">
                  <div
                    className="h-full rounded-full bg-[#11120f]"
                    style={{ width: `${progress.completion_percent}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-[12px] text-[#454839]">
                  <div>
                    In progress:{' '}
                    <span className="font-mono font-medium text-[#11120f]">
                      {progress.in_progress}
                    </span>
                  </div>
                  <div>
                    Pending:{' '}
                    <span className="font-mono font-medium text-[#11120f]">
                      {progress.pending}
                    </span>
                  </div>
                  <div>
                    Blocked:{' '}
                    <span className="font-mono font-medium text-[#11120f]">
                      {progress.blocked}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </Card>

          <Card surface="white" className="p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-[#11120f]">
                  Saved Reports &amp; Milestones
                </h2>
                <p className="text-[13px] text-[#454839]">
                  Recent artifacts stored for this project
                </p>
              </div>
              <Link
                to={`/projects/${project.id}/reports`}
                className="text-[12px] font-medium text-[#11120f] hover:underline underline-offset-4"
              >
                All reports
              </Link>
            </div>

            {recentReports.length === 0 && recentMilestones.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-5 text-[13px] text-[#454839]">
                No saved reports or milestones for this project yet.
              </div>
            ) : (
              <ul className="divide-y divide-[#e5e7df]">
                {recentReports.map((rep) => (
                  <li
                    key={`rep-${rep.id}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText size={15} className="shrink-0 text-[#454839]" />
                      <span className="truncate text-[13px] font-medium text-[#11120f]">
                        {formatStatusLabel(rep.report_type)}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#77796f]">
                      {formatDateTime(rep.updated_at || rep.created_at)}
                    </span>
                  </li>
                ))}
                {recentMilestones.map((ms) => (
                  <li
                    key={`ms-${ms.id}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        size={15}
                        className="shrink-0 text-[#454839]"
                      />
                      <span className="truncate text-[13px] font-medium text-[#11120f]">
                        {ms.title}
                      </span>
                    </div>
                    <Badge
                      variant={getStatusBadgeVariant(ms.status)}
                      className="px-2 py-0.5 text-[11px]"
                    >
                      {formatStatusLabel(ms.status)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </section>
    </div>
  )
}
