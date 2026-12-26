import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCheck,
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

function ResearchSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="h-48 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-48 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

export function MarketResearchPage() {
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
      .getMarketResearch(projectId)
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
          loadError: err?.message || 'Unable to load saved market research.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runResearch(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await analysisApi.generateMarketResearch(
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
          ? 'Market research refreshed with latest sources and saved.'
          : 'Market research generated and saved.'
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
        `${err?.message || 'Failed to generate market research.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <ResearchSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Market Research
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
  const personas = content?.customer_personas ?? []
  const sources = content?.sources ?? []

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Market Research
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
                : 'Retrieve real-time web research via Tavily and synthesize target segments, personas, trends, and demand.'}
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
                  {generating ? 'Refreshing...' : 'Regenerate Research'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runResearch(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Researching Market...'
                    : 'Generate Market Research'}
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
              Researching market for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — retrieving external Tavily sources and synthesizing segments,
              personas, and demand...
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
            <Globe size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No market research generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Run grounded market research for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              to fetch live external sources and organize industry trends,
              customer personas, and market entry opportunities.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runResearch(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating
                ? 'Researching Market...'
                : 'Generate Market Research'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Market Overview & Demand Assessment */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Card surface="white" className="lg:col-span-7 p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#11120f]">
                  <Compass size={17} />
                  <h3 className="text-[16px] font-semibold">Market Overview</h3>
                </div>
                <Badge variant="neutral" className="text-[11px]">
                  AI Synthesis
                </Badge>
              </div>
              <p className="text-[14px] leading-[24px] text-[#454839]">
                {content.industry_overview || '—'}
              </p>
            </Card>

            <Card surface="sage" className="lg:col-span-5 p-6 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#11120f]">
                  <TrendingUp size={17} />
                  <h3 className="text-[16px] font-semibold">
                    Preliminary Demand Assessment
                  </h3>
                </div>
                <Badge variant="neutral" className="text-[11px]">
                  AI Synthesis
                </Badge>
              </div>
              <p className="text-[14px] leading-[24px] text-[#454839]">
                {content.preliminary_demand_assessment || '—'}
              </p>
            </Card>
          </section>

          {/* Target Segments & Customer Needs */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Target Market & Segments"
              icon={Layers}
              items={content.target_market_and_segments ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="Customer Needs"
              icon={Users}
              items={content.customer_needs ?? []}
            />
          </section>

          {/* Customer Personas */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <UserCheck size={18} className="text-[#11120f]" />
              <h3 className="text-[17px] font-semibold text-[#11120f]">
                Customer Personas
              </h3>
            </div>
            {personas.length === 0 ? (
              <Card surface="white" className="p-5 text-[13px] text-[#77796f]">
                No customer personas returned.
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {personas.map((persona, idx) => (
                  <Card
                    key={`${persona.name}-${idx}`}
                    surface="white"
                    className="p-5 flex flex-col gap-3"
                  >
                    <div>
                      <h4 className="text-[15px] font-semibold text-[#11120f]">
                        {persona.name}
                      </h4>
                      <p className="mt-1 text-[13px] leading-[20px] text-[#454839]">
                        {persona.description}
                      </p>
                    </div>
                    <div className="border-t border-[#e5e7df] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                        Pain Points
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#454839]">
                        {(persona.pain_points ?? []).map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="border-t border-[#e5e7df] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                        Goals
                      </p>
                      <ul className="mt-1.5 flex flex-col gap-1 text-[13px] text-[#454839]">
                        {(persona.goals ?? []).map((g, i) => (
                          <li key={i}>• {g}</li>
                        ))}
                      </ul>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Industry Trends & Market Opportunities */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Industry Trends"
              icon={TrendingUp}
              items={content.market_trends ?? []}
            />
            <AnalysisListSection
              title="Market Opportunities"
              icon={Sparkles}
              items={content.market_opportunities ?? []}
              accent="lime"
            />
          </section>

          {/* Transparency: External Facts vs AI Interpretations */}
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

          {/* Recommendations & Assumptions/Limitations */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Market Entry Recommendations"
              icon={ListChecks}
              items={content.market_entry_recommendations ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="Assumptions & Limitations"
              icon={ShieldAlert}
              items={content.assumptions_and_limitations ?? []}
            />
          </section>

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
        title="Regenerate Market Research?"
        description="This will fetch fresh Tavily search sources and generate a new market research report. Your previous report remains visible until regeneration completes."
        confirmLabel="Regenerate Research"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runResearch(true)}
      />
    </div>
  )
}
