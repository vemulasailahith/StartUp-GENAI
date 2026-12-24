import {
  ArrowLeft,
  Calculator,
  FileText,
  Globe,
  Layers,
  LayoutGrid,
  MapPin,
  Pencil,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ProgressRing } from '../components/Charts'
import { ProjectModal } from '../components/ProjectModal'
import {
  Badge,
  buttonClass,
  Card,
  ErrorBanner,
  IconButton,
  LoadingCard,
  Select,
} from '../components/UiPrimitives'
import { WorkspaceLayout } from '../components/WorkspaceLayout'
import { BusinessPlanTab } from '../components/workspace/BusinessPlanTab'
import { CanvasTab } from '../components/workspace/CanvasTab'
import { CompetitorsTab } from '../components/workspace/CompetitorsTab'
import { FinanceTab } from '../components/workspace/FinanceTab'
import { IdeaAnalysisTab } from '../components/workspace/IdeaAnalysisTab'
import { ResearchTab } from '../components/workspace/ResearchTab'
import { SwotTab } from '../components/workspace/SwotTab'
import { ValidationTab } from '../components/workspace/ValidationTab'
import { api, ApiError } from '../lib/api'
import { ALL_PROJECT_STATUSES, formatMoney, getStatusMeta } from '../lib/format'
import type {
  BusinessModelCanvasResponse,
  BusinessPlanResponse,
  CompetitorAnalysisResponse,
  FinancialPlanResponse,
  IdeaAnalysisResponse,
  IdeaValidationResponse,
  MarketResearchResponse,
  ProjectResponse,
  ProjectStatus,
  SwotAnalysisResponse,
} from '../types/api'

type TabKey =
  | 'analysis'
  | 'validate'
  | 'swot'
  | 'research'
  | 'competitors'
  | 'canvas'
  | 'finance'
  | 'business-plan'

