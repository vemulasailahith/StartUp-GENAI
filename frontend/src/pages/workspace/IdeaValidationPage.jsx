import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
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

function ValidationSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 h-44 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="lg:col-span-4 h-44 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

export function IdeaValidationPage() {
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
      .getIdeaValidation(projectId)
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
          loadError: err?.message || 'Unable to load saved idea validation.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runValidation(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await analysisApi.generateIdeaValidation(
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
          ? 'Idea validation regenerated and saved.'
          : 'Idea validation generated and saved.'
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
        `${err?.message || 'Failed to generate idea validation.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <ValidationSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Idea Validation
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
  const score =
    typeof content?.validation_score === 'number'
      ? Math.max(0, Math.min(100, content.validation_score))
      : null

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                AI Idea Validation
              </h2>
              <Badge variant="dark-pill" className="text-[11px]">
                Preliminary AI Assessment
              </Badge>
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last generated ${formatDateTime(report.updated_at || report.created_at)}`
                : 'Evaluate problem-solution fit, strengths, weaknesses, market opportunities, risks, and validation score.'}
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
                  {generating ? 'Regenerating...' : 'Regenerate Validation'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runValidation(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Validating Idea...'
                    : 'Generate Validation'}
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
            <span className="font-medium">Validating {project.title}</span>{' '}
            <span className="text-[#e1e4cf]">
              — assessing problem-solution fit, feasibility, risks, and score
              limitations...
            </span>
          </div>
        </div>
      )}

      {/* Action Error Banner (preserves any existing report) */}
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
            <ShieldCheck size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No validation report generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Run an AI validation on{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              for a structured assessment of problem-solution fit, feasibility,
              key assumptions, and actionable recommendations.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runValidation(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating ? 'Validating Idea...' : 'Generate Validation'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Overall Assessment: Problem-Solution Fit + Validation Score */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Card surface="white" className="lg:col-span-8 p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-[#11120f]">
                <ClipboardCheck size={17} />
                <h3 className="text-[16px] font-semibold">
                  Problem-Solution Fit
                </h3>
              </div>
              <p className="text-[14px] leading-[24px] text-[#454839]">
                {content.problem_solution_fit || '—'}
              </p>
            </Card>

            <Card
              surface="dark"
              className="lg:col-span-4 p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-[12px] font-medium tracking-[0.1px] text-[#e1e4cf]">
                  Preliminary Validation Score
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-mono text-[38px] font-semibold leading-none text-[#c8ff00]">
                    {score !== null ? score : '—'}
                  </span>
                  {score !== null && (
                    <span className="font-mono text-[14px] text-[#e1e4cf]">
                      / 100
                    </span>
                  )}
                </div>
              </div>

              {score !== null && (
                <div className="flex flex-col gap-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#20221c]">
                    <div
                      className="h-full rounded-full bg-[#c8ff00]"
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  {content.score_limitations && (
                    <p className="text-[12px] leading-[18px] text-[#e1e4cf]">
                      {content.score_limitations}
                    </p>
                  )}
                </div>
              )}
            </Card>
          </section>

          {/* Strengths vs Weaknesses */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Strengths"
              icon={CheckCircle2}
              items={content.strengths ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="Weaknesses"
              icon={AlertTriangle}
              items={content.weaknesses ?? []}
            />
          </section>

          {/* Market Opportunities vs Risks & Challenges */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Market Opportunities"
              icon={TrendingUp}
              items={content.market_opportunities ?? []}
              accent="lime"
            />
            <AnalysisListSection
              title="Risks & Challenges"
              icon={ShieldAlert}
              items={content.risks_and_challenges ?? []}
            />
          </section>

          {/* Preliminary Feasibility Assessment */}
          <Card surface="sage" className="p-6 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#11120f]">
                Preliminary Feasibility Assessment
              </h3>
              <span className="text-[12px] text-[#454839]">
                AI-generated assessment (not verified market research)
              </span>
            </div>
            <p className="text-[14px] leading-[24px] text-[#454839]">
              {content.feasibility_assessment || '—'}
            </p>
          </Card>

          {/* Key Assumptions & Actionable Recommendations */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <AnalysisListSection
              title="Key Assumptions"
              icon={ListChecks}
              items={content.key_assumptions ?? []}
            />
            <AnalysisListSection
              title="Actionable Recommendations"
              icon={ArrowRight}
              items={content.actionable_recommendations ?? []}
              accent="lime"
            />
          </section>
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate Idea Validation?"
        description="This will run a fresh AI validation on your startup project and save a new validation report. Your previous report remains visible until regeneration completes."
        confirmLabel="Regenerate Validation"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runValidation(true)}
      />
    </div>
  )
}
