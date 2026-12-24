import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  FolderKanban,
  Layers,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProgressRing, SlimBarChart, type SlimBarDatum } from '../components/Charts'
import { ProjectModal } from '../components/ProjectModal'
import { ErrorBanner, LoadingCard, StatusPill } from '../components/UiPrimitives'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { ALL_PROJECT_STATUSES, formatRelative, getStatusMeta } from '../lib/format'
import type { UserDashboardResponse } from '../types/api'

const PIPELINE_SHORTCUTS = [
  { key: 'analysis', num: '01', label: 'Analysis' },
  { key: 'validate', num: '02', label: 'Validation' },
  { key: 'swot', num: '03', label: 'SWOT' },
  { key: 'research', num: '04', label: 'Research' },
  { key: 'competitors', num: '05', label: 'Competitors' },
  { key: 'canvas', num: '06', label: 'Canvas' },
  { key: 'finance', num: '07', label: 'Finance' },
  { key: 'business-plan', num: '08', label: 'Business Plan' },
]

export function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<UserDashboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  async function loadDashboard() {
    setLoading(true)
    setError(null)
    try {
      const res = await api.dashboard(8)
      setData(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load dashboard.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDashboard()
  }, [])

  const firstProject = data?.recent_projects?.[0]
  const counts = data?.projects_by_status ?? {}

  const filteredProjects = useMemo(() => {
    const list = data?.recent_projects ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (p) => p.title.toLowerCase().includes(q) || p.status.toLowerCase().includes(q)
    )
  }, [data, search])

  const chartData: SlimBarDatum[] = useMemo(() => {
    let maxVal = -1
    let maxIdx = 0
    const raw = ALL_PROJECT_STATUSES.map((status, idx) => {
      const v = counts[status] ?? 0
      if (v > maxVal) {
        maxVal = v
        maxIdx = idx
      }
      return {
        label: getStatusMeta(status).label.replace('In progress', 'Active'),
        value: v,
        hint: `${v} project${v === 1 ? '' : 's'}`,
      }
    })
    return raw.map((item, idx) => ({ ...item, highlight: idx === maxIdx }))
  }, [counts])

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || 'Founder'
  const validatedCount = (counts.validated ?? 0) + (counts.in_progress ?? 0)
  const completedCount = counts.completed ?? 0
  const draftCount = (counts.draft ?? 0) + (counts.analyzing ?? 0)

  return (
    <WorkspaceLayout
      title={`Welcome back, ${firstName}`}
      subtitle="Overview of your startup pipeline, reports, and recent activity"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Filter recent projects..."
      headerAction={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C0D12] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2130] transition cursor-pointer shadow-card"
        >
          <Plus className="w-3.5 h-3.5 text-[#C6F432]" />
          <span className="hidden sm:inline">New Project</span>
        </button>
      }
    >
      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}
      {loading ? (
        <LoadingCard label="Loading your founder workspace..." />
      ) : (
        <div className="space-y-6">
          {/* 4-up Real KPI Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Total Projects',
                value: data?.total_projects ?? 0,
                hint: 'Across your workspace',
                icon: FolderKanban,
                accent: 'bg-[#F6F7F9] text-[#0F1117]',
              },
              {
                label: 'In Validation & Active',
                value: validatedCount,
                hint: 'Validated or in progress',
                icon: Sparkles,
                accent: 'bg-[#F0F9D4] text-[#3F6A08]',
              },
              {
                label: 'Completed Plans',
                value: completedCount,
                hint: 'Marked investor-ready',
                icon: CheckCircle2,
                accent: 'bg-[#E6F8EE] text-[#0E7A45]',
              },
              {
                label: 'Draft & Analyzing',
                value: draftCount,
                hint: 'Early-stage ideas',
                icon: Layers,
                accent: 'bg-[#EEF2FF] text-[#4F46E5]',
              },
            ].map((kpi) => {
              const Icon = kpi.icon
              return (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white border border-[#E6E8EF] p-5 shadow-card flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#525866]">{kpi.label}</span>
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${kpi.accent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <p className="font-display text-3xl font-bold text-[#0F1117] tabular-nums leading-none">
                      {kpi.value}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#868C98]">{kpi.hint}</p>
                  </div>
                </div>
              )
            })}
          </section>

          {/* Featured Active Project Spotlight */}
          {firstProject ? (
            <section className="rounded-2xl bg-obsidian-glow text-white p-6 shadow-card border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-[#C6F432] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0C0D12]">
                    Active Project
                  </span>
                  <span className="text-xs text-[#9AA1B2]">
                    Updated {formatRelative(firstProject.updated_at)}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                  {firstProject.title}
                </h2>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {PIPELINE_SHORTCUTS.map((step) => (
                    <Link
                      key={step.key}
                      to={`/projects/${firstProject.id}?tab=${step.key}`}
                      className="rounded-lg bg-white/[0.08] border border-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#D6DAE4] hover:bg-[#C6F432] hover:text-[#0C0D12] hover:border-[#C6F432] transition"
                    >
                      <span className="font-mono opacity-60 mr-1">{step.num}</span>
                      {step.label}
                    </Link>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <Link
                  to={`/projects/${firstProject.id}?tab=business-plan`}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C6F432] px-4 py-2.5 text-xs font-bold text-[#0C0D12] hover:bg-[#d6f863] transition"
                >
                  <FileText className="w-4 h-4" />
                  <span>Open Business Plan</span>
                </Link>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl bg-obsidian-glow text-white p-8 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="font-display text-xl font-bold">Launch your first startup idea</h2>
                <p className="mt-1.5 text-sm text-[#B4BAC9]">
                  Create a project to unlock AI analysis, SWOT, live market research, Business
                  Model Canvas, deterministic financials, and a 12-section business plan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#C6F432] px-5 py-3 text-xs font-bold text-[#0C0D12] hover:bg-[#d6f863] transition cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Create Project</span>
              </button>
            </section>
          )}

          {/* Analytics Row */}
          <section className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5">
            <div className="rounded-2xl bg-white border border-[#E6E8EF] p-6 shadow-card">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F1117]">Projects by Lifecycle</h3>
                  <p className="text-xs text-[#868C98]">Hover any bar to inspect stage totals</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F9D4] px-2.5 py-1 text-[11px] font-semibold text-[#3F6A08] tabular-nums">
                  <TrendingUp className="w-3 h-3" /> {data?.total_projects ?? 0} total
                </span>
              </div>
              <SlimBarChart
                data={chartData}
                height={180}
                barWidth={16}
                valueFormatter={(v) => `${v} ${v === 1 ? 'project' : 'projects'}`}
              />
            </div>

            <div className="rounded-2xl bg-white border border-[#E6E8EF] p-6 shadow-card flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F1117]">Recent Activity</h3>
                  <p className="text-xs text-[#868C98]">Latest updates across your projects</p>
                </div>
              </div>
              {(data?.recent_activity?.length ?? 0) === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-[#868C98]">
                  <p>No activity recorded yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="mt-3 rounded-xl bg-[#0C0D12] px-4 py-2 font-semibold text-white cursor-pointer"
                  >
                    Create first project
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#F0F2F6] overflow-y-auto max-h-[250px] pr-1">
                  {data!.recent_activity.slice(0, 6).map((item, idx) => (
                    <Link
                      key={`${item.entity_id}-${idx}`}
                      to={
                        item.type.includes('project') ? `/projects/${item.entity_id}` : '/projects'
                      }
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:opacity-80 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#F6F7F9] border border-[#E6E8EF] text-[#0F1117] flex items-center justify-center shrink-0 text-[10px] font-mono font-bold">
                          {item.type.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0F1117] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#868C98] truncate">
                            {item.description} · {formatRelative(item.timestamp)}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#868C98] shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Projects List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0F1117]">Your Startup Projects</h2>
                <p className="text-xs text-[#868C98]">
                  Jump back into any venture workspace or start a new concept
                </p>
              </div>
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F1117] hover:text-[#4F46E5] transition"
              >
                View all <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="rounded-2xl bg-white border border-dashed border-[#D6DAE4] p-10 text-center">
                <p className="text-sm font-semibold text-[#0F1117]">
                  {search ? 'No matching projects' : 'No startup projects yet'}
                </p>
                <p className="text-xs text-[#868C98] mt-1">
                  {search
                    ? 'Try clearing your filter query.'
                    : 'Create your first startup idea to run the full 8-module AI pipeline.'}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[#E6E8EF] shadow-card overflow-hidden">
                <div className="divide-y divide-[#F0F2F6]">
                  {filteredProjects.map((proj) => {
                    const meta = getStatusMeta(proj.status)
                    return (
                      <Link
                        key={proj.id}
                        to={`/projects/${proj.id}`}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 px-5 py-4 hover:bg-[#F9FAFB] transition group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] text-[#0F1117] group-hover:bg-[#C6F432] group-hover:border-[#C6F432] flex items-center justify-center shrink-0 transition">
                            <FolderKanban className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F1117] truncate">
                              {proj.title}
                            </p>
                            <p className="text-[11px] text-[#868C98]">
                              Updated {formatRelative(proj.updated_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 ml-auto">
                          <StatusPill status={proj.status} />
                          <ProgressRing
                            percent={meta.progress}
                            size={32}
                            color={meta.progress >= 100 ? '#16A34A' : '#6366F1'}
                            label={`${meta.progress}%`}
                          />
                          <ArrowRight className="w-4 h-4 text-[#868C98] group-hover:text-[#0F1117] group-hover:translate-x-0.5 transition" />
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {showCreate && (
        <ProjectModal
          onClose={() => setShowCreate(false)}
          onSaved={(project) => {
            setShowCreate(false)
            navigate(`/projects/${project.id}`)
          }}
        />
      )}
    </WorkspaceLayout>
  )
}