const TABS: Array<{ key: TabKey; label: string; icon: ReactNode }> = [
  { key: 'analysis', label: 'Analysis', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { key: 'validate', label: 'Validation', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { key: 'swot', label: 'SWOT', icon: <Layers className="w-3.5 h-3.5" /> },
  { key: 'research', label: 'Research', icon: <Globe className="w-3.5 h-3.5" /> },
  { key: 'competitors', label: 'Competitors', icon: <Users className="w-3.5 h-3.5" /> },
  { key: 'canvas', label: 'Canvas', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { key: 'finance', label: 'Finance', icon: <Calculator className="w-3.5 h-3.5" /> },
  { key: 'business-plan', label: 'Business Plan', icon: <FileText className="w-3.5 h-3.5" /> },
]

function isValidTab(raw: string | null): raw is TabKey {
  return TABS.some((t) => t.key === raw)
}

async function fetchOptional<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    return null
  }
}

export function ProjectWorkspacePage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawTab = searchParams.get('tab')
  const activeTab: TabKey = isValidTab(rawTab) ? rawTab : 'analysis'

  const [project, setProject] = useState<ProjectResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState(false)

  // Reports
  const [ideaAnalysis, setIdeaAnalysis] = useState<IdeaAnalysisResponse | null>(null)
  const [validation, setValidation] = useState<IdeaValidationResponse | null>(null)
  const [swot, setSwot] = useState<SwotAnalysisResponse | null>(null)
  const [research, setResearch] = useState<MarketResearchResponse | null>(null)
  const [competitors, setCompetitors] = useState<CompetitorAnalysisResponse | null>(null)
  const [canvas, setCanvas] = useState<BusinessModelCanvasResponse | null>(null)
  const [finance, setFinance] = useState<FinancialPlanResponse | null>(null)
  const [businessPlan, setBusinessPlan] = useState<BusinessPlanResponse | null>(null)

  const [busyTab, setBusyTab] = useState<TabKey | null>(null)
  const [tabErrors, setTabErrors] = useState<Partial<Record<TabKey, string | null>>>({})

  const loadWorkspace = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError(null)
    try {
      const proj = await api.getProject(projectId)
      setProject(proj)

      const [a, v, s, r, c, bmc, fin, bp] = await Promise.all([
        fetchOptional(() => api.getIdeaAnalysis(projectId)),
        fetchOptional(() => api.getValidation(projectId)),
        fetchOptional(() => api.getSwot(projectId)),
        fetchOptional(() => api.getResearch(projectId)),
        fetchOptional(() => api.getCompetitors(projectId)),
        fetchOptional(() => api.getCanvas(projectId)),
        fetchOptional(() => api.getFinance(projectId)),
        fetchOptional(() => api.getBusinessPlan(projectId)),
      ])
      setIdeaAnalysis(a)
      setValidation(v)
      setSwot(s)
      setResearch(r)
      setCompetitors(c)
      setCanvas(bmc)
      setFinance(fin)
      setBusinessPlan(bp)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load project workspace.')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void loadWorkspace()
  }, [loadWorkspace])

  function setTab(next: TabKey) {
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  async function runModule<T>(
    tab: TabKey,
    action: () => Promise<T>,
    onSuccess: (res: T) => void,
    fallbackMsg: string
  ) {
    setBusyTab(tab)
    setTabErrors((prev) => ({ ...prev, [tab]: null }))
    try {
      const res = await action()
      onSuccess(res)
    } catch (err) {
      setTabErrors((prev) => ({
        ...prev,
        [tab]: err instanceof ApiError ? err.detail : fallbackMsg,
      }))
    } finally {
      setBusyTab(null)
    }
  }

  async function handleStatusChange(status: ProjectStatus) {
    if (!project) return
    setStatusUpdating(true)
    try {
      const updated = await api.updateProject(project.id, { status })
      setProject(updated)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to update project status.')
    } finally {
      setStatusUpdating(false)
    }
  }

  async function handleDelete() {
    if (!project) return
    if (!window.confirm(`Delete "${project.title}"? This action cannot be undone.`)) return
    try {
      await api.deleteProject(project.id)
      navigate('/projects', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to delete project.')
    }
  }

  const completedMap: Record<TabKey, boolean> = {
    analysis: Boolean(ideaAnalysis),
    validate: Boolean(validation),
    swot: Boolean(swot),
    research: Boolean(research),
    competitors: Boolean(competitors),
    canvas: Boolean(canvas),
    finance: Boolean(finance),
    'business-plan': Boolean(businessPlan),
  }
  const completedCount = Object.values(completedMap).filter(Boolean).length
  const completionPct = Math.round((completedCount / TABS.length) * 100)

  return (
    <WorkspaceLayout
      title={project?.title ?? 'Project Workspace'}
      headerAction={
        <Link
          to="/projects"
          className={buttonClass('secondary', 'sm', 'shadow-card')}
        >
          <ArrowLeft className="w-3.5 h-3.5" /> All Projects
        </Link>
      }
    >
      {error && <ErrorBanner message={error} onRetry={loadWorkspace} />}

      {loading ? (
        <LoadingCard label="Loading project workspace and saved AI reports..." />
      ) : !project ? (
        <ErrorBanner message="Project not found or you do not have access." />
      ) : (
        <div className="space-y-5">
          {/* Project summary */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="purple">{project.industry}</Badge>
                  <Badge tone="neutral">
                    <MapPin className="w-3 h-3" /> {project.target_location}
                  </Badge>
                  <Badge tone="lime">
                    <Wallet className="w-3 h-3" />{' '}
                    {formatMoney(project.initial_budget, project.currency)}
                  </Badge>
                </div>
                <p className="text-sm text-ink-soft leading-relaxed">{project.description}</p>
                <p className="text-xs text-ink-muted">
                  Target customers:{' '}
                  <span className="text-ink font-medium">{project.target_customers}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 no-print">
                <div className="flex items-center gap-2.5 rounded-2xl bg-canvas border border-line px-3.5 py-2">
                  <ProgressRing
                    percent={completionPct}
                    size={36}
                    color={completionPct === 100 ? '#0e7a45' : '#6f2cf4'}
                  />
                  <div>
                    <p className="text-[10px] text-ink-muted uppercase font-semibold">Modules</p>
                    <p className="text-xs font-bold text-ink">
                      {completedCount} / {TABS.length} ready
                    </p>
                  </div>
                </div>

                <Select
                  value={project.status}
                  disabled={statusUpdating}
                  onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
                  className="w-auto rounded-full py-2 text-xs font-semibold"
                  aria-label="Project status"
                >
                  {ALL_PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {getStatusMeta(s).label}
                    </option>
                  ))}
                </Select>

                <IconButton variant="purple" onClick={() => setEditOpen(true)} aria-label="Edit project">
                  <Pencil className="w-3.5 h-3.5" />
                </IconButton>
                <IconButton variant="danger" onClick={handleDelete} aria-label="Delete project">
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
              </div>
            </div>

            {/* Module tabs */}
            <div className="pt-3 border-t border-line flex items-center gap-2 overflow-x-auto no-scrollbar no-print">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.key
                const done = completedMap[tab.key]
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                      isActive
                        ? 'bg-ink text-lime shadow-sm'
                        : 'bg-canvas text-ink-soft hover:bg-lime-soft hover:text-ink'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {done && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isActive ? 'bg-lime' : 'bg-mint-deep'
                        }`}
                        title="Saved"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </Card>

          {/* Active module */}
          {activeTab === 'analysis' && (
            <IdeaAnalysisTab
              report={ideaAnalysis}
              loading={busyTab === 'analysis'}
              error={tabErrors.analysis ?? null}
              onGenerate={() =>
                runModule(
                  'analysis',
                  () => api.runIdeaAnalysis(project.id),
                  setIdeaAnalysis,
                  'Failed to generate idea analysis.'
                )
              }
            />
          )}

          {activeTab === 'validate' && (
            <ValidationTab
              report={validation}
              loading={busyTab === 'validate'}
              error={tabErrors.validate ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'validate',
                  () => api.runValidation(project.id, force),
                  setValidation,
                  'Failed to run idea validation.'
                )
              }
            />
          )}

          {activeTab === 'swot' && (
            <SwotTab
              report={swot}
              loading={busyTab === 'swot'}
              error={tabErrors.swot ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'swot',
                  () => api.runSwot(project.id, force),
                  setSwot,
                  'Failed to generate SWOT analysis.'
                )
              }
            />
          )}

          {activeTab === 'research' && (
            <ResearchTab
              report={research}
              loading={busyTab === 'research'}
              error={tabErrors.research ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'research',
                  () => api.runResearch(project.id, force),
                  setResearch,
                  'Failed to run market research.'
                )
              }
            />
          )}

          {activeTab === 'competitors' && (
            <CompetitorsTab
              report={competitors}
              loading={busyTab === 'competitors'}
              error={tabErrors.competitors ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'competitors',
                  () => api.runCompetitors(project.id, force),
                  setCompetitors,
                  'Failed to analyze competitors.'
                )
              }
            />
          )}

          {activeTab === 'canvas' && (
            <CanvasTab
              report={canvas}
              loading={busyTab === 'canvas'}
              error={tabErrors.canvas ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'canvas',
                  () => api.runCanvas(project.id, force),
                  setCanvas,
                  'Failed to generate Business Model Canvas.'
                )
              }
            />
          )}

          {activeTab === 'finance' && (
            <FinanceTab
              project={project}
              plan={finance}
              onUpdated={(next) => setFinance(next)}
            />
          )}

          {activeTab === 'business-plan' && (
            <BusinessPlanTab
              project={project}
              report={businessPlan}
              loading={busyTab === 'business-plan'}
              error={tabErrors['business-plan'] ?? null}
              onGenerate={(force = false) =>
                runModule(
                  'business-plan',
                  () => api.runBusinessPlan(project.id, force),
                  setBusinessPlan,
                  'Failed to generate business plan.'
                )
              }
            />
          )}
        </div>
      )}

      {editOpen && project && (
        <ProjectModal
          initial={project}
          onClose={() => setEditOpen(false)}
          onSaved={(saved) => {
            setProject(saved)
            setEditOpen(false)
          }}
        />
      )}
    </WorkspaceLayout>
  )
}
