import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GitCompare,
  Globe,
  History,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Table2,
  X,
} from 'lucide-react'
import {
  MAX_COMPARISON_PROJECTS,
  MIN_COMPARISON_PROJECTS,
  comparisonsApi,
} from '../api/comparisons'
import { projectsApi } from '../api/projects'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { AnalysisListSection } from '../components/workspace/AnalysisListSection'
import { useAuth } from '../context/useAuth'
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
} from '../utils/formatters'

const TABS = [
  { id: 'synthesis', label: 'AI Synthesis', icon: Sparkles },
  { id: 'table', label: 'Side-by-Side Table', icon: Table2 },
  { id: 'competitors', label: 'External Competitors', icon: Globe },
]

function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function renderListOrUnavailable(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return <span className="text-[13px] text-[#77796f]">Not available</span>
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map((item, idx) => (
        <li key={idx} className="flex items-start gap-2 text-[13px] leading-[20px]">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#11120f]" />
          <span className="break-words">{item}</span>
        </li>
      ))}
    </ul>
  )
}

function renderFinancialSummaryCell(fin, fallbackCurrency) {
  if (!fin || typeof fin !== 'object') {
    return <span className="text-[13px] text-[#77796f]">Not available</span>
  }
  const currency = fin.currency || fallbackCurrency || 'INR'
  const entries = [
    ['Monthly Revenue', fin.monthly_revenue],
    ['Monthly Expenses', fin.monthly_total_expenses],
    ['Monthly Net Profit', fin.monthly_net_profit ?? fin.monthly_profit_or_loss],
    ['Break-Even Units', fin.break_even_units],
  ].filter(([, v]) => typeof v === 'number')

  if (entries.length === 0) {
    return <span className="text-[13px] text-[#77796f]">Saved snapshot available</span>
  }

  return (
    <div className="flex flex-col gap-1 font-mono text-[12px]">
      {entries.map(([label, val]) => (
        <div key={label} className="flex items-center justify-between gap-2">
          <span className="text-[#77796f] font-sans">{label}:</span>
          <span className="font-semibold text-[#11120f]">
            {label.includes('Units') ? val.toLocaleString('en-IN') : formatCurrency(val, currency)}
          </span>
        </div>
      ))}
    </div>
  )
}

function getResearchStatusBadge(status) {
  switch (status) {
    case 'fresh_research':
      return { label: 'Fresh Research', variant: 'lime' }
    case 'saved_report_reused':
      return { label: 'Saved Research Reused', variant: 'dark-lime' }
    case 'skipped':
      return { label: 'Skipped', variant: 'neutral' }
    case 'no_results':
      return { label: 'No Results Found', variant: 'warning' }
    default:
      return { label: 'Unavailable', variant: 'danger' }
  }
}

