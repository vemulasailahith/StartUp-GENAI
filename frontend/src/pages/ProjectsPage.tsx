import {
  ArrowRight,
  FolderKanban,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ProgressRing } from '../components/Charts'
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
      title={`Startup Projects (${total})`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Filter loaded projects..."
      headerAction={
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setModalOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#151621] px-4 py-2 text-xs font-semibold text-white hover:bg-[#232536] transition cursor-pointer shadow-card"
        >
          <Plus className="w-3.5 h-3.5 text-[#C8F928]" />
          <span>New Project</span>
        </button>
      }
    >
      {/* Filters Bar */}
      <div className="rounded-3xl bg-white border border-[#E6E8EE] p-4 shadow-card flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1)
            setStatusFilter(e.target.value as ProjectStatus | '')
          }}
          className="rounded-full border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-2 text-xs font-medium text-[#111318] focus:outline-none focus:border-[#151621]"
        >
          <option value="">All statuses</option>
          {ALL_PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {getStatusMeta(s).label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={industryFilter}
          onChange={(e) => {
            setPage(1)
            setIndustryFilter(e.target.value)
          }}
          placeholder="Industry (e.g. FinTech)"
          className="rounded-full border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-2 text-xs text-[#111318] focus:outline-none focus:border-[#151621] w-48"
        />

        <select
          value={`${sortBy}:${sortOrder}`}
          onChange={(e) => {
            const [field, order] = e.target.value.split(':') as [ProjectSortField, SortOrder]
            setSortBy(field)
            setSortOrder(order)
            setPage(1)
          }}
          className="rounded-full border border-[#E6E8EE] bg-[#F8F9FB] px-4 py-2 text-xs font-medium text-[#111318] ml-auto focus:outline-none focus:border-[#151621]"
        >
          <option value="updated_at:desc">Recently updated</option>
          <option value="created_at:desc">Newest created</option>
          <option value="title:asc">Title (A–Z)</option>
          <option value="initial_budget:desc">Highest budget</option>
          <option value="initial_budget:asc">Lowest budget</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => fetchList(page)} />}

      {loading ? (
        <LoadingCard label="Loading projects..." />
      ) : visibleProjects.length === 0 ? (
        <div className="rounded-3xl bg-white border border-dashed border-[#D8DCE6] p-12 text-center shadow-card">
          <div className="w-12 h-12 rounded-2xl bg-[#ECFAD4] text-[#4F7F0F] mx-auto flex items-center justify-center mb-3">
            <FolderKanban className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-[#111318]">No projects found</h3>
          <p className="text-sm text-[#8A90A2] mt-1">
            Create a startup idea to run AI analysis, market research, financials, and business plan generation.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setModalOpen(true)
            }}
            className="mt-5 rounded-full bg-[#151621] px-6 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Create project
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleProjects.map((project, idx) => {
              const meta = getStatusMeta(project.status)
              return (
                <div
                  key={project.id}
                  className="rounded-3xl bg-white border border-[#E6E8EE] p-5 shadow-card hover:shadow-float transition flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          idx % 3 === 0
                            ? 'bg-[#EEEAFD] text-[#6E56CF]'
                            : idx % 3 === 1
                              ? 'bg-[#FDECE6] text-[#DE6B47]'
                              : 'bg-[#ECFAD4] text-[#4F7F0F]'
                        }`}
                      >
                        <FolderKanban className="w-4 h-4" />
                      </div>
                      <StatusPill status={project.status} />
                    </div>

                    <Link
                      to={`/projects/${project.id}`}
                      className="text-base font-semibold text-[#111318] hover:text-[#6F2CF4] transition line-clamp-1"
                    >
                      {project.title}
                    </Link>
                    <p className="mt-1.5 text-xs text-[#5A6070] line-clamp-2 leading-relaxed">
                      {project.description}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-[#8A90A2]">
                      <span className="rounded-full bg-[#F8F9FB] border border-[#E6E8EE] px-2.5 py-0.5 font-medium text-[#5A6070]">
                        {project.industry}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {project.target_location}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#F0F2F6] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] text-[#8A90A2]">Initial budget</p>
                      <p className="text-sm font-bold text-[#111318]">
                        {formatMoney(project.initial_budget, project.currency)}
                      </p>
                    </div>
                    <ProgressRing
                      percent={meta.progress}
                      size={32}
                      color={meta.progress >= 100 ? '#17B26A' : '#6F2CF4'}
                      label={`${meta.progress}%`}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8A90A2]">
                      Updated {formatRelative(project.updated_at)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(project)
                          setModalOpen(true)
                        }}
                        className="w-8 h-8 rounded-full bg-[#F8F9FB] hover:bg-[#EEEAFD] text-[#5A6070] hover:text-[#6E56CF] flex items-center justify-center cursor-pointer"
                        aria-label="Edit project"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(project)}
                        className="w-8 h-8 rounded-full bg-[#F8F9FB] hover:bg-[#FEF2F2] text-[#5A6070] hover:text-[#D92D20] flex items-center justify-center cursor-pointer"
                        aria-label="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        to={`/projects/${project.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-[#C8F928] px-3.5 py-1.5 text-[11px] font-semibold text-[#151621] hover:bg-[#d6ff52] transition"
                      >
                        Open <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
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
                className="rounded-full border border-[#E6E8EE] bg-white px-4 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs text-[#5A6070] px-2">
                Page {page} of {pages}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                className="rounded-full border border-[#E6E8EE] bg-white px-4 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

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
