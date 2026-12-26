import {
  Activity,
  AlertCircle,
  Boxes,
  CheckCircle2,
  Coins,
  Columns3,
  Gem,
  Handshake,
  HeartHandshake,
  Info,
  Receipt,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { canvasApi } from '../../api/canvas'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { useAuth } from '../../context/useAuth'
import { formatDateTime } from '../../utils/formatters'

function CanvasSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white p-6" />
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-72 rounded-xl border border-[#e5e7df] bg-white"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="h-36 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="h-36 rounded-xl border border-[#e5e7df] bg-white" />
      </div>
    </div>
  )
}

function CanvasBlock({
  title,
  icon: Icon,
  items = [],
  highlight = false,
  className = '',
}) {
  return (
    <div
      className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-3 ${
        highlight
          ? 'border-[#20221c] bg-[#11120f] text-white'
          : 'border-[#e5e7df] bg-white text-[#11120f]'
      } ${className}`}
    >
      <div
        className={`flex items-center gap-2 border-b pb-2.5 ${
          highlight ? 'border-[#20221c]' : 'border-[#e5e7df]'
        }`}
      >
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
            highlight
              ? 'bg-[#c8ff00] text-[#11120f]'
              : 'bg-[#eff1e8] text-[#11120f]'
          }`}
        >
          <Icon size={15} />
        </span>
        <h3 className="text-[14px] font-semibold tracking-[-0.1px]">
          {title}
        </h3>
      </div>

      {items.length === 0 ? (
        <p className={`text-[12px] ${highlight ? 'text-[#e1e4cf]' : 'text-[#77796f]'}`}>
          No items returned.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item, idx) => (
            <li
              key={`${title}-${idx}`}
              className={`flex items-start gap-2 text-[13px] leading-[20px] ${
                highlight ? 'text-[#e1e4cf]' : 'text-[#454839]'
              }`}
            >
              <span
                className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                  highlight ? 'bg-[#c8ff00]' : 'bg-[#11120f]'
                }`}
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function BusinessModelCanvasPage() {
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

    canvasApi
      .getCanvas(projectId)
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
          loadError:
            err?.message || 'Unable to load saved Business Model Canvas.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  async function runCanvas(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await canvasApi.generateCanvas(projectId, forceRefresh)
      setState({
        loadedProjectId: projectId,
        report: result,
        loadError: '',
      })
      setConfirmOpen(false)
      setSuccessMessage(
        forceRefresh
          ? 'Business Model Canvas regenerated and saved.'
          : 'Business Model Canvas generated and saved.'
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
        `${err?.message || 'Failed to generate Business Model Canvas.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <CanvasSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Business Model Canvas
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

  const canvas = report?.canvas ?? null
  const notes = canvas?.assumptions_and_notes ?? []

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Business Model Canvas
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
                : 'Map all nine strategic building blocks for your startup business model.'}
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
                  {generating ? 'Regenerating...' : 'Regenerate Canvas'}
                </span>
              </Button>
            ) : (
              <Button
                size="md"
                disabled={generating}
                onClick={() => runCanvas(false)}
              >
                <Sparkles size={15} />
                <span>
                  {generating
                    ? 'Generating Canvas...'
                    : 'Generate Business Model Canvas'}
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
              Building 9-block canvas for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — structuring partners, activities, value propositions, channels,
              segments, costs, and revenue streams...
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
      {!canvas ? (
        <Card
          surface="white"
          className="p-10 flex flex-col items-center text-center gap-4"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Columns3 size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No Business Model Canvas generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Generate a structured 9-block Business Model Canvas for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              mapping your value propositions, customer segments, channels,
              activities, partners, cost structure, and revenue streams.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runCanvas(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating
                ? 'Generating Canvas...'
                : 'Generate Business Model Canvas'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Standard 9-Block BMC Layout */}
          <section
            aria-label="Nine-block Business Model Canvas"
            className="flex flex-col gap-3"
          >
            {/* Upper 5-Column Strategy Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
              <CanvasBlock
                title="Key Partnerships"
                icon={Handshake}
                items={canvas.key_partners ?? []}
                className="lg:row-span-2"
              />

              <CanvasBlock
                title="Key Activities"
                icon={Activity}
                items={canvas.key_activities ?? []}
              />

              <CanvasBlock
                title="Value Propositions"
                icon={Gem}
                items={canvas.value_propositions ?? []}
                highlight
                className="lg:row-span-2 md:col-span-2 lg:col-span-1"
              />

              <CanvasBlock
                title="Customer Relationships"
                icon={HeartHandshake}
                items={canvas.customer_relationships ?? []}
              />

              <CanvasBlock
                title="Customer Segments"
                icon={Users}
                items={canvas.customer_segments ?? []}
                className="lg:row-span-2"
              />

              <CanvasBlock
                title="Key Resources"
                icon={Boxes}
                items={canvas.key_resources ?? []}
              />

              <CanvasBlock
                title="Channels"
                icon={Share2}
                items={canvas.channels ?? []}
              />
            </div>

            {/* Bottom Financial Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <CanvasBlock
                title="Cost Structure"
                icon={Receipt}
                items={canvas.cost_structure ?? []}
              />
              <CanvasBlock
                title="Revenue Streams"
                icon={Coins}
                items={canvas.revenue_streams ?? []}
              />
            </div>
          </section>

          {notes.length > 0 && (
            <AnalysisListSection
              title="Assumptions & Notes"
              icon={Info}
              items={notes}
            />
          )}
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate Business Model Canvas?"
        description="This will run a fresh AI Business Model Canvas generation for your startup project and save a new report. Your previous canvas remains visible until regeneration completes."
        confirmLabel="Regenerate Canvas"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runCanvas(true)}
      />
    </div>
  )
}