export function ComparisonsPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [projects, setProjects] = useState([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [projectsError, setProjectsError] = useState('')
  const [projectsReloadTick, setProjectsReloadTick] = useState(0)

  const [selectedIds, setSelectedIds] = useState([])
  const [includeExternal, setIncludeExternal] = useState(true)
  const [forceRefreshComparison, setForceRefreshComparison] = useState(false)
  const [forceRefreshResearch, setForceRefreshResearch] = useState(false)

  const [comparing, setComparing] = useState(false)
  const [compareError, setCompareError] = useState('')
  const [activeReport, setActiveReport] = useState(null)
  const [activeTab, setActiveTab] = useState('synthesis')

  const [savedList, setSavedList] = useState({
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loading: true,
    error: '',
  })
  const [savedPage, setSavedPage] = useState(1)
  const [loadingSavedId, setLoadingSavedId] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)

  const activeRequestRef = useRef(0)

  const projectMap = useMemo(() => {
    const map = new Map()
    projects.forEach((p) => map.set(p.id, p))
    return map
  }, [projects])

  useEffect(() => {
    let cancelled = false

    projectsApi
      .list({ page: 1, limit: 50, sortBy: 'updated_at', sortOrder: 'desc' })
      .then((data) => {
        if (cancelled) return
        setProjects(Array.isArray(data?.items) ? data.items : [])
        setProjectsLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setProjectsError(err?.message || 'Unable to load your startup projects.')
        setProjectsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectsReloadTick])

  useEffect(() => {
    let cancelled = false

    comparisonsApi
      .list({ page: savedPage, limit: 6 })
      .then((data) => {
        if (cancelled) return
        setSavedList({
          items: Array.isArray(data?.items) ? data.items : [],
          total: Number(data?.total || 0),
          page: Number(data?.page || savedPage),
          totalPages: Math.max(1, Number(data?.total_pages || 1)),
          loading: false,
          error: '',
        })
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setSavedList((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || 'Unable to load saved comparisons.',
        }))
      })

    return () => {
      cancelled = true
    }
  }, [savedPage, logout, navigate])

  function refreshSavedComparisons(targetPage = 1) {
    comparisonsApi
      .list({ page: targetPage, limit: 6 })
      .then((data) => {
        setSavedList({
          items: Array.isArray(data?.items) ? data.items : [],
          total: Number(data?.total || 0),
          page: Number(data?.page || targetPage),
          totalPages: Math.max(1, Number(data?.total_pages || 1)),
          loading: false,
          error: '',
        })
      })
      .catch(() => {})
  }

  function toggleProjectSelection(projectId) {
    setCompareError('')
    setSelectedIds((prev) => {
      if (prev.includes(projectId)) {
        return prev.filter((id) => id !== projectId)
      }
      if (prev.length >= MAX_COMPARISON_PROJECTS) {
        return prev
      }
      return [...prev, projectId]
    })
  }

  async function handleRunComparison() {
    if (comparing) return
    if (
      selectedIds.length < MIN_COMPARISON_PROJECTS ||
      selectedIds.length > MAX_COMPARISON_PROJECTS
    ) {
      setCompareError(
        `Select between ${MIN_COMPARISON_PROJECTS} and ${MAX_COMPARISON_PROJECTS} startup projects to compare.`
      )
      return
    }

    const reqId = activeRequestRef.current + 1
    activeRequestRef.current = reqId
    setComparing(true)
    setCompareError('')

    try {
      const result = await comparisonsApi.compare({
        projectIds: selectedIds,
        includeExternalCompetitors: includeExternal,
        forceRefreshResearch: includeExternal ? forceRefreshResearch : false,
        forceRefreshComparison,
      })
      if (activeRequestRef.current !== reqId) return
      setActiveReport(result)
      setActiveTab('synthesis')
      setSavedPage(1)
      refreshSavedComparisons(1)
    } catch (err) {
      if (activeRequestRef.current !== reqId) return
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote =
        err?.status === 429 && err?.retryAfter
          ? ` Retry after ${err.retryAfter}s.`
          : ''
      setCompareError(
        `${err?.message || 'Unable to generate comparison.'}${retryNote}`
      )
    } finally {
      if (activeRequestRef.current === reqId) {
        setComparing(false)
      }
    }
  }

  async function handleOpenSavedComparison(reportId) {
    const reqId = activeRequestRef.current + 1
    activeRequestRef.current = reqId
    setLoadingSavedId(reportId)
    setCompareError('')

    try {
      const data = await comparisonsApi.getById(reportId)
      if (activeRequestRef.current !== reqId) return
      setActiveReport(data)
      setSelectedIds(
        Array.isArray(data?.compared_project_ids)
          ? data.compared_project_ids
          : []
      )
      setActiveTab('synthesis')
      setHistoryOpen(false)
    } catch (err) {
      if (activeRequestRef.current !== reqId) return
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setCompareError(err?.message || 'Unable to load saved comparison.')
    } finally {
      if (activeRequestRef.current === reqId) {
        setLoadingSavedId(null)
      }
    }
  }

  const canCompare =
    selectedIds.length >= MIN_COMPARISON_PROJECTS &&
    selectedIds.length <= MAX_COMPARISON_PROJECTS &&
    !comparing

  const internalSnapshots = activeReport?.internal_comparison || []
  const externalGroups = activeReport?.external_competitors || []
  const synthesis = activeReport?.ai_synthesis || null

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[24px] font-semibold tracking-[-0.4px] text-[#11120f]">
              Startup Idea Comparison
            </h1>
            <Badge variant="lime">2–5 Ideas</Badge>
          </div>
          <p className="mt-0.5 text-[14px] text-[#454839]">
            Compare saved startup projects side-by-side with optional real-world competitor research.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setHistoryOpen((prev) => !prev)}
        >
          <History size={15} />
          <span>
            Saved Comparisons ({savedList.total})
          </span>
        </Button>
      </div>

      {/* Collapsible Saved Comparisons Panel */}
      {historyOpen && (
        <Card surface="white" className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#11120f]">
              Saved Comparisons
            </h2>
            <button
              type="button"
              aria-label="Close saved comparisons"
              onClick={() => setHistoryOpen(false)}
              className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {savedList.loading ? (
            <div className="h-24 animate-pulse rounded-xl bg-[#eff1e8]" />
          ) : savedList.error ? (
            <p className="text-[13px] text-red-700">{savedList.error}</p>
          ) : savedList.items.length === 0 ? (
            <p className="text-[13px] text-[#77796f]">
              No saved comparisons yet. Select 2–5 projects below to run your first comparison.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {savedList.items.map((item) => {
                  const names = (item.compared_project_ids || []).map(
                    (pid) => projectMap.get(pid)?.title || pid.slice(-6)
                  )
                  const isActive = activeReport?.id === item.id

                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                        isActive
                          ? 'border-[#11120f] bg-[#f7f8f3]'
                          : 'border-[#e5e7df] bg-white'
                      }`}
                    >
                      <div>
                        <p className="text-[13px] font-semibold text-[#11120f] break-words">
                          {names.join(' vs ')}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant={
                              item.include_external_competitors
                                ? 'dark-pill'
                                : 'neutral'
                            }
                            className="text-[10px]"
                          >
                            {item.include_external_competitors
                              ? 'With Web Research'
                              : 'Internal Only'}
                          </Badge>
                          <span className="text-[11px] text-[#77796f]">
                            {formatDateTime(item.created_at)}
                          </span>
                        </div>
                      </div>

                      <Button
                        variant={isActive ? 'dark' : 'outline'}
                        size="sm"
                        disabled={loadingSavedId === item.id}
                        onClick={() => handleOpenSavedComparison(item.id)}
                      >
                        {loadingSavedId === item.id
                          ? 'Loading...'
                          : isActive
                            ? 'Viewing'
                            : 'Open Comparison'}
                      </Button>
                    </div>
                  )
                })}
              </div>

              {savedList.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savedPage <= 1}
                    onClick={() => setSavedPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                    <span>Previous</span>
                  </Button>
                  <span className="font-mono text-[12px] text-[#454839]">
                    Page {savedPage} / {savedList.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={savedPage >= savedList.totalPages}
                    onClick={() =>
                      setSavedPage((p) => Math.min(savedList.totalPages, p + 1))
                    }
                  >
                    <span>Next</span>
                    <ChevronRight size={14} />
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {/* Project Selection & Configuration */}
      <Card surface="white" className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-[#11120f]">
              Select Projects to Compare
            </h2>
            <p className="text-[13px] text-[#454839]">
              Choose {MIN_COMPARISON_PROJECTS} to {MAX_COMPARISON_PROJECTS} unique projects ({selectedIds.length} / {MAX_COMPARISON_PROJECTS} selected).
            </p>
          </div>

          {selectedIds.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={comparing}
              onClick={() => setSelectedIds([])}
            >
              Clear Selection
            </Button>
          )}
        </div>

        {projectsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="status" aria-label="Loading projects">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 animate-pulse rounded-xl bg-[#eff1e8]" />
            ))}
          </div>
        ) : projectsError ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-red-800"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{projectsError}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setProjectsError('')
                setProjectsLoading(true)
                setProjectsReloadTick((tick) => tick + 1)
              }}
            >
              <RefreshCw size={14} />
              <span>Retry</span>
            </Button>
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-6 text-center">
            <p className="text-[14px] font-medium text-[#11120f]">
              No startup projects found.
            </p>
            <p className="mt-1 text-[13px] text-[#454839]">
              Create at least {MIN_COMPARISON_PROJECTS} startup projects in Projects to compare ideas side-by-side.
            </p>
          </div>
        ) : projects.length < MIN_COMPARISON_PROJECTS ? (
          <div className="rounded-xl border border-dashed border-[#e5e7df] bg-[#f7f8f3] p-6 text-center">
            <p className="text-[14px] font-medium text-[#11120f]">
              At least {MIN_COMPARISON_PROJECTS} saved startup projects are required for comparison.
            </p>
            <p className="mt-1 text-[13px] text-[#454839]">
              Create another startup project in Projects to compare ideas side-by-side.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((proj) => {
              const isSelected = selectedIds.includes(proj.id)
              const orderIndex = selectedIds.indexOf(proj.id)
              const atCap =
                !isSelected && selectedIds.length >= MAX_COMPARISON_PROJECTS
              const isDisabled = comparing || atCap

              return (
                <label
                  key={proj.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-xl border p-4 text-left transition-colors ${
                    isDisabled
                      ? 'opacity-55 cursor-not-allowed'
                      : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'border-[#11120f] bg-[#11120f] text-white'
                      : 'border-[#e5e7df] bg-[#f7f8f3] hover:bg-white text-[#11120f]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isDisabled}
                      onChange={() => toggleProjectSelection(proj.id)}
                      aria-label={`Select ${proj.title}`}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#c8ff00] cursor-pointer disabled:cursor-not-allowed"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14px] font-semibold break-words">
                          {proj.title}
                        </span>
                        {isSelected && (
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-[#c8ff00]">
                            #{orderIndex + 1}
                          </span>
                        )}
                      </div>
                      {proj.description && (
                        <p
                          className={`mt-1 text-[12px] leading-[18px] line-clamp-2 break-words ${
                            isSelected ? 'text-[#e1e4cf]' : 'text-[#454839]'
                          }`}
                        >
                          {proj.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 pl-7 text-[11px] ${
                      isSelected ? 'text-[#e1e4cf]' : 'text-[#454839]'
                    }`}
                  >
                    <span className="truncate">{proj.industry}</span>
                    <Badge
                      variant={isSelected ? 'lime' : 'neutral'}
                      className="text-[10px]"
                    >
                      {formatStatusLabel(proj.status)}
                    </Badge>
                  </div>
                </label>
              )
            })}
          </div>
        )}

        {/* Comparison Options & Submit */}
        <div className="border-t border-[#e5e7df] pt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#454839]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExternal}
                disabled={comparing}
                onChange={(e) => setIncludeExternal(e.target.checked)}
                className="h-4 w-4 accent-[#11120f]"
              />
              <span>Include external web competitor research</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={forceRefreshComparison}
                disabled={comparing}
                onChange={(e) => setForceRefreshComparison(e.target.checked)}
                className="h-4 w-4 accent-[#11120f]"
              />
              <span>Force fresh AI synthesis</span>
            </label>

            {includeExternal && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceRefreshResearch}
                  disabled={comparing}
                  onChange={(e) => setForceRefreshResearch(e.target.checked)}
                  className="h-4 w-4 accent-[#11120f]"
                />
                <span>Refresh web sources</span>
              </label>
            )}
          </div>

          <Button disabled={!canCompare} onClick={handleRunComparison}>
            {comparing ? (
              <>
                <RefreshCw size={15} className="animate-spin" />
                <span>Comparing Ideas...</span>
              </>
            ) : (
              <>
                <GitCompare size={15} />
                <span>Compare Selected Ideas</span>
              </>
            )}
          </Button>
        </div>

        {compareError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{compareError}</span>
          </div>
        )}
      </Card>

      {/* Active Comparison Workspace */}
      {!activeReport ? (
        <Card surface="white" className="p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Layers size={22} />
          </div>
          <h2 className="mt-4 text-[18px] font-semibold text-[#11120f]">
            No comparison active
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-[22px] text-[#454839]">
            Select 2 to 5 startup projects above and click Compare Selected Ideas, or open a previously saved comparison.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Active Report Header & Section Tabs */}
          <Card surface="white" className="p-4 sm:p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[18px] font-semibold text-[#11120f]">
                  Comparison Results
                </h2>
                {activeReport.model_id && (
                  <Badge variant="neutral" className="font-mono text-[11px]">
                    {activeReport.model_id}
                  </Badge>
                )}
                <Badge variant="dark-pill" className="text-[11px]">
                  {activeReport.settings?.include_external_competitors
                    ? 'Internal + External Research'
                    : 'Internal Comparison'}
                </Badge>
                {activeReport.created_at && (
                  <span className="text-[12px] text-[#77796f]">
                    Saved {formatDateTime(activeReport.created_at)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {TABS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                      activeTab === id
                        ? 'bg-[#11120f] text-[#c8ff00]'
                        : 'bg-[#f7f8f3] text-[#454839] hover:bg-[#eff1e8]'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Tab 1: AI Synthesis */}
          {activeTab === 'synthesis' && synthesis && (
            <div className="flex flex-col gap-5">
              <Card surface="dark" className="p-6 text-white">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#d9ff75]">
                  Cross-Project Synthesis (Decision Support)
                </p>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#f7f8f3]">
                  {synthesis.executive_summary}
                </p>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <AnalysisListSection
                  title="Key Similarities"
                  icon={Layers}
                  items={synthesis.similarities}
                />
                <AnalysisListSection
                  title="Key Differences"
                  icon={GitCompare}
                  items={synthesis.key_differences}
                  accent="lime"
                />
              </div>

              {synthesis.relative_strengths_by_project &&
                Object.keys(synthesis.relative_strengths_by_project).length > 0 && (
                  <Card surface="white" className="p-6 flex flex-col gap-4">
                    <h3 className="text-[16px] font-semibold text-[#11120f]">
                      Relative Strengths by Project
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {Object.entries(synthesis.relative_strengths_by_project).map(
                        ([projName, points]) => (
                          <div
                            key={projName}
                            className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4"
                          >
                            <h4 className="text-[14px] font-semibold text-[#11120f] mb-2">
                              {projName}
                            </h4>
                            {renderListOrUnavailable(points)}
                          </div>
                        )
                      )}
                    </div>
                  </Card>
                )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <AnalysisListSection
                  title="Potential Opportunities"
                  icon={Sparkles}
                  items={synthesis.potential_opportunities}
                  accent="lime"
                />
                <AnalysisListSection
                  title="Assumptions & Limitations"
                  icon={ShieldAlert}
                  items={synthesis.assumptions_and_limitations}
                />
              </div>
            </div>
          )}

          {/* Tab 2: Side-by-Side Table */}
          {activeTab === 'table' && (
            <>
              {/* Desktop/Tablet Aligned Table */}
              <Card surface="white" className="hidden md:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e5e7df] bg-[#11120f] text-white">
                        <th className="sticky left-0 z-10 bg-[#11120f] px-4 py-3.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#d9ff75] min-w-[180px]">
                          Dimension
                        </th>
                        {internalSnapshots.map((snap) => (
                          <th
                            key={snap.project_id}
                            className="px-4 py-3.5 text-[14px] font-semibold min-w-[230px]"
                          >
                            {snap.title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e5e7df] text-[13px] text-[#454839]">
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Industry & Status
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top">
                            <div className="font-medium text-[#11120f]">{snap.industry}</div>
                            <div className="text-[12px] text-[#77796f]">
                              {formatStatusLabel(snap.status)}
                            </div>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Target Customers & Location
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top">
                            <div className="text-[#11120f]">{snap.target_customers}</div>
                            <div className="text-[12px] text-[#77796f] mt-0.5">
                              {snap.target_location}
                            </div>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Initial Budget
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td
                            key={snap.project_id}
                            className="px-4 py-3 align-top font-mono font-semibold text-[#11120f]"
                          >
                            {formatCurrency(snap.initial_budget, snap.currency)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Problem & Solution
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top space-y-2">
                            <div>
                              <span className="text-[11px] font-semibold uppercase text-[#77796f]">
                                Problem:
                              </span>{' '}
                              {snap.problem_statement || 'Not available'}
                            </div>
                            <div>
                              <span className="text-[11px] font-semibold uppercase text-[#77796f]">
                                Solution:
                              </span>{' '}
                              {snap.proposed_solution || 'Not available'}
                            </div>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Value Proposition
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top">
                            {snap.value_proposition || (
                              <span className="text-[#77796f]">Not available</span>
                            )}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Validation & Feasibility
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top space-y-1">
                            <div className="font-mono text-[12px]">
                              Validation:{' '}
                              {snap.validation_score !== null &&
                              snap.validation_score !== undefined
                                ? `${snap.validation_score}/100`
                                : 'Not available'}
                            </div>
                            <div className="font-mono text-[12px]">
                              Feasibility:{' '}
                              {snap.feasibility_score !== null &&
                              snap.feasibility_score !== undefined
                                ? `${snap.feasibility_score}/100`
                                : 'Not available'}
                            </div>
                            {snap.problem_solution_fit && (
                              <div className="text-[12px]">
                                Fit: {snap.problem_solution_fit}
                              </div>
                            )}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          SWOT Strengths
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top">
                            {renderListOrUnavailable(snap.strengths)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          SWOT Weaknesses & Threats
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top space-y-2">
                            {renderListOrUnavailable(snap.weaknesses)}
                            {snap.threats?.length > 0 && renderListOrUnavailable(snap.threats)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Deterministic Financial Summary
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top">
                            {renderFinancialSummaryCell(
                              snap.financial_summary,
                              snap.currency
                            )}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="sticky left-0 bg-[#f7f8f3] px-4 py-3 font-semibold text-[#11120f]">
                          Saved Reports Coverage
                        </td>
                        {internalSnapshots.map((snap) => (
                          <td key={snap.project_id} className="px-4 py-3 align-top space-y-1 text-[12px]">
                            <div>
                              <span className="font-semibold text-[#11120f]">Used:</span>{' '}
                              {snap.saved_reports_used?.length
                                ? snap.saved_reports_used.join(', ')
                                : 'None'}
                            </div>
                            <div className="text-[#77796f]">
                              <span className="font-semibold">Missing:</span>{' '}
                              {snap.missing_reports?.length
                                ? snap.missing_reports.join(', ')
                                : 'None'}
                            </div>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Mobile Stacked Comparison Cards */}
              <div className="flex flex-col gap-4 md:hidden">
                {internalSnapshots.map((snap) => (
                  <Card key={snap.project_id} surface="white" className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#e5e7df] pb-2">
                      <h3 className="text-[16px] font-semibold text-[#11120f]">
                        {snap.title}
                      </h3>
                      <Badge variant="neutral">{snap.industry}</Badge>
                    </div>
                    <div className="text-[13px] space-y-2 text-[#454839]">
                      <div>
                        <span className="font-semibold text-[#11120f]">Budget: </span>
                        <span className="font-mono">
                          {formatCurrency(snap.initial_budget, snap.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#11120f]">Target: </span>
                        {snap.target_customers} ({snap.target_location})
                      </div>
                      <div>
                        <span className="font-semibold text-[#11120f]">Problem: </span>
                        {snap.problem_statement || 'Not available'}
                      </div>
                      <div>
                        <span className="font-semibold text-[#11120f]">Solution: </span>
                        {snap.proposed_solution || 'Not available'}
                      </div>
                      <div>
                        <span className="font-semibold text-[#11120f]">Financials: </span>
                        {renderFinancialSummaryCell(snap.financial_summary, snap.currency)}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}

          {/* Tab 3: External Competitors */}
          {activeTab === 'competitors' && (
            <div className="flex flex-col gap-5">
              {externalGroups.map((group) => {
                const badgeMeta = getResearchStatusBadge(group.research_status)
                return (
                  <Card
                    key={group.project_id}
                    surface="white"
                    className="p-5 sm:p-6 flex flex-col gap-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7df] pb-3">
                      <div>
                        <h3 className="text-[16px] font-semibold text-[#11120f]">
                          {group.project_title}
                        </h3>
                        {group.search_query && (
                          <p className="text-[12px] text-[#77796f]">
                            Query: <span className="italic">{group.search_query}</span>
                          </p>
                        )}
                      </div>
                      <Badge variant={badgeMeta.variant}>{badgeMeta.label}</Badge>
                    </div>

                    {group.status_reason && (
                      <p className="text-[13px] text-[#454839]">
                        {group.status_reason}
                      </p>
                    )}

                    {group.competitors?.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {group.competitors.map((comp, cIdx) => (
                          <div
                            key={`${comp.name}-${cIdx}`}
                            className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4 flex flex-col gap-2"
                          >
                            <h4 className="text-[15px] font-semibold text-[#11120f]">
                              {comp.name}
                            </h4>
                            <p className="text-[13px] text-[#454839]">
                              {comp.product_or_service}
                            </p>
                            <div className="text-[12px] text-[#454839] space-y-1">
                              <div>
                                <span className="font-semibold text-[#11120f]">
                                  Customers:
                                </span>{' '}
                                {comp.target_customers}
                              </div>
                              <div>
                                <span className="font-semibold text-[#11120f]">
                                  Business Model:
                                </span>{' '}
                                {comp.business_model}
                              </div>
                              <div>
                                <span className="font-semibold text-[#11120f]">
                                  Pricing:
                                </span>{' '}
                                {comp.pricing}
                              </div>
                            </div>

                            {comp.source_urls?.length > 0 && (
                              <div className="pt-2 flex flex-wrap gap-2">
                                {comp.source_urls
                                  .filter((u) => isSafeHttpUrl(u))
                                  .map((url, uIdx) => (
                                    <a
                                      key={uIdx}
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md border border-[#e5e7df] bg-white px-2 py-1 text-[11px] font-medium text-[#11120f] hover:border-[#11120f]"
                                    >
                                      <span>Source {uIdx + 1}</span>
                                      <ExternalLink size={11} />
                                    </a>
                                  ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[13px] text-[#77796f]">
                        No external competitor profiles recorded for this project.
                      </p>
                    )}

                    {group.sources?.length > 0 && (
                      <div className="border-t border-[#e5e7df] pt-3">
                        <p className="text-[12px] font-semibold text-[#11120f] mb-2">
                          Retrieved Sources ({group.sources.length})
                        </p>
                        <ul className="flex flex-col gap-1.5 text-[12px]">
                          {group.sources.map((src, sIdx) => (
                            <li key={sIdx} className="flex flex-wrap items-center gap-2">
                              {isSafeHttpUrl(src.url) ? (
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-[#11120f] underline underline-offset-4 break-all"
                                >
                                  {src.title}
                                </a>
                              ) : (
                                <span>{src.title}</span>
                              )}
                              <span className="font-mono text-[11px] text-[#77796f]">
                                {src.date_status === 'available' && src.published_at
                                  ? formatDateTime(src.published_at)
                                  : 'Publication date unavailable'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          )}

          {activeReport.disclaimer && (
            <p className="text-[12px] leading-[18px] text-[#77796f]">
              {activeReport.disclaimer}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
