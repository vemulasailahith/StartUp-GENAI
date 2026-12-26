import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  LayoutGrid,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { analysisApi } from '../../api/analysis'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { useAuth } from '../../context/useAuth'
import { formatDateTime } from '../../utils/formatters'

function SwotSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="h-52 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-52 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-52 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-52 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

function SwotQuadrant({
  title,
  tag,
  icon: Icon,
  items = [],
  positive = false,
}) {
  return (
    <Card
      surface={positive ? 'white' : 'light'}
      className="p-6 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#e5e7df] pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              positive
                ? 'bg-[#11120f] text-[#c8ff00]'
                : 'bg-[#eff1e8] text-[#11120f]'
            }`}
          >
            <Icon size={16} />
          </div>
          <h3 className="text-[16px] font-semibold text-[#11120f]">{title}</h3>
        </div>
        <Badge variant="neutral" className="text-[11px]">
          {tag}
        </Badge>
      </div>

      {items.length === 0 ? (
        <p className="text-[13px] text-[#77796f]">No items returned.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item, idx) => (
            <li
              key={`${title}-${idx}`}
              className="flex items-start gap-2.5 text-[14px] leading-[22px] text-[#454839]"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#11120f]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function SwotAnalysisPage() {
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
      .getSwotAnalysis(projectId)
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
          loadError: err?.message || 'Unable to load saved SWOT analysis.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runSwot(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await analysisApi.generateSwotAnalysis(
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
          ? 'SWOT analysis regenerated and saved.'
          : 'SWOT analysis generated and saved.'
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
        `${err?.message || 'Failed to generate SWOT analysis.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <SwotSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load SWOT Analysis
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

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                SWOT Analysis
              </h2>
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last generated ${formatDateTime(report.updated_at || report.created_at)}`
                : 'Evaluate internal strengths and weaknesses alongside external opportunities and threats.'}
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
                  {generating ? 'Regenerating...' : 'Regenerate SWOT'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runSwot(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating ? 'Generating SWOT...' : 'Generate SWOT Analysis'}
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
              Generating SWOT matrix for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — synthesizing strengths, weaknesses, opportunities, threats, and
              strategic recommendations...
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
            <LayoutGrid size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No SWOT analysis generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Generate a dedicated four-quadrant SWOT analysis for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              covering internal strengths and weaknesses, external opportunities
              and threats, and strategic recommendations.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runSwot(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating ? 'Generating SWOT...' : 'Generate SWOT Analysis'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* 4-Quadrant SWOT Matrix */}
          <section
            aria-label="SWOT Matrix"
            className="grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            <SwotQuadrant
              title="Strengths"
              tag="Internal · Advantage"
              icon={CheckCircle2}
              items={content.strengths ?? []}
              positive
            />
            <SwotQuadrant
              title="Weaknesses"
              tag="Internal · Limitation"
              icon={AlertTriangle}
              items={content.weaknesses ?? []}
            />
            <SwotQuadrant
              title="Opportunities"
              tag="External · Growth"
              icon={TrendingUp}
              items={content.opportunities ?? []}
              positive
            />
            <SwotQuadrant
              title="Threats"
              tag="External · Risk"
              icon={ShieldAlert}
              items={content.threats ?? []}
            />
          </section>

          {/* Strategic Recommendations */}
          <AnalysisListSection
            title="Strategic Recommendations"
            icon={ArrowRight}
            items={content.strategic_recommendations ?? []}
            accent="lime"
          />
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate SWOT Analysis?"
        description="This will run a fresh AI SWOT analysis on your startup project and save a new report. Your previous report remains visible until regeneration completes."
        confirmLabel="Regenerate SWOT"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runSwot(true)}
      />
    </div>
  )
}
