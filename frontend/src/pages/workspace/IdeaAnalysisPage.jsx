import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Lightbulb,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { analysisApi } from '../../api/analysis'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { useAuth } from '../../context/useAuth'
import { formatDateTime } from '../../utils/formatters'

function AnalysisSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 h-40 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="lg:col-span-4 h-40 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-44 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

function ListSection({ title, icon: Icon, items = [], accent = 'neutral' }) {
  const iconWrap =
    accent === 'lime'
      ? 'bg-[#11120f] text-[#c8ff00]'
      : accent === 'warn'
      ? 'bg-[#eff1e8] text-[#11120f]'
      : 'bg-[#eff1e8] text-[#454839]'

  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div className="flex items-center gap-2.5">
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconWrap}`}>
          <Icon size={16} />
        </div>
        <h3 className="text-[16px] font-semibold text-[#11120f]">{title}</h3>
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

export function IdeaAnalysisPage() {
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
      .getIdeaAnalysis(projectId)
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
          loadError: err?.message || 'Unable to load saved idea analysis.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runGeneration() {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const created = await analysisApi.generateIdeaAnalysis(projectId)
      setState({
        loadedProjectId: projectId,
        report: created,
        loadError: '',
      })
      setConfirmOpen(false)
      setSuccessMessage('AI idea analysis generated and saved to your project.')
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
        `${err?.message || 'Failed to generate idea analysis.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <AnalysisSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Idea Analysis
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
    typeof content?.feasibility_score === 'number'
      ? Math.max(0, Math.min(100, content.feasibility_score))
      : null

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                AI Startup Idea Analysis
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
                : 'Generate a structured AI breakdown of your startup problem, solution, USPs, risks, and next steps.'}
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
                  {generating ? 'Regenerating...' : 'Regenerate Analysis'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={runGeneration}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Generating Analysis...'
                    : 'Generate Idea Analysis'}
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
            <span className="font-medium">Analyzing {project.title}</span>{' '}
            <span className="text-[#e1e4cf]">
              — generating structured executive summary, strengths, risks, and
              recommendations...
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
            <Lightbulb size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No idea analysis generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Run an AI idea analysis on{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              to evaluate its problem statement, proposed solution, value
              proposition, strengths, risks, and recommended next steps.
            </p>
          </div>
          <Button size="md" disabled={generating} onClick={runGeneration}>
            <Sparkles size={15} />
            <span>
              {generating ? 'Generating Analysis...' : 'Generate Idea Analysis'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Executive Summary + Feasibility Score */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <Card surface="white" className="lg:col-span-8 p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-[#11120f]">
                <Compass size={17} />
                <h3 className="text-[16px] font-semibold">
                  Startup Idea Overview
                </h3>
              </div>
              <p className="text-[14px] leading-[24px] text-[#454839]">
                {content.executive_summary || '—'}
              </p>
            </Card>

            <Card
              surface="dark"
              className="lg:col-span-4 p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <p className="text-[12px] font-medium tracking-[0.1px] text-[#e1e4cf]">
                  Preliminary Feasibility Score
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
                  <p className="text-[12px] text-[#e1e4cf]">
                    AI-estimated score from your project description.
                  </p>
                </div>
              )}
            </Card>
          </section>

          {/* Problem & Solution */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card surface="white" className="p-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[#11120f]">
                <AlertTriangle size={16} />
                <h3 className="text-[16px] font-semibold">Problem Statement</h3>
              </div>
              <p className="text-[14px] leading-[23px] text-[#454839]">
                {content.problem_statement || '—'}
              </p>
            </Card>

            <Card surface="white" className="p-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[#11120f]">
                <Lightbulb size={16} />
                <h3 className="text-[16px] font-semibold">Proposed Solution</h3>
              </div>
              <p className="text-[14px] leading-[23px] text-[#454839]">
                {content.proposed_solution || '—'}
              </p>
            </Card>
          </section>

          {/* Target Customers & Value Proposition / USPs */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card surface="white" className="p-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[#11120f]">
                <Users size={16} />
                <h3 className="text-[16px] font-semibold">Target Customers</h3>
              </div>
              <p className="text-[14px] leading-[23px] text-[#454839]">
                {content.target_audience || '—'}
              </p>
            </Card>

            <Card surface="sage" className="p-6 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[#11120f]">
                <Target size={16} />
                <h3 className="text-[16px] font-semibold">
                  Value Proposition &amp; USP
                </h3>
              </div>
              <p className="text-[14px] leading-[23px] text-[#454839]">
                {content.value_proposition || '—'}
              </p>
            </Card>
          </section>

          {/* Strengths & Risks */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <ListSection
              title="Strengths"
              icon={CheckCircle2}
              items={content.strengths ?? []}
              accent="lime"
            />
            <ListSection
              title="Risks & Challenges"
              icon={ShieldAlert}
              items={content.risks_and_challenges ?? []}
              accent="warn"
            />
          </section>

          {/* Key Assumptions & Recommended Next Steps */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <ListSection
              title="Key Assumptions"
              icon={ListChecks}
              items={content.key_assumptions ?? []}
            />
            <ListSection
              title="Recommended Next Steps"
              icon={ArrowRight}
              items={content.recommended_next_steps ?? []}
              accent="lime"
            />
          </section>
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={runGeneration}
      />
    </div>
  )
}
