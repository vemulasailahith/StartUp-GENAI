import {
  ArrowRight,
  BarChart3,
  FolderKanban,
  Globe,
  Plus,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SlimBarChart, type SlimBarDatum } from '../components/Charts'
import { ProjectModal } from '../components/ProjectModal'
import {
  ErrorBanner,
  LoadingCard,
  MiniCalendar,
  StatusPill,
} from '../components/UiPrimitives'
import { ProgressRing } from '../components/Charts'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { useAuth } from '../context/AuthContext'
import { api, ApiError } from '../lib/api'
import { ALL_PROJECT_STATUSES, formatRelative, getStatusMeta } from '../lib/format'
import type { UserDashboardResponse } from '../types/api'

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

  const firstProjectId = data?.recent_projects?.[0]?.id

  const filteredProjects = useMemo(() => {
    const list = data?.recent_projects ?? []
    const q = search.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (p) => p.title.toLowerCase().includes(q) || p.status.toLowerCase().includes(q)
    )
  }, [data, search])

  const chartData: SlimBarDatum[] = useMemo(() => {
    const counts = data?.projects_by_status ?? {}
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
  }, [data])

  const firstName = user?.full_name?.trim().split(/\s+/)[0] || 'Founder'

  return (
    <WorkspaceLayout
      title={`Welcome back, ${firstName} 👋`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search your projects..."
      headerAction={
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151621] px-4 py-2 text-xs font-semibold text-white hover:bg-[#232536] transition cursor-pointer shadow-card"
        >
          <Plus className="w-3.5 h-3.5 text-[#C8F928]" />
          <span className="hidden sm:inline">New Project</span>
        </button>
      }
    >
      {error && <ErrorBanner message={error} onRetry={loadDashboard} />}
      {loading ? (
        <LoadingCard label="Loading your founder workspace..." />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
          {/* Center Column (Eduplex layout) */}
          <div className="flex flex-col gap-5 min-w-0">
            {/* 3-up Quick Startup Modules */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-[#111318]">Active Startup Modules</h2>
                <Link
                  to="/projects"
                  className="text-xs font-medium text-[#5A6070] hover:text-[#111318]"
                >
                  View all projects
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Idea Validation',
                    sub: `${data?.total_projects ?? 0} total projects`,
                    metaLbl: 'Engine',
                    metaVal: 'AI Scored',
                    badge: 'Ready',
                    tint: 'bg-[#FDECE6] text-[#DE6B47]',
                    icon: Sparkles,
                    to: firstProjectId ? `/projects/${firstProjectId}?tab=validate` : '/projects',
                  },
                  {
                    title: 'Market Research',
                    sub: 'Grounded web citations',
                    metaLbl: 'Provider',
                    metaVal: 'Tavily Live',
                    badge: 'Verified',
                    tint: 'bg-[#ECFAD4] text-[#4F7F0F]',
                    icon: Globe,
                    to: firstProjectId ? `/projects/${firstProjectId}?tab=research` : '/projects',
                  },
                  {
                    title: 'Financial Plan',
                    sub: 'Low · Mid · High scenarios',
                    metaLbl: 'Math',
                    metaVal: 'Decimal INR',
                    badge: 'Exact',
                    tint: 'bg-[#EEEAFD] text-[#6E56CF]',
                    icon: BarChart3,
                    to: firstProjectId ? `/projects/${firstProjectId}?tab=finance` : '/projects',
                  },
                ].map((mod) => {
                  const Icon = mod.icon
                  return (
                    <Link
                      key={mod.title}
                      to={mod.to}
                      className="rounded-3xl bg-white border border-[#E6E8EE] p-5 shadow-card hover:shadow-float hover:-translate-y-0.5 transition flex flex-col gap-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${mod.tint}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#111318] truncate">{mod.title}</h3>
                          <p className="text-[11px] text-[#8A90A2] truncate">{mod.sub}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div>
                          <p className="text-[10px] text-[#8A90A2]">{mod.metaLbl}</p>
                          <p className="text-xs font-semibold text-[#111318]">{mod.metaVal}</p>
                        </div>
                        <span className="rounded-full bg-[#F8F9FB] border border-[#E6E8EE] px-2.5 py-1 text-[10px] font-semibold text-[#17B26A]">
                          {mod.badge}
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>

            {/* Analytics Row: Slim Bar Chart + Workflow Timeline */}
            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-4">
              <div className="rounded-3xl bg-white border border-[#E6E8EE] p-5 shadow-card">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-base font-semibold text-[#111318]">Projects by Status</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFAD4] px-2.5 py-1 text-[10px] font-semibold text-[#4F7F0F]">
                    <TrendingUp className="w-3 h-3" /> {data?.total_projects ?? 0} total
                  </span>
                </div>
                <p className="text-xs text-[#8A90A2]">Hover any bar to inspect lifecycle counts</p>
                <SlimBarChart
                  data={chartData}
                  height={168}
                  barWidth={11}
                  valueFormatter={(v) => `${v} ${v === 1 ? 'project' : 'projects'}`}
                />
              </div>

              <div className="rounded-3xl bg-white border border-[#E6E8EE] p-5 shadow-card flex flex-col">
                <h3 className="text-base font-semibold text-[#111318] mb-3">Recent Activity</h3>
                {(data?.recent_activity?.length ?? 0) === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-[#8A90A2]">
                    <p>No activity recorded yet.</p>
                    <button
                      type="button"
                      onClick={() => setShowCreate(true)}
                      className="mt-3 rounded-full bg-[#C8F928] px-4 py-1.5 font-semibold text-[#151621] cursor-pointer"
                    >
                      Create your first project
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[260px] pr-1">
                    {data!.recent_activity.slice(0, 6).map((item, idx) => (
                      <Link
                        key={`${item.entity_id}-${idx}`}
                        to={item.type.includes('project') ? `/projects/${item.entity_id}` : '/projects'}
                        className="flex items-center justify-between gap-3 rounded-2xl p-2 hover:bg-[#F8F9FB] transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold ${
                              idx % 3 === 0
                                ? 'bg-[#FDECE6] text-[#DE6B47]'
                                : idx % 3 === 1
                                  ? 'bg-[#EEEAFD] text-[#6E56CF]'
                                  : 'bg-[#ECFAD4] text-[#4F7F0F]'
                            }`}
                          >
                            {item.type.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111318] truncate">
                              {item.title}
                            </p>
                            <p className="text-[10px] text-[#8A90A2] truncate">
                              {item.description} · {formatRelative(item.timestamp)}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#8A90A2] shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Your Startup Projects with Circular Progress Rings */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-[#111318]">Your Startup Projects</h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="w-7 h-7 rounded-full bg-[#C8F928] text-[#151621] flex items-center justify-center hover:scale-105 transition cursor-pointer"
                  aria-label="Create project"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-3xl bg-white border border-dashed border-[#D8DCE6] p-10 text-center shadow-card">
                  <div className="w-11 h-11 rounded-2xl bg-[#ECFAD4] text-[#4F7F0F] mx-auto flex items-center justify-center mb-3">
                    <FolderKanban className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#111318]">
                    {search ? 'No matching projects' : 'No startup projects yet'}
                  </p>
                  <p className="text-xs text-[#8A90A2] mt-1">
                    {search
                      ? 'Try a different keyword.'
                      : 'Create a project to unlock AI analysis, SWOT, research, canvas, finance & business plan.'}
                  </p>
                  {!search && (
                    <button
                      type="button"
                      onClick={() => setShowCreate(true)}
                      className="mt-4 rounded-full bg-[#151621] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Create Startup Project
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredProjects.map((proj, idx) => {
                    const meta = getStatusMeta(proj.status)
                    return (
                      <Link
                        key={proj.id}
                        to={`/projects/${proj.id}`}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 rounded-3xl bg-white border border-[#E6E8EE] px-5 py-4 shadow-card hover:shadow-float transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                              idx % 2 === 0
                                ? 'bg-[#EEEAFD] text-[#6E56CF]'
                                : 'bg-[#FDECE6] text-[#DE6B47]'
                            }`}
                          >
                            <FolderKanban className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111318] truncate">
                              {proj.title}
                            </p>
                            <p className="text-[11px] text-[#8A90A2]">
                              Updated {formatRelative(proj.updated_at)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 ml-auto">
                          <StatusPill status={proj.status} />
                          <ProgressRing
                            percent={meta.progress}
                            size={34}
                            color={meta.progress >= 100 ? '#17B26A' : '#6F2CF4'}
                            label={`${meta.progress}%`}
                          />
                        </div>
                      </Link>
                    )
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Rail (Eduplex Dark Promo Card + Calendar + Quick Access Pipeline) */}
          <aside className="flex flex-col gap-5">
            <div className="rounded-3xl bg-[#151621] text-white p-6 shadow-card">
              <h3 className="text-lg font-semibold">Business Plan AI</h3>
              <p className="mt-1.5 text-xs text-[#B4BAC9] leading-relaxed">
                Combine saved upstream analysis, verified web citations, and deterministic
                financial scenarios into a 12-section investor plan.
              </p>
              <Link
                to={firstProjectId ? `/projects/${firstProjectId}?tab=business-plan` : '/projects'}
                className="mt-5 inline-flex items-center rounded-full bg-[#C8F928] px-5 py-2.5 text-xs font-semibold text-[#151621] hover:bg-[#d6ff52] transition"
              >
                Open Plan Builder
              </Link>
            </div>

            <MiniCalendar />

            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-[#111318]">Quick Access</h3>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="w-6 h-6 rounded-full bg-[#C8F928] text-[#151621] flex items-center justify-center cursor-pointer"
                  aria-label="Quick add project"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {(data?.quick_access_projects?.length ?? 0) === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E6E8EE] p-4 text-xs text-[#8A90A2]">
                  Your recent projects will appear here for one-click access.
                </div>
              ) : (
                data!.quick_access_projects.slice(0, 4).map((p) => (
                  <Link
                    key={p.id}
                    to={`/projects/${p.id}`}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-[#E6E8EE] px-4 py-3 shadow-card hover:border-[#C8F928] transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111318] truncate">{p.title}</p>
                      <p className="text-[10px] text-[#8A90A2]">
                        {formatRelative(p.updated_at)}
                      </p>
                    </div>
                    <StatusPill status={p.status} />
                  </Link>
                ))
              )}
            </div>
          </aside>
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
