import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
  ExternalLink,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { analysisApi } from '../../api/analysis'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { SourceReferencesCard } from '../../components/workspace/SourceReferencesCard'
import { useAuth } from '../../context/useAuth'
import { formatDateTime } from '../../utils/formatters'

function CompetitorSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="h-56 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-56 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

export function CompetitorAnalysisPage() {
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

    analysisApi
      .getCompetitorAnalysis(projectId)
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
          loadError: err?.message || 'Unable to load saved competitor analysis.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runCompetitorAnalysis(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await analysisApi.generateCompetitorAnalysis(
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
          ? 'Competitor analysis refreshed with latest sources and saved.'
          : 'Competitor analysis generated and saved.'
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
        `${err?.message || 'Failed to generate competitor analysis.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <CompetitorSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Competitor Analysis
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

  const content = report?.analysis ?? null
  const competitors = content?.competitors ?? []
  const sources = content?.sources ?? []

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Competitor Analysis
              </h2>
              {report?.search_provider && (
                <Badge variant="dark-pill" className="uppercase text-[11px]">
                  {report.search_provider}
                </Badge>
              )}
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last generated ${formatDateTime(report.updated_at || report.created_at)}`
                : 'Discover real-world competitors via Tavily search and benchmark features, strengths, weaknesses, and positioning.'}
            </p>
          </div>

          <div className="shrink-0">
            {report ? (
              <Button
                variant="outline"
                size="sm"
                disabled={generating}
                onClick={() => setConfirmOpen(true)}
              >
                <RefreshCw
                  size={14}
                  className={generating ? 'animate-spin' : ''}
                />
                <span>
                  {generating ? 'Refreshing...' : 'Regenerate Analysis'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runCompetitorAnalysis(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Analyzing Competitors...'
                    : 'Generate Competitor Analysis'}
                </span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Generation Progress Banner */}
      {generating && (
        <div
          role="status"
          className="rounded-xl border border-[#20221c] bg-[#11120f] px-5 py-4 text-white flex items-center gap-3"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#c8ff00] animate-pulse shrink-0" />
          <div className="text-[13px]">
            <span className="font-medium">
              Benchmarking competitors for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — retrieving external Tavily sources and comparing offerings,
              strengths, and differentiation gaps...
            </span>
          </div>
        </div>
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{actionError}</span>
          </span>
        </div>
      )}

      {/* Success Banner */}
      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#11120f]/20 bg-[#eff1e8] px-4 py-3 text-[13px] font-medium text-[#11120f]"
        >
          <CheckCircle2 size={16} className="text-[#11120f] shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Empty State */}
      {!content ? (
        <Card
          surface="white"
          className="p-10 flex flex-col items-center text-center gap-4"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Users size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No competitor analysis generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Run grounded competitor intelligence for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              to identify real-world competitors, compare features and positioning,
              and uncover differentiation opportunities.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runCompetitorAnalysis(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating
                ? 'Analyzing Competitors...'
                : 'Generate Competitor Analysis'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Your Startup vs Landscape Overview */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Card surface="dark" className="lg:col-span-4 p-6 flex flex-col gap-3">
              <Badge variant="lime" className="w-fit text-[11px]">
                Your Startup
              </Badge>
              <h3 className="text-[18px] font-semibold text-white">
                {project.title}
              </h3>
              <p className="text-[13px] leading-[20px] text-[#e1e4cf]">
                {project.industry} · {project.target_location}
              </p>
              <p className="text-[13px] leading-[21px] text-[#e1e4cf] border-t border-[#20221c] pt-3">
                Target customers: {project.target_customers}
              </p>
            </Card>

            <Card surface="white" className="lg:col-span-8 p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#11120f]">
                  <Swords size={17} />
                  <h3 className="text-[16px] font-semibold">
                    Competitive Comparison &amp; Market Positioning
                  </h3>
                </div>
                <Badge variant="neutral" className="text-[11px]">
                  AI Synthesis
                </Badge>
              </div>
              <p className="text-[14px] leading-[24px] text-[#454839]">
                {content.competitive_comparison || '—'}
              </p>
            </Card>
          </section>

          {/* Competitor Comparison Table */}
          <Card surface="white" className="p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold text-[#11120f]">
                  External Competitors Matrix
                </h3>
                <p className="text-[13px] text-[#454839]">
                  Side-by-side summary of identified external competitors
                </p>
              </div>
              <span className="font-mono text-[12px] text-[#454839]">
                {competitors.length}{' '}
                {competitors.length === 1 ? 'competitor' : 'competitors'}
              </span>
            </div>

            {competitors.length === 0 ? (
              <p className="text-[13px] text-[#77796f]">
                No verified external competitors returned.
              </p>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#e5e7df] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                      <th className="py-2.5 pr-4">Competitor</th>
                      <th className="py-2.5 pr-4">Product / Service</th>
                      <th className="py-2.5 pr-4">Target Customers</th>
                      <th className="py-2.5">Key Features</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7df]">
                    {competitors.map((comp, idx) => (
                      <tr key={`row-${comp.name}-${idx}`} className="align-top">
                        <td className="py-3 pr-4 font-semibold text-[#11120f]">
                          {comp.name}
                        </td>
                        <td className="py-3 pr-4 text-[#454839]">
                          {comp.product_or_service}
                        </td>
                        <td className="py-3 pr-4 text-[#454839]">
                          {comp.target_customers}
                        </td>
                        <td className="py-3 text-[#454839]">
                          {(comp.main_features ?? []).slice(0, 3).join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Detailed Competitor Profile Cards */}
          <section className="flex flex-col gap-4">
            <h3 className="text-[17px] font-semibold text-[#11120f]">
              Competitor Breakdown
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {competitors.map((comp, idx) => (
                <Card
                  key={`card-${comp.name}-${idx}`}
                  surface="white"
                  className="p-6 flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e5e7df] pb-3">
                    <div>
                      <h4 className="text-[16px] font-semibold text-[#11120f]">
                        {comp.name}
                      </h4>
                      <p className="mt-1 text-[13px] text-[#454839]">
                        {comp.product_or_service}
                      </p>
                    </div>
                    <Badge variant="neutral" className="text-[11px]">
                      External Competitor
                    </Badge>
                  </div>

                  <div className="text-[13px] text-[#454839]">
                    <span className="font-medium text-[#11120f]">
                      Target Customers:{' '}
                    </span>
                    {comp.target_customers}
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                      Main Features
                    </p>
                    <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#454839]">
                      {(comp.main_features ?? []).map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#e5e7df] pt-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#11120f]">
                        Strengths
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#454839]">
                        {(comp.strengths ?? []).map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                        Weaknesses
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#454839]">
                        {(comp.weaknesses ?? []).map((w, i) => (
                          <li key={i}>• {w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {(comp.source_urls ?? []).length > 0 && (
                    <div className="border-t border-[#e5e7df] pt-3 flex flex-col gap-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                        Supporting Sources
                      </p>
                      {comp.source_urls.map((url, uIdx) => (
                        <a
                          key={`${url}-${uIdx}`}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 truncate font-mono text-[11px] text-[#11120f] hover:underline"
                        >
                          <ExternalLink size={12} className="shrink-0" />
                          <span className="truncate">{url}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </section>

          {/* Differentiation Opportunities & Recommendations */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Differentiation Opportunities & Gaps"
              icon={Target}
              items={content.differentiation_opportunities ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="Competitive Recommendations"
              icon={ListChecks}
              items={content.recommendations ?? []}
              accent="lime"
            />
          </section>

          {/* Transparency: Retrieved Facts vs AI Interpretations */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Retrieved Facts (External Search)"
              icon={BookOpen}
              items={content.retrieved_facts ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="AI Interpretations"
              icon={Compass}
              items={content.ai_interpretations ?? []}
            />
          </section>

          {/* Assumptions & Limitations */}
          <AnalysisListSection
            title="Assumptions & Limitations"
            icon={ShieldAlert}
            items={content.assumptions_and_limitations ?? []}
          />

          {/* Sources & References */}
          <SourceReferencesCard
            sources={sources}
            searchQuery={report?.search_query}
            searchProvider={report?.search_provider || 'tavily'}
          />
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate Competitor Analysis?"
        description="This will fetch fresh Tavily search sources and generate a new competitor analysis report. Your previous report remains visible until regeneration completes."
        confirmLabel="Regenerate Analysis"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runCompetitorAnalysis(true)}
      />
    </div>
  )
}
