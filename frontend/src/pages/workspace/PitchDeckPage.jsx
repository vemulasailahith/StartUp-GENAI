import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { pitchDeckApi } from '../../api/pitchDeck'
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

const SLIDE_KEYS = [
  'title_and_overview',
  'problem',
  'solution',
  'product_or_service',
  'target_market_and_opportunity',
  'competitor_analysis',
  'business_model',
  'financial_overview',
  'growth_strategy',
  'investor_summary',
]

function PitchDeckSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 h-96 rounded-xl border border-[#e5e7df] bg-white" />
        <div className="lg:col-span-8 h-96 rounded-xl bg-[#11120f]/15" />
      </div>
    </div>
  )
}

export function PitchDeckPage() {
  const { project } = useOutletContext()
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [state, setState] = useState({
    loadedProjectId: null,
    report: null,
    loadError: '',
  })
  const [reloadTick, setReloadTick] = useState(0)

  const [activeIndex, setActiveIndex] = useState(0)
  const [notesOpen, setNotesOpen] = useState(true)
  const [presentMode, setPresentMode] = useState(false)

  const [generating, setGenerating] = useState(false)
  const [exporting, setExporting] = useState(false)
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

    pitchDeckApi
      .getPitchDeck(projectId)
      .then((data) => {
        if (cancelled) return
        setState({
          loadedProjectId: projectId,
          report: data,
          loadError: '',
        })
        setActiveIndex(0)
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
          loadError: err?.message || 'Unable to load saved pitch deck.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, projectId, reloadTick])

  const deck = report?.deck ?? null
  const slides = deck
    ? SLIDE_KEYS.map((k) => deck[k]).filter(Boolean)
    : []

  useEffect(() => {
    if (!presentMode) return undefined

    function onKeyDown(e) {
      if (e.key === 'Escape') setPresentMode(false)
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1))
      }
      if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => Math.max(0, prev - 1))
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [presentMode, slides.length])

  async function runGeneration(forceRefresh = false) {
    if (generating) return
    setGenerating(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await pitchDeckApi.generatePitchDeck(
        projectId,
        forceRefresh
      )
      setState({
        loadedProjectId: projectId,
        report: result,
        loadError: '',
      })
      setActiveIndex(0)
      setConfirmOpen(false)
      setSuccessMessage(
        forceRefresh
          ? 'Pitch deck regenerated using your latest saved reports.'
          : 'Pitch deck generated and saved.'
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
        `${err?.message || 'Failed to generate pitch deck.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setGenerating(false)
    }
  }

  async function handleExportPptx() {
    if (exporting) return
    setExporting(true)
    setActionError('')
    try {
      await pitchDeckApi.exportPitchDeck(projectId, project.title)
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setActionError(err?.message || 'Unable to export PPTX.')
    } finally {
      setExporting(false)
    }
  }

  if (loading) {
    return <PitchDeckSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Pitch Deck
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

  const currentSlide = slides[activeIndex] ?? null
  const fin = report?.financial_snapshot ?? null
  const sources = report?.research_sources ?? []

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header Bar */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Pitch Deck
              </h2>
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last generated ${formatDateTime(report.updated_at || report.created_at)} · ${slides.length} slides`
                : 'Generate a structured 10-slide investor pitch deck with speaker notes and PPTX export.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {report ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPresentMode(true)}
                >
                  <Maximize2 size={14} />
                  <span>Present</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exporting}
                  onClick={handleExportPptx}
                >
                  <Download size={14} />
                  <span>{exporting ? 'Exporting...' : 'Export PPTX'}</span>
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
                    {generating ? 'Regenerating...' : 'Regenerate Deck'}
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
                  {generating ? 'Generating Deck...' : 'Generate Pitch Deck'}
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
          className="rounded-xl border border-[#20221c] bg-[#11120f] px-5 py-4 text-white flex items-center gap-3"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#c8ff00] animate-pulse shrink-0" />
          <div className="text-[13px]">
            <span className="font-medium">
              Building 10-slide investor deck for {project.title}
            </span>{' '}
            <span className="text-[#e1e4cf]">
              — assembling slide narratives, speaker notes, and saved metrics...
            </span>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#11120f]/20 bg-[#eff1e8] px-4 py-3 text-[13px] font-medium text-[#11120f]"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Empty State */}
      {!deck || slides.length === 0 ? (
        <Card
          surface="white"
          className="p-10 flex flex-col items-center text-center gap-4"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Presentation size={22} />
          </div>
          <div className="max-w-lg">
            <h3 className="text-[18px] font-semibold text-[#11120f]">
              No pitch deck generated yet
            </h3>
            <p className="mt-1.5 text-[14px] leading-[22px] text-[#454839]">
              Generate a 10-slide investor pitch deck for{' '}
              <span className="font-medium text-[#11120f]">{project.title}</span>{' '}
              with slide-by-slide bullet points, speaker notes, and PPTX export.
            </p>
          </div>
          <Button
            size="md"
            disabled={generating}
            onClick={() => runGeneration(false)}
          >
            <Sparkles size={15} />
            <span>
              {generating ? 'Generating Deck...' : 'Generate Pitch Deck'}
            </span>
          </Button>
        </Card>
      ) : (
        <>
          {/* Source Reports Strip */}
          {report.source_reports_used?.length > 0 && (
            <Card surface="light" className="p-4 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold text-[#11120f]">
                Saved reports referenced:
              </span>
              {report.source_reports_used.map((r) => (
                <Badge key={r} variant="lime" className="px-2 py-0.5 text-[11px]">
                  {formatStatusLabel(r)}
                </Badge>
              ))}
            </Card>
          )}

          {/* Slide Navigator + Presentation Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Slide Thumbnails / Navigator */}
            <aside className="lg:col-span-4">
              <Card surface="white" className="p-3 flex flex-col gap-1">
                <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                  Slides ({slides.length})
                </p>
                <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0">
                  {slides.map((slide, idx) => {
                    const isActive = idx === activeIndex
                    return (
                      <button
                        key={`nav-${slide.slide_number}`}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition-colors shrink-0 lg:shrink cursor-pointer ${
                          isActive
                            ? 'bg-[#11120f] text-[#c8ff00]'
                            : 'text-[#454839] hover:bg-[#f7f8f3] hover:text-[#11120f]'
                        }`}
                      >
                        <span className="font-mono text-[11px] font-semibold">
                          {String(slide.slide_number).padStart(2, '0')}
                        </span>
                        <span className="truncate font-medium">
                          {slide.title}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </Card>
            </aside>

            {/* Active Slide Preview + Speaker Notes */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              {currentSlide && (
                <div className="rounded-2xl border border-[#20221c] bg-[#11120f] p-6 sm:p-8 text-white min-h-[340px] flex flex-col justify-between gap-6">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <Badge variant="lime" className="font-mono">
                        Slide {currentSlide.slide_number} of {slides.length}
                      </Badge>
                      <span className="text-[12px] text-[#e1e4cf]">
                        {project.title}
                      </span>
                    </div>

                    <div>
                      <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#d9ff75]">
                        {currentSlide.title}
                      </p>
                      <h3 className="mt-1.5 text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.3px] text-white">
                        {currentSlide.headline}
                      </h3>
                    </div>

                    <ul className="mt-2 flex flex-col gap-2.5">
                      {(currentSlide.bullet_points ?? []).map((pt, bIdx) => (
                        <li
                          key={bIdx}
                          className="flex items-start gap-2.5 text-[14px] leading-[22px] text-[#e1e4cf]"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c8ff00]" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Prev / Next Controls */}
                  <div className="flex items-center justify-between border-t border-[#20221c] pt-4">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={activeIndex === 0}
                      onClick={() =>
                        setActiveIndex((prev) => Math.max(0, prev - 1))
                      }
                    >
                      <ChevronLeft size={15} />
                      <span>Previous</span>
                    </Button>

                    <span className="font-mono text-[12px] text-[#e1e4cf]">
                      {activeIndex + 1} / {slides.length}
                    </span>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={activeIndex >= slides.length - 1}
                      onClick={() =>
                        setActiveIndex((prev) =>
                          Math.min(slides.length - 1, prev + 1)
                        )
                      }
                    >
                      <span>Next</span>
                      <ChevronRight size={15} />
                    </Button>
                  </div>
                </div>
              )}

              {/* Collapsible Speaker Notes */}
              {currentSlide && (
                <Card surface="white" className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setNotesOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#f7f8f3] transition-colors cursor-pointer"
                  >
                    <span className="text-[14px] font-semibold text-[#11120f]">
                      Speaker Notes — Slide {currentSlide.slide_number}
                    </span>
                    {notesOpen ? (
                      <ChevronUp size={16} className="text-[#454839]" />
                    ) : (
                      <ChevronDown size={16} className="text-[#454839]" />
                    )}
                  </button>
                  {notesOpen && (
                    <div className="border-t border-[#e5e7df] px-5 py-4 text-[14px] leading-[22px] text-[#454839]">
                      {currentSlide.speaker_notes}
                    </div>
                  )}
                </Card>
              )}
            </div>
          </div>

          {/* Embedded Financial Snapshot (when present) */}
          {fin && (
            <Card surface="sage" className="p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[#11120f]">
                  Financial Snapshot Referenced by Deck
                </h3>
                <Badge variant="dark-pill" className="font-mono text-[11px]">
                  {fin.currency} · Deterministic
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
                <div className="rounded-lg border border-[#e5e7df] bg-white p-3">
                  <p className="text-[#454839]">Monthly Revenue</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                    {formatCurrency(fin.calculations.monthly_revenue, fin.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#e5e7df] bg-white p-3">
                  <p className="text-[#454839]">Monthly Expenses</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                    {formatCurrency(
                      fin.calculations.monthly_total_expenses,
                      fin.currency
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-[#e5e7df] bg-white p-3">
                  <p className="text-[#454839]">Monthly Profit/Loss</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                    {formatCurrency(
                      fin.calculations.monthly_profit_or_loss,
                      fin.currency
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-[#e5e7df] bg-white p-3">
                  <p className="text-[#454839]">Break-even</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#11120f]">
                    {fin.calculations.break_even_achievable &&
                    fin.calculations.break_even_units !== null
                      ? `${fin.calculations.break_even_units} units`
                      : 'N/A'}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* Research Findings, AI Suggestions & Assumptions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {deck.research_findings?.length > 0 && (
              <AnalysisListSection
                title="Retrieved Research Findings"
                icon={BookOpen}
                items={deck.research_findings}
                accent="lime"
              />
            )}
            <AnalysisListSection
              title="AI Presentation Suggestions"
              icon={Sparkles}
              items={deck.ai_suggestions ?? []}
              accent="lime"
            />
          </div>

          <AnalysisListSection
            title="Assumptions & Limitations"
            icon={ShieldAlert}
            items={deck.assumptions_and_limitations ?? []}
          />

          {sources.length > 0 && <SourceReferencesCard sources={sources} />}

          <p className="text-[12px] leading-[18px] text-[#77796f]">
            {report.disclaimer}
          </p>
        </>
      )}

      {/* Inline Presentation Mode Overlay */}
      {presentMode && currentSlide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Presentation Mode"
          className="fixed inset-0 z-50 bg-[#11120f] text-white flex flex-col justify-between p-6 sm:p-12"
        >
          <div className="flex items-center justify-between gap-4">
            <Badge variant="lime" className="font-mono">
              Slide {currentSlide.slide_number} of {slides.length}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPresentMode(false)}
            >
              <Minimize2 size={15} />
              <span>Exit Presentation</span>
            </Button>
          </div>

          <div className="mx-auto max-w-4xl w-full flex flex-col gap-5">
            <p className="text-[13px] font-medium uppercase tracking-[0.1em] text-[#d9ff75]">
              {currentSlide.title}
            </p>
            <h2 className="text-[30px] sm:text-[42px] font-semibold leading-tight tracking-[-0.6px]">
              {currentSlide.headline}
            </h2>
            <ul className="mt-2 flex flex-col gap-3">
              {(currentSlide.bullet_points ?? []).map((pt, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 text-[16px] sm:text-[18px] leading-[28px] text-[#e1e4cf]"
                >
                  <span className="mt-3 h-2 w-2 shrink-0 rounded-full bg-[#c8ff00]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center justify-between border-t border-[#20221c] pt-4">
            <Button
              variant="secondary"
              size="sm"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </Button>
            <span className="font-mono text-[13px] text-[#e1e4cf]">
              Use Left / Right arrows or Esc
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={activeIndex >= slides.length - 1}
              onClick={() =>
                setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1))
              }
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Regenerate Pitch Deck?"
        description="This will generate a fresh 10-slide investor pitch deck using your latest saved project reports. Your previous deck remains visible until regeneration completes."
        confirmLabel="Regenerate Deck"
        isSubmitting={generating}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => runGeneration(true)}
      />
    </div>
  )
}
