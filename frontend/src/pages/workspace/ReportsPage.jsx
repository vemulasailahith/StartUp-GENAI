import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import {
  AlertCircle,
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { reportsApi } from '../../api/reports'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { SourceReferencesCard } from '../../components/workspace/SourceReferencesCard'
import { useAuth } from '../../context/useAuth'
import { formatCurrency, formatDateTime } from '../../utils/formatters'

const REPORT_TYPES = [
  { value: 'idea_analysis', label: 'Idea Analysis' },
  { value: 'idea_validation', label: 'Idea Validation' },
  { value: 'swot_analysis', label: 'SWOT Analysis' },
  { value: 'market_research', label: 'Market Research' },
  { value: 'competitor_analysis', label: 'Competitor Analysis' },
  { value: 'business_model_canvas', label: 'Business Model Canvas' },
  { value: 'financial_plan', label: 'Financial Plan' },
  { value: 'business_plan', label: 'Business Plan' },
  { value: 'pitch_deck', label: 'Pitch Deck' },
  { value: 'project_comparison', label: 'Project Comparison' },
]

const REPORT_EXPORT_FORMATS = {
  business_plan: ['pdf', 'docx'],
  pitch_deck: ['pptx'],
}

function getReportTypeLabel(type) {
  return (
    REPORT_TYPES.find((item) => item.value === type)?.label ||
    String(type || 'Report').replace(/_/g, ' ')
  )
}

function formatFieldLabel(key) {
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function extractPreviewParts(detail) {
  const analysis = detail?.analysis && typeof detail.analysis === 'object' ? detail.analysis : {}
  const sources =
    analysis.research_sources ||
    analysis.sources ||
    analysis.sources_used ||
    []

  const assumptions =
    analysis.assumptions_and_limitations ||
    analysis.research_assumptions_and_limitations ||
    analysis.assumptions ||
    analysis.key_assumptions ||
    []

  const aiSuggestions =
    analysis.ai_suggestions ||
    analysis.recommendations ||
    analysis.strategic_recommendations ||
    []

  const financialSnapshot =
    analysis.financial_snapshot ||
    (detail?.report_type === 'financial_plan' ? analysis.metrics || analysis : null)

  const disclaimer = typeof analysis.disclaimer === 'string' ? analysis.disclaimer : ''

  const omittedKeys = new Set([
    'research_sources',
    'sources',
    'sources_used',
    'assumptions_and_limitations',
    'research_assumptions_and_limitations',
    'assumptions',
    'key_assumptions',
    'ai_suggestions',
    'recommendations',
    'strategic_recommendations',
    'financial_snapshot',
    'disclaimer',
    'cited_source_urls',
  ])

  const bodyEntries = Object.entries(analysis).filter(
    ([k, v]) => !omittedKeys.has(k) && v !== null && v !== undefined && v !== ''
  )

  return {
    sources: Array.isArray(sources) ? sources : [],
    assumptions: Array.isArray(assumptions) ? assumptions : [],
    aiSuggestions: Array.isArray(aiSuggestions) ? aiSuggestions : [],
    financialSnapshot:
      financialSnapshot && typeof financialSnapshot === 'object'
        ? financialSnapshot
        : null,
    disclaimer,
    bodyEntries,
  }
}

function StructuredValue({ value, depth = 0 }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-[#77796f]">—</span>
  }

  if (typeof value === 'boolean') {
    return <span className="font-mono text-[13px]">{value ? 'Yes' : 'No'}</span>
  }

  if (typeof value === 'number') {
    return <span className="font-mono text-[13px]">{value.toLocaleString('en-IN')}</span>
  }

  if (typeof value === 'string') {
    if (isSafeHttpUrl(value)) {
      return (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[13px] font-medium text-[#11120f] underline underline-offset-4 break-all"
        >
          {value}
        </a>
      )
    }
    return (
      <p className="text-[14px] leading-[22px] text-[#454839] whitespace-pre-wrap break-words">
        {value}
      </p>
    )
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-[13px] text-[#77796f]">None recorded</span>
    }

    if (value.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return (
        <ul className="flex flex-col gap-1.5">
          {value.map((item, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2 text-[14px] leading-[22px] text-[#454839]"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#11120f]" />
              <span className="break-words">{String(item)}</span>
            </li>
          ))}
        </ul>
      )
    }

    return (
      <div className="flex flex-col gap-3">
        {value.map((item, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4"
          >
            <StructuredValue value={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    )
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value).filter(
      ([, v]) => v !== null && v !== undefined && v !== ''
    )
    if (entries.length === 0) {
      return <span className="text-[13px] text-[#77796f]">—</span>
    }

    return (
      <div className={`flex flex-col ${depth > 0 ? 'gap-2.5' : 'gap-4'}`}>
        {entries.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1">
            <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
              {formatFieldLabel(k)}
            </h4>
            <StructuredValue value={v} depth={depth + 1} />
          </div>
        ))}
      </div>
    )
  }

  return null
}

function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <Card surface="white" className="p-6 h-24" />
      <Card surface="white" className="p-6 h-64" />
    </div>
  )
}

export function ReportsPage() {
  const { project } = useOutletContext()
  const projectId = project.id
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [listState, setListState] = useState({
    loadedProjectId: null,
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
    loadError: '',
  })
  const [reloadTick, setReloadTick] = useState(0)
  const [filterState, setFilterState] = useState({
    projectId,
    reportType: '',
    page: 1,
  })
  const [sortOrder, setSortOrder] = useState('newest')

  const [selected, setSelected] = useState({ projectId: null, reportId: null })
  const [detailState, setDetailState] = useState({
    loadedReportId: null,
    detail: null,
    loading: false,
    error: '',
  })

  const [actionError, setActionError] = useState('')
  const [downloadingKey, setDownloadingKey] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const reportTypeFilter =
    filterState.projectId === projectId ? filterState.reportType : ''
  const page = filterState.projectId === projectId ? filterState.page : 1
  const selectedId =
    selected.projectId === projectId ? selected.reportId : null

  const isCurrentLoaded = listState.loadedProjectId === projectId
  const loading = !isCurrentLoaded
  const rawItems = useMemo(
    () => (isCurrentLoaded ? listState.items : []),
    [isCurrentLoaded, listState.items]
  )
  const total = isCurrentLoaded ? listState.total : 0
  const totalPages = isCurrentLoaded ? listState.totalPages : 1
  const loadError = isCurrentLoaded ? listState.loadError : ''

  useEffect(() => {
    let cancelled = false

    reportsApi
      .listByProject(projectId, {
        page,
        limit: 10,
        reportType: reportTypeFilter,
      })
      .then((data) => {
        if (cancelled) return
        setListState({
          loadedProjectId: projectId,
          items: Array.isArray(data?.items) ? data.items : [],
          total: Number(data?.total || 0),
          page: Number(data?.page || page),
          totalPages: Math.max(1, Number(data?.total_pages || 1)),
          loadError: '',
        })
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setListState({
          loadedProjectId: projectId,
          items: [],
          total: 0,
          page: 1,
          totalPages: 1,
          loadError: err?.message || 'Unable to load saved reports.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [projectId, page, reportTypeFilter, reloadTick, logout, navigate])

  const sortedItems = useMemo(() => {
    const copy = [...rawItems]
    copy.sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0
      return sortOrder === 'oldest' ? aTime - bTime : bTime - aTime
    })
    return copy
  }, [rawItems, sortOrder])

  async function handleOpenReport(reportId) {
    setSelected({ projectId, reportId })
    setActionError('')
    setDetailState({ loadedReportId: null, detail: null, loading: true, error: '' })
    try {
      const data = await reportsApi.getById(reportId)
      setDetailState({
        loadedReportId: reportId,
        detail: data,
        loading: false,
        error: '',
      })
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setDetailState({
        loadedReportId: reportId,
        detail: null,
        loading: false,
        error: err?.message || 'Unable to load report details.',
      })
    }
  }

  async function handleDownload(reportId, reportType, fmt) {
    const key = `${reportId}:${fmt}`
    if (downloadingKey) return
    setDownloadingKey(key)
    setActionError('')
    try {
      await reportsApi.download(reportId, fmt, project.title, reportType)
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setActionError(err?.message || `Unable to export ${fmt.toUpperCase()}.`)
    } finally {
      setDownloadingKey('')
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setActionError('')
    const targetId = deleteTarget.id
    try {
      await reportsApi.remove(targetId)
      setDeleteTarget(null)
      if (selectedId === targetId) {
        setSelected({ projectId: null, reportId: null })
        setDetailState({
          loadedReportId: null,
          detail: null,
          loading: false,
          error: '',
        })
      }
      setListState((prev) => ({ ...prev, loadedProjectId: null }))
      setReloadTick((prev) => prev + 1)
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setActionError(err?.message || 'Unable to delete report.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const activeDetail =
    selectedId && detailState.loadedReportId === selectedId
      ? detailState.detail
      : null
  const previewParts = useMemo(
    () => (activeDetail ? extractPreviewParts(activeDetail) : null),
    [activeDetail]
  )

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header & Filter Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Reports & Exports
              </h2>
              <Badge variant="neutral" className="font-mono text-[11px]">
                {total} saved {total === 1 ? 'report' : 'reports'}
              </Badge>
            </div>
            <p className="text-[13px] text-[#454839]">
              Browse saved startup reports for {project?.title || 'this project'} and export supported deliverables.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by report type"
              value={reportTypeFilter}
              onChange={(e) => {
                setFilterState({
                  projectId,
                  reportType: e.target.value,
                  page: 1,
                })
                setListState((prev) => ({ ...prev, loadedProjectId: null }))
              }}
              className="rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
            >
              <option value="">All Report Types</option>
              {REPORT_TYPES.map((rt) => (
                <option key={rt.value} value={rt.value}>
                  {rt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort reports"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>
      </Card>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {loading ? (
        <ReportsSkeleton />
      ) : loadError ? (
        <Card surface="white" className="p-6 flex flex-col items-start gap-4">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertCircle size={20} />
            <h3 className="text-[17px] font-semibold">Unable to load reports</h3>
          </div>
          <p className="text-[14px] text-[#454839]">{loadError}</p>
          <Button
            variant="dark"
            size="sm"
            onClick={() => {
              setListState((prev) => ({ ...prev, loadedProjectId: null }))
              setReloadTick((prev) => prev + 1)
            }}
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </Button>
        </Card>
      ) : sortedItems.length === 0 ? (
        <Card surface="white" className="p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Archive size={22} />
          </div>
          <h3 className="mt-4 text-[18px] font-semibold text-[#11120f]">
            {reportTypeFilter
              ? `No ${getReportTypeLabel(reportTypeFilter)} reports saved`
              : 'No saved reports yet'}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-[22px] text-[#454839]">
            {reportTypeFilter
              ? 'Switch the filter to view other report types for this project.'
              : 'Generate an Idea Analysis, Market Research, Business Plan, or Pitch Deck in the project workspace to view and export it here.'}
          </p>
          {reportTypeFilter && (
            <div className="mt-5 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilterState({ projectId, reportType: '', page: 1 })
                  setListState((prev) => ({ ...prev, loadedProjectId: null }))
                }}
              >
                Show All Reports
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Saved Reports List */}
          <div className="xl:col-span-5 flex flex-col gap-3">
            {sortedItems.map((item) => {
              const formats = REPORT_EXPORT_FORMATS[item.report_type] || []
              const isSelected = selectedId === item.id

              return (
                <Card
                  key={item.id}
                  surface="white"
                  className={`p-4 transition-colors ${
                    isSelected ? 'border-[#11120f] ring-1 ring-[#11120f]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={isSelected ? 'lime' : 'neutral'}>
                          {getReportTypeLabel(item.report_type)}
                        </Badge>
                        {item.model_id && (
                          <Badge variant="neutral" className="font-mono text-[10px]">
                            {item.model_id}
                          </Badge>
                        )}
                        {item.search_provider && (
                          <Badge variant="dark-pill" className="uppercase text-[10px]">
                            {item.search_provider}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#77796f] mt-1">
                        <span>Created {formatDateTime(item.created_at)}</span>
                        {item.updated_at && (
                          <span>Updated {formatDateTime(item.updated_at)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-[#e5e7df] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant={isSelected ? 'dark' : 'outline'}
                        size="sm"
                        onClick={() => handleOpenReport(item.id)}
                      >
                        <Eye size={13} />
                        <span>{isSelected ? 'Viewing' : 'Preview'}</span>
                      </Button>

                      {formats.map((fmt) => (
                        <Button
                          key={fmt}
                          variant="outline"
                          size="sm"
                          disabled={Boolean(downloadingKey)}
                          onClick={() =>
                            handleDownload(item.id, item.report_type, fmt)
                          }
                        >
                          <Download size={13} />
                          <span>
                            {downloadingKey === `${item.id}:${fmt}`
                              ? 'Exporting...'
                              : fmt.toUpperCase()}
                          </span>
                        </Button>
                      ))}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Delete ${getReportTypeLabel(item.report_type)} report`}
                      onClick={() => setDeleteTarget(item)}
                      className="text-red-700 hover:bg-red-50 hover:border-red-200"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </Card>
              )
            })}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setFilterState((prev) => ({
                      projectId,
                      reportType: prev.projectId === projectId ? prev.reportType : '',
                      page: Math.max(1, page - 1),
                    }))
                    setListState((prev) => ({ ...prev, loadedProjectId: null }))
                  }}
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </Button>
                <span className="font-mono text-[12px] text-[#454839]">
                  Page {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setFilterState((prev) => ({
                      projectId,
                      reportType: prev.projectId === projectId ? prev.reportType : '',
                      page: Math.min(totalPages, page + 1),
                    }))
                    setListState((prev) => ({ ...prev, loadedProjectId: null }))
                  }}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </Button>
              </div>
            )}
          </div>

          {/* Inline Report Preview Panel */}
          <div className="xl:col-span-7">
            {!selectedId ? (
              <Card surface="white" className="p-8 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#eff1e8] text-[#11120f]">
                  <FileText size={20} />
                </div>
                <h3 className="mt-3 text-[16px] font-semibold text-[#11120f]">
                  Select a report to preview
                </h3>
                <p className="mt-1 text-[13px] text-[#454839]">
                  Click Preview on any saved report to inspect its structured sections, sources, and export options.
                </p>
              </Card>
            ) : detailState.loading ? (
              <Card surface="white" className="p-6 h-72 animate-pulse" />
            ) : detailState.error ? (
              <Card surface="white" className="p-6 flex flex-col items-start gap-3">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertCircle size={18} />
                  <h3 className="text-[16px] font-semibold">
                    Unable to load report preview
                  </h3>
                </div>
                <p className="text-[13px] text-[#454839]">{detailState.error}</p>
                <Button
                  variant="dark"
                  size="sm"
                  onClick={() => handleOpenReport(selectedId)}
                >
                  Retry
                </Button>
              </Card>
            ) : activeDetail && previewParts ? (
              <div className="flex flex-col gap-5">
                <Card surface="white" className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#e5e7df]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[18px] font-semibold text-[#11120f]">
                          {getReportTypeLabel(activeDetail.report_type)}
                        </h3>
                        {activeDetail.model_id && (
                          <Badge variant="neutral" className="font-mono text-[11px]">
                            {activeDetail.model_id}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-[12px] text-[#77796f]">
                        Created {formatDateTime(activeDetail.created_at)}
                        {activeDetail.updated_at
                          ? ` · Updated ${formatDateTime(activeDetail.updated_at)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(REPORT_EXPORT_FORMATS[activeDetail.report_type] || []).map(
                        (fmt) => (
                          <Button
                            key={fmt}
                            variant="dark"
                            size="sm"
                            disabled={Boolean(downloadingKey)}
                            onClick={() =>
                              handleDownload(
                                activeDetail.id,
                                activeDetail.report_type,
                                fmt
                              )
                            }
                          >
                            <Download size={14} />
                            <span>
                              {downloadingKey === `${activeDetail.id}:${fmt}`
                                ? 'Exporting...'
                                : `Export ${fmt.toUpperCase()}`}
                            </span>
                          </Button>
                        )
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label="Close preview"
                        onClick={() => setSelected({ projectId: null, reportId: null })}
                      >
                        <X size={14} />
                      </Button>
                    </div>
                  </div>

                  {/* Financial Snapshot (when present) */}
                  {previewParts.financialSnapshot && (
                    <div className="mt-5 rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4">
                      <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#454839] mb-3">
                        Financial Figures
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {Object.entries(previewParts.financialSnapshot)
                          .filter(([, v]) => typeof v === 'number' || typeof v === 'string')
                          .slice(0, 9)
                          .map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-white p-3 border border-[#e5e7df]">
                              <p className="text-[11px] text-[#77796f]">
                                {formatFieldLabel(k)}
                              </p>
                              <p className="mt-0.5 font-mono text-[14px] font-semibold text-[#11120f]">
                                {typeof v === 'number' && !k.includes('units') && !k.includes('months')
                                  ? formatCurrency(
                                      v,
                                      previewParts.financialSnapshot.currency || 'INR'
                                    )
                                  : String(v)}
                              </p>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Main Structured Sections */}
                  <div className="mt-5 flex flex-col gap-5">
                    {previewParts.bodyEntries.map(([key, val]) => (
                      <section
                        key={key}
                        className="border-b border-[#e5e7df] pb-4 last:border-b-0 last:pb-0"
                      >
                        <h4 className="text-[14px] font-semibold text-[#11120f] mb-2">
                          {formatFieldLabel(key)}
                        </h4>
                        <StructuredValue value={val} />
                      </section>
                    ))}
                  </div>
                </Card>

                {/* Retrieved Sources (Separated from AI Guidance) */}
                {previewParts.sources.length > 0 && (
                  <SourceReferencesCard
                    sources={previewParts.sources}
                    searchQuery={activeDetail.search_query || ''}
                    searchProvider={activeDetail.search_provider || 'tavily'}
                  />
                )}

                {/* AI Recommendations & Assumptions */}
                {previewParts.aiSuggestions.length > 0 && (
                  <AnalysisListSection
                    title="AI-Generated Recommendations"
                    icon={Sparkles}
                    items={previewParts.aiSuggestions}
                    accent="lime"
                  />
                )}

                {previewParts.assumptions.length > 0 && (
                  <AnalysisListSection
                    title="Assumptions & Limitations"
                    icon={ShieldAlert}
                    items={previewParts.assumptions}
                  />
                )}

                {previewParts.disclaimer && (
                  <p className="text-[12px] leading-[18px] text-[#77796f]">
                    {previewParts.disclaimer}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-report-title"
        >
          <div className="w-full max-w-[440px] rounded-2xl border border-[#e5e7df] bg-white p-6 text-[#11120f] animate-fade-up">
            <div className="flex items-start justify-between gap-3">
              <h3 id="delete-report-title" className="text-[18px] font-semibold">
                Delete Report?
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                disabled={deleting}
                aria-label="Close delete dialog"
                className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-3 text-[14px] leading-[22px] text-[#454839]">
              Are you sure you want to delete this{' '}
              <span className="font-semibold text-[#11120f]">
                {getReportTypeLabel(deleteTarget.report_type)}
              </span>{' '}
              report? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="dark"
                size="sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="bg-red-700 text-white hover:bg-red-800"
              >
                {deleting ? 'Deleting...' : 'Delete Report'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
