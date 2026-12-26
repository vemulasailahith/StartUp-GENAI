import {
  AlertCircle,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  PROJECT_SORT_FIELDS,
  PROJECT_STATUSES,
  projectsApi,
} from '../api/projects'
import { DeleteProjectModal } from '../components/projects/DeleteProjectModal'
import { ProjectCard } from '../components/projects/ProjectCard'
import { ProjectFormModal } from '../components/projects/ProjectFormModal'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { useAuth } from '../context/useAuth'
import { formatStatusLabel } from '../utils/formatters'

const PAGE_LIMIT = 6

export function ProjectsPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [projects, setProjects] = useState([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(0)
  const [page, setPage] = useState(1)

  const [statusFilter, setStatusFilter] = useState('')
  const [industryInput, setIndustryInput] = useState('')
  const [appliedIndustry, setAppliedIndustry] = useState('')
  const [sortBy, setSortBy] = useState('updated_at')
  const [sortOrder, setSortOrder] = useState('desc')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const [createOpen, setCreateOpen] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [deletingProject, setDeletingProject] = useState(null)

  const triggerReload = useCallback(() => {
    setLoading(true)
    setError('')
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    projectsApi
      .list({
        status: statusFilter,
        industry: appliedIndustry,
        page,
        limit: PAGE_LIMIT,
        sortBy,
        sortOrder,
      })
      .then((data) => {
        if (cancelled) return
        setProjects(data?.items ?? [])
        setTotal(data?.total ?? 0)
        setPages(data?.pages ?? 0)
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setError(err?.message || 'Unable to load startup projects.')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [appliedIndustry, logout, navigate, page, reloadTick, sortBy, sortOrder, statusFilter])

  function handleIndustrySubmit(event) {
    event.preventDefault()
    setPage(1)
    setLoading(true)
    setAppliedIndustry(industryInput.trim())
  }

  function handleClearFilters() {
    setStatusFilter('')
    setIndustryInput('')
    setAppliedIndustry('')
    setSortBy('updated_at')
    setSortOrder('desc')
    setPage(1)
    setLoading(true)
  }

  async function handleCreateSubmit(payload) {
    const created = await projectsApi.create(payload)
    setCreateOpen(false)
    navigate(`/projects/${created.id}`)
  }

  async function handleEditSubmit(payload) {
    if (!editingProject) return
    await projectsApi.update(editingProject.id, payload)
    setEditingProject(null)
    triggerReload()
  }

  async function handleConfirmDelete(project) {
    await projectsApi.remove(project.id)
    setDeletingProject(null)
    if (projects.length === 1 && page > 1) {
      setPage((prev) => prev - 1)
    }
    triggerReload()
  }

  const hasActiveFilters = Boolean(statusFilter || appliedIndustry)

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
            Venture Portfolio
          </p>
          <h1 className="mt-0.5 text-[28px] font-semibold tracking-[-0.4px] text-[#11120f]">
            My Startup Projects
          </h1>
        </div>

        <Button
          size="md"
          onClick={() => setCreateOpen(true)}
          className="w-full sm:w-auto"
        >
          <Plus size={16} />
          <span>Create Startup</span>
        </Button>
      </div>

      {/* Filters & Sorting */}
      <Card surface="white" className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <form
            onSubmit={handleIndustrySubmit}
            className="md:col-span-5 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#77796f]"
              />
              <input
                type="text"
                aria-label="Filter by industry"
                placeholder="Filter by industry (e.g. FinTech)..."
                value={industryInput}
                onChange={(e) => setIndustryInput(e.target.value)}
                className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] pl-9 pr-3 py-2 text-[13px] text-[#11120f] placeholder:text-[#77796f] focus:border-[#11120f] focus:bg-white focus:outline-none"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Filter
            </Button>
          </form>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
                setLoading(true)
              }}
              className="w-full rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
            >
              <option value="">All Statuses</option>
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {formatStatusLabel(status)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <select
              aria-label="Sort projects by"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value)
                setPage(1)
                setLoading(true)
              }}
              className="flex-1 rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
            >
              {PROJECT_SORT_FIELDS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
                setPage(1)
                setLoading(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] font-medium text-[#11120f] hover:bg-[#f7f8f3] cursor-pointer shrink-0"
              aria-label={`Sort order: ${sortOrder}`}
              title={`Sort ${sortOrder === 'desc' ? 'ascending' : 'descending'}`}
            >
              <ArrowDownUp size={14} />
              <span className="uppercase font-mono text-[12px]">{sortOrder}</span>
            </button>
          </div>
        </div>
      </Card>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{error}</span>
          </span>
          <Button variant="outline" size="sm" onClick={triggerReload}>
            <RefreshCw size={14} />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 animate-pulse">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-xl border border-[#e5e7df] bg-white p-5"
            >
              <div className="h-5 w-24 rounded bg-[#eff1e8]" />
              <div className="mt-4 h-6 w-48 rounded bg-[#eff1e8]" />
              <div className="mt-2 h-10 w-full rounded bg-[#eff1e8]" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card
          surface="white"
          className="p-10 flex flex-col items-center text-center gap-3"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <FolderPlus size={22} />
          </div>
          <h2 className="text-[18px] font-semibold text-[#11120f]">
            {hasActiveFilters
              ? 'No matching startup projects'
              : 'No startup projects yet'}
          </h2>
          <p className="max-w-md text-[14px] text-[#454839]">
            {hasActiveFilters
              ? 'Try clearing your status or industry filters to view all of your startup projects.'
              : 'Create your first startup project to organize your venture details and unlock AI analysis modules.'}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            )}
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus size={15} />
              <span>Create Startup</span>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onEdit={(item) => setEditingProject(item)}
                onDelete={(item) => setDeletingProject(item)}
              />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e7df] pt-4">
            <p className="text-[13px] text-[#454839]">
              Showing page <span className="font-mono font-medium text-[#11120f]">{page}</span> of{' '}
              <span className="font-mono font-medium text-[#11120f]">{Math.max(pages, 1)}</span> ·{' '}
              <span className="font-mono font-medium text-[#11120f]">{total}</span> total projects
            </p>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((prev) => Math.max(1, prev - 1))
                  setLoading(true)
                }}
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={pages === 0 || page >= pages}
                onClick={() => {
                  setPage((prev) => prev + 1)
                  setLoading(true)
                }}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </Button>
            </div>
          </div>
        </>
      )}

      {createOpen && (
        <ProjectFormModal
          mode="create"
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreateSubmit}
        />
      )}

      {editingProject && (
        <ProjectFormModal
          mode="edit"
          initialProject={editingProject}
          onClose={() => setEditingProject(null)}
          onSubmit={handleEditSubmit}
        />
      )}

      {deletingProject && (
        <DeleteProjectModal
          project={deletingProject}
          onClose={() => setDeletingProject(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  )
}
