import {
  AlertCircle,
  ArrowLeft,
  Pencil,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { milestonesApi } from '../../api/milestones'
import { projectsApi } from '../../api/projects'
import { reportsApi } from '../../api/reports'
import { useAuth } from '../../context/useAuth'
import {
  formatDateTime,
  formatStatusLabel,
  getStatusBadgeVariant,
} from '../../utils/formatters'
import { ProjectFormModal } from '../projects/ProjectFormModal'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { WORKSPACE_MODULES } from './workspaceModules'

export function ProjectWorkspaceLayout() {
  const { projectId } = useParams()
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [state, setState] = useState({
    loadedProjectId: null,
    project: null,
    reportsData: null,
    milestonesData: null,
    error: '',
  })
  const [reloadTick, setReloadTick] = useState(0)
  const [editOpen, setEditOpen] = useState(false)

  const isCurrentProjectLoaded = state.loadedProjectId === projectId
  const loading = !isCurrentProjectLoaded && !state.error
  const project = isCurrentProjectLoaded ? state.project : null
  const reportsData = isCurrentProjectLoaded ? state.reportsData : null
  const milestonesData = isCurrentProjectLoaded ? state.milestonesData : null
  const error = state.loadedProjectId === projectId || state.error ? state.error : ''

  const reloadWorkspace = useCallback(() => {
    setState((prev) => ({
      ...prev,
      loadedProjectId: null,
      error: '',
    }))
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadWorkspace() {
      try {
        const projectRes = await projectsApi.getById(projectId)
        if (cancelled) return

        const [reportsResult, milestonesResult] = await Promise.allSettled([
          reportsApi.listByProject(projectId, { page: 1, limit: 5 }),
          milestonesApi.listByProject(projectId),
        ])

        if (cancelled) return

        setState({
          loadedProjectId: projectId,
          project: projectRes,
          reportsData:
            reportsResult.status === 'fulfilled' ? reportsResult.value : null,
          milestonesData:
            milestonesResult.status === 'fulfilled'
              ? milestonesResult.value
              : null,
          error: '',
        })
      } catch (err) {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setState({
          loadedProjectId: projectId,
          project: null,
          reportsData: null,
          milestonesData: null,
          error: err?.message || 'Unable to load startup project.',
        })
      }
    }

    loadWorkspace()
    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function handleEditSubmit(payload) {
    const updated = await projectsApi.update(project.id, payload)
    setState((prev) => ({
      ...prev,
      project: updated,
    }))
    setEditOpen(false)
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
        <div className="h-5 w-44 rounded bg-[#eff1e8]" />
        <div className="h-36 rounded-2xl bg-[#11120f]/15" />
        <div className="h-12 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-64 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    )
  }

  if (error || !project) {
    return (
      <div className="flex flex-col gap-4 animate-fade-up">
        <Link
          to="/projects"
          className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-[#454839] hover:text-[#11120f]"
        >
          <ArrowLeft size={15} />
          <span>Back to My Projects</span>
        </Link>

        <Card surface="white" className="p-6 flex flex-col items-start gap-4">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertCircle size={20} />
            <h1 className="text-[18px] font-semibold">Project unavailable</h1>
          </div>
          <p className="text-[14px] text-[#454839]">
            {error || 'The requested startup project could not be found.'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="dark" size="sm" onClick={reloadWorkspace}>
              <RefreshCw size={14} />
              <span>Retry</span>
            </Button>
            <Link to="/projects">
              <Button variant="outline" size="sm">
                Back to My Projects
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Back Link */}
      <Link
        to="/projects"
        className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-[#454839] hover:text-[#11120f]"
      >
        <ArrowLeft size={15} />
        <span>Back to My Projects</span>
      </Link>

      {/* Workspace Header */}
      <header className="rounded-2xl border border-[#20221c] bg-[#11120f] p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {project.industry && (
                <Badge variant="dark-pill">{project.industry}</Badge>
              )}
              <Badge variant={getStatusBadgeVariant(project.status)}>
                {formatStatusLabel(project.status)}
              </Badge>
              <span className="text-[12px] text-[#e1e4cf]">
                Updated {formatDateTime(project.updated_at || project.created_at)}
              </span>
            </div>
            <h1 className="text-[24px] sm:text-[30px] font-semibold tracking-[-0.4px] break-words">
              {project.title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditOpen(true)}
            >
              <Pencil size={14} />
              <span>Edit Project</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Workspace Module Navigation */}
      <nav
        aria-label="Project workspace modules"
        className="rounded-xl border border-[#e5e7df] bg-white p-2 overflow-x-auto"
      >
        <div className="flex items-center gap-1.5 min-w-max">
          {WORKSPACE_MODULES.map(({ key, path, label, icon: Icon }) => {
            const target = path
              ? `/projects/${project.id}/${path}`
              : `/projects/${project.id}`
            return (
              <NavLink
                key={key}
                to={target}
                end={!path}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[#11120f] text-[#c8ff00]'
                      : 'text-[#454839] hover:bg-[#f7f8f3] hover:text-[#11120f]'
                  }`
                }
              >
                <Icon size={15} strokeWidth={1.9} />
                <span>{label}</span>
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Nested Module Outlet */}
      <Outlet
        context={{
          project,
          reportsData,
          milestonesData,
          reloadWorkspace,
        }}
      />

      {editOpen && (
        <ProjectFormModal
          mode="edit"
          initialProject={project}
          onClose={() => setEditOpen(false)}
          onSubmit={handleEditSubmit}
        />
      )}
    </div>
  )
}
