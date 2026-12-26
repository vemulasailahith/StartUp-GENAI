import { AlertCircle, ArrowRight, Plus, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api/client'
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton'
import { RecentActivityCard } from '../components/dashboard/RecentActivityCard'
import { RecentProjectsCard } from '../components/dashboard/RecentProjectsCard'
import { StatusBreakdownCard } from '../components/dashboard/StatusBreakdownCard'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { KpiCard } from '../components/ui/KpiCard'
import { useAuth } from '../context/useAuth'
import { formatStatusLabel, getStatusBadgeVariant } from '../utils/formatters'

export function DashboardPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const handleRetry = useCallback(() => {
    setError('')
    setLoading(true)
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    dashboardApi
      .getSummary(5)
      .then((data) => {
        if (!cancelled) {
          setDashboard(data)
          setError('')
        }
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setError(err?.message || 'Failed to load dashboard data.')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, reloadTick])

  if (loading && !dashboard) {
    return <DashboardSkeleton />
  }

  if (error && !dashboard) {
    return (
      <div className="flex flex-col gap-6 animate-fade-up">
        <Card surface="white" className="p-6 sm:p-8 flex flex-col items-start gap-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertCircle size={20} />
            <h1 className="text-[18px] font-semibold">
              Unable to load your dashboard
            </h1>
          </div>
          <p className="text-[14px] text-[#454839]">{error}</p>
          <Button variant="dark" size="sm" onClick={handleRetry}>
            <RefreshCw size={15} />
            <span>Retry</span>
          </Button>
        </Card>
      </div>
    )
  }

  const totalProjects = dashboard?.total_projects ?? 0
  const projectsByStatus = dashboard?.projects_by_status ?? {}
  const recentProjects = dashboard?.recent_projects ?? []
  const recentActivity = dashboard?.recent_activity ?? []
  const quickAccessProjects = dashboard?.quick_access_projects ?? []

  const validatedOrCompleted =
    (projectsByStatus.validated ?? 0) + (projectsByStatus.completed ?? 0)
  const activeCount =
    (projectsByStatus.analyzing ?? 0) + (projectsByStatus.in_progress ?? 0)
  const draftCount = projectsByStatus.draft ?? 0

  const firstName = user?.full_name?.trim()?.split(/\s+/)[0]

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#20221c] bg-[#11120f] p-6 sm:p-8 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex flex-col gap-2">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#454839] bg-[#20221c] px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-[#c8ff00]" />
              <span className="text-[11px] font-medium tracking-[0.1px] text-[#d9ff75]">
                Founder Overview
              </span>
            </div>
            <h1 className="text-[26px] sm:text-[32px] font-semibold leading-tight tracking-[-0.4px]">
              {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
            </h1>
            <p className="max-w-xl text-[14px] leading-[22px] text-[#e1e4cf]">
              Track your startup pipeline, jump back into active workspaces, or
              launch a new venture analysis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link to="/projects">
              <Button size="md">
                <Plus size={16} />
                <span>Create Startup</span>
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={handleRetry}>
            <RefreshCw size={14} />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* KPI Row */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          value={totalProjects}
          label="Total Startup Projects"
          sublabel="Scoped to your account"
        />
        <KpiCard
          value={draftCount}
          label="Drafts"
          sublabel="Ready for initial analysis"
        />
        <KpiCard
          value={activeCount}
          label="Analyzing / In Progress"
          sublabel="Active venture workflows"
        />
        <KpiCard
          value={validatedOrCompleted}
          label="Validated / Completed"
          sublabel="Investor-ready milestones"
        />
      </section>

      {/* Main Content Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <RecentProjectsCard projects={recentProjects} />

          {quickAccessProjects.length > 0 && (
            <Card surface="white" className="p-6 flex flex-col gap-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#11120f]">
                  Quick Access
                </h2>
                <p className="text-[13px] text-[#454839]">
                  Jump directly to a startup workspace
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {quickAccessProjects.map((project) => (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="group flex items-center justify-between gap-3 rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-4 py-3 hover:border-[#11120f] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[#11120f]">
                        {project.title}
                      </p>
                      <div className="mt-1">
                        <Badge
                          variant={getStatusBadgeVariant(project.status)}
                          className="px-2 py-0.5 text-[11px]"
                        >
                          {formatStatusLabel(project.status)}
                        </Badge>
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
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-6">
          <StatusBreakdownCard
            projectsByStatus={projectsByStatus}
            totalProjects={totalProjects}
          />
          <RecentActivityCard activity={recentActivity} />
        </div>
      </section>
    </div>
  )
}
