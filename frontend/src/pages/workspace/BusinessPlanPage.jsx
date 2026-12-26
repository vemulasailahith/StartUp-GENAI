import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { businessPlanApi } from '../../api/businessPlan'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { SourceReferencesCard } from '../../components/workspace/SourceReferencesCard'
import { useAuth } from '../../context/useAuth'
import {
  formatCurrency,
  formatDateTime,
  formatStatusLabel,
} from '../../utils/formatters'

const DOCUMENT_SECTIONS = [
  { id: 'bp-1', num: '01', title: 'Executive Summary', key: 'executive_summary' },
  { id: 'bp-2', num: '02', title: 'Problem Statement', key: 'problem_statement' },
  { id: 'bp-3', num: '03', title: 'Proposed Solution', key: 'proposed_solution' },
  { id: 'bp-4', num: '04', title: 'Product / Service Description', key: 'product_service_description' },
  { id: 'bp-5', num: '05', title: 'Target Market', key: 'target_market' },
  { id: 'bp-6', num: '06', title: 'Market & Competitor Analysis', key: 'market_and_competitor_analysis' },
  { id: 'bp-7', num: '07', title: 'Marketing & Sales Strategy', key: 'marketing_and_sales_strategy' },
  { id: 'bp-8', num: '08', title: 'Business Model', key: 'business_model' },
  { id: 'bp-9', num: '09', title: 'Operations Plan', key: 'operations_plan' },
  { id: 'bp-10', num: '10', title: 'Financial Estimates', key: 'financial_estimates_narrative' },
  { id: 'bp-11', num: '11', title: 'Risks & Challenges', key: 'risks_and_challenges', isList: true },
  { id: 'bp-12', num: '12', title: 'Future Growth Opportunities', key: 'future_growth_opportunities', isList: true },
]

function BusinessPlanSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white" />
      <div className="h-96 rounded-xl border border-[#e5e7df] bg-white" />
    </div>
  )
}

