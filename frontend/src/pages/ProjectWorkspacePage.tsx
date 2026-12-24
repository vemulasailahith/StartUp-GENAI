import {
  ArrowLeft,
  Calculator,
  Check,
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
import { ProjectModal } from '../components/ProjectModal'
import { ErrorBanner, LoadingCard } from '../components/UiPrimitives'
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

const TABS: Array<{ key: TabKey; num: string; label: string; icon: ReactNode }> = [
  { key: 'analysis', num: '01', label: 'Analysis', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { key: 'validate', num: '02', label: 'Validation', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
  { key: 'swot', num: '03', label: 'SWOT', icon: <Layers className="w-3.5 h-3.5" /> },
  { key: 'research', num: '04', label: 'Research', icon: <Globe className="w-3.5 h-3.5" /> },
  { key: 'competitors', num: '05', label: 'Competitors', icon: <Users className="w-3.5 h-3.5" /> },
  { key: 'canvas', num: '06', label: 'Canvas', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { key: 'finance', num: '07', label: 'Finance', icon: <Calculator className="w-3.5 h-3.5" /> },
  { key: 'business-plan', num: '08', label: 'Business Plan', icon: <FileText className="w-3.5 h-3.5" /> },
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
      subtitle={project ? `${project.industry} · ${project.target_location}` : undefined}
      headerAction={
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] px-3.5 py-2 text-xs font-medium text-[#525866] hover:text-[#0F1117] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Projects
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
          {/* Clean Summary Banner */}
          <section className="rounded-2xl bg-white border border-[#E6E8EF] p-5 sm:p-6 shadow-card space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="max-w-3xl space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                    {project.industry}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#F6F7F9] border border-[#E6E8EF] px-2.5 py-0.5 text-[11px] text-[#525866]">
                    <MapPin className="w-3 h-3" /> {project.target_location}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#F0F9D4] px-2.5 py-0.5 text-[11px] font-semibold text-[#3F6A08] tabular-nums">
                    <Wallet className="w-3 h-3" />{' '}
                    {formatMoney(project.initial_budget, project.currency)}
                  </span>
                </div>
                <p className="text-sm text-[#525866] leading-relaxed">{project.description}</p>
                <p className="text-xs text-[#868C98]">
                  Target customers:{' '}
                  <span className="text-[#0F1117] font-medium">{project.target_customers}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
                <div className="rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] px-3.5 py-2 min-w-[140px]">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#868C98] mb-1">
                    <span>Pipeline</span>
                    <span className="text-[#0F1117] tabular-nums">
                      {completedCount}/{TABS.length}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#E6E8EF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                      style={{ width: `${completionPct}%` }}
                    />
                  </div>
                </div>

                <select
                  value={project.status}
                  disabled={statusUpdating}
                  onChange={(e) => handleStatusChange(e.target.value as ProjectStatus)}
                  className="rounded-xl border border-[#E6E8EF] bg-white px-3 py-2 text-xs font-semibold text-[#0F1117] focus:outline-none focus:border-[#0C0D12]"
                >
                  {ALL_PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {getStatusMeta(s).label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="w-9 h-9 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] hover:bg-[#ECEEF3] text-[#525866] hover:text-[#0F1117] flex items-center justify-center cursor-pointer transition"
                  aria-label="Edit project"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-9 h-9 rounded-xl bg-[#F6F7F9] border border-[#E6E8EF] hover:bg-[#FEF2F2] text-[#525866] hover:text-[#D92D20] flex items-center justify-center cursor-pointer transition"
                  aria-label="Delete project"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* Sticky Numbered Pipeline Tabs */}
          <nav
            aria-label="Startup modules"
            className="sticky top-16 z-20 -mx-4 sm:mx-0 px-4 sm:px-0 py-2 bg-[#F6F7F9]/92 backdrop-blur-md no-print"
          >
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl bg-white border border-[#E6E8EF] p-1.5 shadow-card">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.key
                const done = completedMap[tab.key]
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-[#0C0D12] text-[#C6F432] shadow-sm'
                        : 'text-[#525866] hover:bg-[#F6F7F9] hover:text-[#0F1117]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-[#C6F432]/75' : 'text-[#868C98]'
                      }`}
                    >
                      {tab.num}
                    </span>
                    <span>{tab.label}</span>
                    {done && (
                      <Check
                        className={`w-3.5 h-3.5 ${
                          isActive ? 'text-[#C6F432]' : 'text-[#16A34A]'
                        }`}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </nav>

          {/* Active Module View */}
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
