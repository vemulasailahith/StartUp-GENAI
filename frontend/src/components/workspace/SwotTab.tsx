import { Layers, RefreshCw } from 'lucide-react'
import { formatDate } from '../../lib/format'
import type { SwotAnalysisResponse } from '../../types/api'
import { Button, EmptyModuleState, ErrorBanner, ReportHero } from '../UiPrimitives'

export function SwotTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: SwotAnalysisResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No SWOT matrix generated yet"
          description="Map strengths, weaknesses, opportunities, and threats into a four-quadrant matrix with strategic recommendations."
          actionLabel="Generate SWOT Analysis"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<Layers className="w-5 h-5" />}
        />
      </div>
    )
  }

  const a = report.analysis

  const quadrants = [
    {
      badge: 'S',
      title: 'Strengths',
      subtitle: 'Internal advantages',
      items: a.strengths,
      bg: 'bg-lime-soft/70',
      badgeBg: 'bg-lime text-ink',
    },
    {
      badge: 'W',
      title: 'Weaknesses',
      subtitle: 'Internal limitations',
      items: a.weaknesses,
      bg: 'bg-rose-soft/70',
      badgeBg: 'bg-rose-deep text-white',
    },
    {
      badge: 'O',
      title: 'Opportunities',
      subtitle: 'External tailwinds',
      items: a.opportunities,
      bg: 'bg-mint/70',
      badgeBg: 'bg-mint-deep text-white',
    },
    {
      badge: 'T',
      title: 'Threats',
      subtitle: 'External pressures',
      items: a.threats,
      bg: 'bg-purple-soft/70',
      badgeBg: 'bg-purple text-white',
    },
  ]

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<Layers className="w-3.5 h-3.5" />}
        eyebrow="SWOT Analysis"
        meta={`${report.model_id} · Updated ${formatDate(report.updated_at ?? report.created_at)}`}
        title="SWOT Strategic Matrix"
        description="Four-quadrant view of internal capabilities and external market forces, with strategic recommendations."
        actions={
          <Button
            variant="accent"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => onGenerate(true)}
          >
            {loading ? 'Refreshing...' : 'Force Refresh'}
          </Button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {quadrants.map((q) => (
          <div
            key={q.title}
            className={`rounded-3xl border border-line p-6 shadow-card ${q.bg}`}
          >
            <div className="flex items-center gap-3 mb-4">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center font-display font-bold text-sm ${q.badgeBg}`}
              >
                {q.badge}
              </div>
              <div>
                <h4 className="text-base font-semibold text-ink">{q.title}</h4>
                <p className="text-[11px] text-ink-soft">{q.subtitle}</p>
              </div>
            </div>
            <ul className="space-y-2.5 text-sm text-ink-2/85 leading-relaxed list-disc pl-5">
              {q.items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="rounded-3xl bg-ink text-white p-6 shadow-card">
        <h4 className="text-base font-semibold text-lime mb-3">Strategic Recommendations</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {a.strategic_recommendations.map((rec, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 text-xs text-white/80 leading-relaxed flex items-start gap-3"
            >
              <span className="w-6 h-6 rounded-full bg-lime text-ink text-[10px] font-bold flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <span>{rec}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