export function BusinessPlanPage() {
  const { project } = useOutletContext()
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [state, setState] = useState({
    loadedProjectId: null,
    report: null,
    loadError: '',
  })
  const [reloadTick, setReloadTick] = useState(0)

  const [generating, setGenerating] = useState(false)
  const [exportingFormat, setExportingFormat] = useState('')
  const [actionError, setActionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)

  const projectId = project.id
  const isCurrentLoaded = state.loadedProjectId === projectId
  const loading = !isCurrentLoaded
  const report = isCurrentLoaded ? state.report : null
  const loadError = isCurrentLoaded ? state.loadError : ''

  const handleRetryLoad = useCallback(() => {
    setState({ loadedProjectId: null, report: null, loadError: '' })
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    businessPlanApi
      .getBusinessPlan(projectId)
      .then((data) => {
        if (cancelled) return
        setState({
          loadedProjectId: projectId,
          report: data,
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
        if (err?.status === 404) {
          setState({
            loadedProjectId: projectId,
            report: null,
            loadError: '',
          })
          return
        }
        setState({
          loadedProjectId: projectId,
          report: null,
          loadError: err?.message || 'Unable to load saved business plan.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runGeneration(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await businessPlanApi.generateBusinessPlan(
        projectId,
        forceRefresh
      )
      setState({
        loadedProjectId: projectId,
        report: result,
        loadError: '',
      })
      setConfirmOpen(false)
      setSuccessMessage(
        forceRefresh
          ? 'Business plan regenerated using your latest saved reports.'
          : 'Business plan generated and saved.'
      )
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote = err?.retryAfter
        ? ` Please wait ${err.retryAfter} seconds before retrying.`
        : ''
      setActionError(
        `${err?.message || 'Failed to generate business plan.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  async function handleExport(fmt) {
    if (exportingFormat) return
    setExportingFormat(fmt)
    setActionError('')
    try {
      await businessPlanApi.exportBusinessPlan(projectId, fmt, project.title)
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setActionError(err?.message || `Unable to export ${fmt.toUpperCase()}.`)
    } finally {
      setExportingFormat('')
    }
  }

  if (loading) {
    return <BusinessPlanSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Business Plan
          </h2>
        </div>
        <p className="text-[14px] text-[#454839]">{loadError}</p>
        <Button variant="dark" size="sm" onClick={handleRetryLoad}>
          <RefreshCw size={14} />
          <span>Retry</span>
        </Button>
      </Card>
    )
  }

  const sections = report?.sections ?? null
  const fin = report?.financial_snapshot ?? null
  const sources = report?.research_sources ?? []

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6 print:border-0 print:p-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Business Plan
              </h2>
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last generated ${formatDateTime(report.updated_at || report.created_at)} · ${project.title}`
                : 'Synthesize a 12-section investor-ready business plan from your project and saved reports.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
            {report ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport('pdf')}
                >
                  <Download size={14} />
                  <span>
                    {exportingFormat === 'pdf' ? 'Exporting...' : 'Export PDF'}
                  </span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport('docx')}
                >
                  <Download size={14} />
                  <span>
                    {exportingFormat === 'docx'
                      ? 'Exporting...'
                      : 'Export DOCX'}
                  </span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer size={14} />
                  <span>Print</span>
                </Button>
                <Button
                  variant="dark"
                  size="sm"
                  disabled={generating}
                  onClick={() => setConfirmOpen(true)}
                >
                  <RefreshCw
                    size={14}
                    className={generating ? 'animate-spin' : ''}
                  />
                  <span>
                    {generating ? 'Regenerating...' : 'Regenerate Plan'}
                  </span>
                </Button>
              </>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runGeneration(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Generating Business Plan...'
                    : 'Generate Business Plan'}
                </span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Progress / Error / Success Banners */}
      {generating && (
        <div
          role="status"
          className="rounded-xl border border-[#20221c] bg-[#11120f] px-5 py-4 text-white flex items-center gap-3 print:hidden"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#c8ff00] animate-pulse shrink-0" />
          <div className="text-[13px]">
            <span className="font-medium">
              Compiling 12-section business plan for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — integrating your saved venture reports, citations, and financial
              snapshot...
            </span>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 print:hidden"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#11120f]/20 bg-[#eff1e8] px-4 py-3 text-[13px] font-medium text-[#11120f] print:hidden"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Empty State */}
      {!sections ? (
        <Card
          surface="white"
          className="p-10 flex flex-col items-center text-center gap-4"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <FileText size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No business plan generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Generate a comprehensive 12-section business plan for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>
              . Any saved Idea Analysis, Validation, SWOT, Research, Canvas, and
              Financial Plan reports will be incorporated automatically.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runGeneration(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating
                ? 'Generating Business Plan...'
                : 'Generate Business Plan'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Source Reports Metadata */}
          {(report.source_reports_used?.length > 0 ||
            report.missing_source_reports?.length > 0) && (
            <Card surface="light" className="p-4 flex flex-col gap-2 text-[12px] print:hidden">
              {report.source_reports_used?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[#11120f]">
                    Saved reports used:
                  </span>
                  {report.source_reports_used.map((r) => (
                    <Badge key={r} variant="lime" className="px-2 py-0.5 text-[11px]">
                      {formatStatusLabel(r)}
                    </Badge>
                  ))}
                </div>
              )}
              {report.missing_source_reports?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[#454839]">
                  <span>Not yet generated (skipped):</span>
                  {report.missing_source_reports.map((r) => (
                    <Badge key={r} variant="neutral" className="px-2 py-0.5 text-[11px]">
                      {formatStatusLabel(r)}
                    </Badge>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Document Body + Table of Contents */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Sticky Table of Contents */}
            <aside className="lg:col-span-4 lg:sticky lg:top-6 print:hidden">
              <Card surface="white" className="p-5 flex flex-col gap-3">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                  Document Contents
                </p>
                <nav
                  aria-label="Business plan sections"
                  className="flex flex-col gap-1"
                >
                  {DOCUMENT_SECTIONS.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-[#454839] hover:bg-[#f7f8f3] hover:text-[#11120f] transition-colors"
                    >
                      <span className="font-mono text-[11px] text-[#77796f]">
                        {sec.num}
                      </span>
                      <span className="truncate">{sec.title}</span>
                    </a>
                  ))}
                </nav>
              </Card>
            </aside>

            {/* 12-Section Document */}
            <article className="lg:col-span-8 flex flex-col gap-5">
              <Card surface="white" className="p-6 sm:p-8 flex flex-col gap-8">
                {DOCUMENT_SECTIONS.map((sec) => {
                  const val = sections[sec.key]
                  return (
                    <section
                      key={sec.id}
                      id={sec.id}
                      className="scroll-mt-6 border-b border-[#e5e7df] pb-7 last:border-b-0 last:pb-0 flex flex-col gap-3"
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[13px] font-medium text-[#77796f]">
                          {sec.num}
                        </span>
                        <h3 className="text-[19px] font-semibold tracking-[-0.2px] text-[#11120f]">
                          {sec.title}
                        </h3>
                      </div>

                      {sec.isList ? (
                        <ul className="flex flex-col gap-2">
                          {(val ?? []).map((item, idx) => (
                            <li
                              key={`${sec.id}-${idx}`}
                              className="flex items-start gap-2.5 text-[14px] leading-[23px] text-[#454839]"
                            >
                              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#11120f]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[14px] leading-[24px] text-[#454839] whitespace-pre-line">
                          {val || '—'}
                        </p>
                      )}

                      {/* Embedded Financial Snapshot inside Section 10 */}
                      {sec.key === 'financial_estimates_narrative' && (
                        <div className="mt-2 rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4 flex flex-col gap-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#11120f]">
                              Saved Financial Snapshot
                            </span>
                            {fin ? (
                              <Badge variant="dark-pill" className="font-mono text-[11px]">
                                {fin.currency} · Deterministic
                              </Badge>
                            ) : (
                              <Badge variant="neutral" className="text-[11px]">
                                Not Calculated Yet
                              </Badge>
                            )}
                          </div>

                          {!fin ? (
                            <p className="text-[13px] text-[#454839]">
                              Financial estimates have not yet been calculated in
                              the Financial Planning module.
                            </p>
                          ) : (
                            <>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                                <div className="rounded-lg bg-white p-2.5 border border-[#e5e7df]">
                                  <p className="text-[#454839]">Monthly Revenue</p>
                                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                                    {formatCurrency(
                                      fin.calculations.monthly_revenue,
                                      fin.currency
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-white p-2.5 border border-[#e5e7df]">
                                  <p className="text-[#454839]">Monthly Expenses</p>
                                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                                    {formatCurrency(
                                      fin.calculations.monthly_total_expenses,
                                      fin.currency
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-white p-2.5 border border-[#e5e7df]">
                                  <p className="text-[#454839]">Monthly Profit/Loss</p>
                                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                                    {formatCurrency(
                                      fin.calculations.monthly_profit_or_loss,
                                      fin.currency
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-white p-2.5 border border-[#e5e7df]">
                                  <p className="text-[#454839]">Break-even</p>
                                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                                    {fin.calculations.break_even_achievable &&
                                    fin.calculations.break_even_units !== null
                                      ? `${fin.calculations.break_even_units} units`
                                      : 'N/A'}
                                  </p>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </section>
                  )
                })}
              </Card>

              {/* Findings, AI Suggestions & Assumptions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {sections.research_findings?.length > 0 && (
                  <AnalysisListSection
                    title="Retrieved Research Findings"
                    icon={BookOpen}
                    items={sections.research_findings}
                    accent="lime"
                  />
                )}
                <AnalysisListSection
                  title="AI Strategic Suggestions"
                  icon={Sparkles}
                  items={sections.ai_suggestions ?? []}
                  accent="lime"
                />
              </div>

              <AnalysisListSection
                title="Assumptions & Limitations"
                icon={ShieldAlert}
                items={sections.assumptions_and_limitations ?? []}
              />

              {sources.length > 0 && (
                <SourceReferencesCard sources={sources} />
              )}

              <p className="text-[12px] leading-[18px] text-[#77796f]">
                {report.disclaimer}
              </p>
            </article>
          </div>
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate Business Plan?"
        description="This will synthesize a fresh 12-section business plan using your latest saved project reports. Your previous business plan remains visible until regeneration completes."
        confirmLabel="Regenerate Plan"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runGeneration(true)}
      />
    </div>
  )
}
