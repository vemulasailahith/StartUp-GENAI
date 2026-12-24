import { ArrowRight, FolderKanban, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ProjectModal } from '../components/ProjectModal'
import { ErrorBanner, LoadingCard, StatusPill } from '../components/UiPrimitives'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { api, ApiError } from '../lib/api'
import {
  ALL_PROJECT_STATUSES,
  formatMoney,
  formatRelative,
  getStatusMeta,
} from '../lib/format'
import type { ProjectResponse, ProjectSortField, ProjectStatus, SortOrder } from '../types/api'

export function ProjectsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const [projects, setProjects] = useState<ProjectResponse[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | ''>('')
  const [industryFilter, setIndustryFilter] = useState('')
  const [sortBy, setSortBy] = useState<ProjectSortField>('updated_at')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(searchParams.get('new') === '1')
  const [editing, setEditing] = useState<ProjectResponse | null>(null)

  async function fetchList(nextPage = page) {
    setLoading(true)
    setError(null)
    try {
      const res = await api.listProjects({
        status: statusFilter,
        industry: industryFilter,
        page: nextPage,
        limit: 9,
        sort_by: sortBy,
        sort_order: sortOrder,
      })
      setProjects(res.items)
      setTotal(res.total)
      setPages(Math.max(1, res.pages))
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load projects.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchList(page)
  }, [page, statusFilter, industryFilter, sortBy, sortOrder])

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditing(null)
      setModalOpen(true)
    }
  }, [searchParams])

  const visibleProjects = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return projects
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.industry.toLowerCase().includes(q)
    )
  }, [projects, search])

  async function handleDelete(project: ProjectResponse) {
    if (!window.confirm(`Delete "${project.title}"? This action cannot be undone.`)) return
    try {
      await api.deleteProject(project.id)
      await fetchList(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to delete project.')
    }
  }

  function closeModal() {
    setModalOpen(false)
    setEditing(null)
    if (searchParams.get('new')) {
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }

  return (
    <WorkspaceLayout
      title="Projects"
      subtitle={`${total} startup ${total === 1 ? 'idea' : 'ideas'} in your workspace`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search loaded projects..."
      headerAction={
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0C0D12] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E2130] transition cursor-pointer shadow-card"
        >
          <Plus className="w-3.5 h-3.5 text-[#C6F432]" />
          <span>New Project</span>
        </button>
      }
    >
      <div className="space-y-5">
        {/* Clean Filter Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => {
                setPage(1)
                setStatusFilter('')
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                statusFilter === ''
                  ? 'bg-[#0C0D12] text-[#C6F432]'
                  : 'bg-white border border-[#E6E8EF] text-[#525866] hover:text-[#0F1117]'
              }`}
            >
              All
            </button>
            {ALL_PROJECT_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setPage(1)
                  setStatusFilter(s)
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  statusFilter === s
                    ? 'bg-[#0C0D12] text-[#C6F432]'
                    : 'bg-white border border-[#E6E8EF] text-[#525866] hover:text-[#0F1117]'
                }`}
              >
                {getStatusMeta(s).label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={industryFilter}
              onChange={(e) => {
                setPage(1)
                setIndustryFilter(e.target.value)
              }}
              placeholder="Industry filter..."
              className="rounded-xl border border-[#E6E8EF] bg-white px-3.5 py-2 text-xs text-[#0F1117] focus:outline-none focus:border-[#0C0D12] w-40"
            />

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split(':') as [ProjectSortField, SortOrder]
                setSortBy(field)
                setSortOrder(order)
                setPage(1)
              }}
              className="rounded-xl border border-[#E6E8EF] bg-white px-3 py-2 text-xs font-medium text-[#0F1117] focus:outline-none focus:border-[#0C0D12]"
            >
              <option value="updated_at:desc">Recently updated</option>
              <option value="created_at:desc">Newest created</option>
              <option value="title:asc">Title (A–Z)</option>
              <option value="initial_budget:desc">Highest budget</option>
              <option value="initial_budget:asc">Lowest budget</option>
            </select>
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => fetchList(page)} />}

        {loading ? (
          <LoadingCard label="Loading projects..." />
        ) : visibleProjects.length === 0 ? (
          <div className="rounded-2xl bg-white border border-dashed border-[#D6DAE4] p-14 text-center">
            <div className="w-11 h-11 rounded-xl bg-[#F0F9D4] text-[#3F6A08] mx-auto flex items-center justify-center mb-3">
              <FolderKanban className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#0F1117]">No projects found</h3>
            <p className="text-sm text-[#868C98] mt-1 max-w-md mx-auto">
              Create a startup idea to generate AI validation, SWOT, Tavily market research,
              Business Model Canvas, financials, and a 12-section business plan.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
              className="mt-5 rounded-xl bg-[#0C0D12] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer hover:bg-[#1E2130] transition"
            >
              Create project
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleProjects.map((project) => {
                const meta = getStatusMeta(project.status)
                return (
                  <div
                    key={project.id}
                    className="rounded-2xl bg-white border border-[#E6E8EF] p-5 shadow-card hover:border-[#0C0D12]/25 hover:shadow-float transition flex flex-col h-full"
                  >
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <span className="rounded-md bg-[#F6F7F9] border border-[#E6E8EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#525866]">
                        {project.industry}
                      </span>
                      <StatusPill status={project.status} />
                    </div>

                    <Link
                      to={`/projects/${project.id}`}
                      className="font-display text-base font-bold text-[#0F1117] hover:text-[#4F46E5] transition line-clamp-1"
                    >
                      {project.title}
                    </Link>
                    <p className="mt-1.5 text-xs text-[#525866] line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>

                    <div className="mt-4 flex items-center gap-1.5 text-[11px] text-[#868C98]">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{project.target_location}</span>
                    </div>

                    {/* Spacer pushes footer neatly to the bottom across uniform cards */}
                    <div className="mt-auto pt-4 space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#868C98]">Lifecycle progress</span>
                          <span className="font-semibold tabular-nums text-[#0F1117]">
                            {meta.progress}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#ECEEF3] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${meta.progress}%`,
                              backgroundColor: meta.progress >= 100 ? '#16A34A' : '#0C0D12',
                            }}
                          />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] text-[#868C98]">Budget</p>
                          <p className="text-sm font-bold text-[#0F1117] tabular-nums">
                            {formatMoney(project.initial_budget, project.currency)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(project)
                              setModalOpen(true)
                            }}
                            className="w-8 h-8 rounded-lg hover:bg-[#F6F7F9] text-[#868C98] hover:text-[#0F1117] flex items-center justify-center cursor-pointer"
                            aria-label="Edit project"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(project)}
                            className="w-8 h-8 rounded-lg hover:bg-[#FEF2F2] text-[#868C98] hover:text-[#D92D20] flex items-center justify-center cursor-pointer"
                            aria-label="Delete project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            to={`/projects/${project.id}`}
                            className="ml-1 inline-flex items-center gap-1 rounded-lg bg-[#0C0D12] px-3 py-1.5 text-[11px] font-semibold text-[#C6F432] hover:bg-[#1E2130] transition"
                          >
                            Open <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>

                      <p className="text-[10px] text-[#868C98]">
                        Updated {formatRelative(project.updated_at)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>

            {pages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-[#E6E8EF] bg-white px-4 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-xs text-[#525866] px-2 tabular-nums">
                  Page {page} of {pages}
                </span>
                <button
                  type="button"
                  disabled={page >= pages}
                  onClick={() => setPage((p) => Math.min(pages, p + 1))}
                  className="rounded-xl border border-[#E6E8EF] bg-white px-4 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {modalOpen && (
        <ProjectModal
          initial={editing}
          onClose={closeModal}
          onSaved={(saved) => {
            closeModal()
            if (editing) {
              void fetchList(page)
            } else {
              navigate(`/projects/${saved.id}`)
            }
          }}
        />
      )}
    </WorkspaceLayout>
  )
}
