import { ExternalLink, RefreshCw, Users } from 'lucide-react'
import { formatDate } from '../../lib/format'
import type { CompetitorAnalysisResponse } from '../../types/api'
import {
  Button,
  Card,
  EmptyModuleState,
  ErrorBanner,
  InfoCard,
  ReportHero,
} from '../UiPrimitives'

export function CompetitorsTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: CompetitorAnalysisResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No competitor analysis generated yet"
          description="Discover and benchmark direct and indirect competitors with grounded web sources, strengths, weaknesses, and differentiation opportunities."
          actionLabel="Analyze Competitors"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<Users className="w-5 h-5" />}
        />
      </div>
    )
  }

  const a = report.analysis

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<Users className="w-3.5 h-3.5" />}
        eyebrow={`${a.competitors.length} Competitors Benchmarked`}
        meta={`${report.search_provider.toUpperCase()} · ${formatDate(report.updated_at ?? report.created_at)}`}
        title="Competitive Comparison"
        description={a.competitive_comparison}
        actions={
          <Button
            variant="accent"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => onGenerate(true)}
          >
            {loading ? 'Refreshing...' : 'Refresh Competitors'}
          </Button>
        }
      />

      {/* Competitor profile cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {a.competitors.map((comp, idx) => (
          <Card key={idx} className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold text-ink">{comp.name}</h4>
                <p className="text-xs text-purple font-medium mt-0.5">
                  {comp.product_or_service}
                </p>
              </div>
              <span className="rounded-full bg-canvas border border-line px-2.5 py-1 text-[10px] font-medium text-ink-soft shrink-0">
                {comp.target_customers}
              </span>
            </div>

            {comp.main_features.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted mb-1.5">
                  Main features
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {comp.main_features.map((feat, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-canvas border border-line px-2.5 py-1 text-[11px] text-ink-soft"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-lime-soft/70 p-3">
                <p className="text-[10px] font-bold uppercase text-lime-deep mb-1">Strengths</p>
                <ul className="space-y-1 text-xs text-ink-soft list-disc pl-4">
                  {comp.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-rose-soft/70 p-3">
                <p className="text-[10px] font-bold uppercase text-rose-deep mb-1">Weaknesses</p>
                <ul className="space-y-1 text-xs text-ink-soft list-disc pl-4">
                  {comp.weaknesses.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>

            {comp.source_urls.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {comp.source_urls.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-purple hover:underline"
                  >
                    Source {i + 1} <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Differentiation & recommendations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-3xl bg-lime-hero p-5 text-ink shadow-card">
          <h4 className="text-sm font-bold mb-3">Differentiation Opportunities</h4>
          <ul className="space-y-2 text-xs font-medium list-disc pl-4">
            {a.differentiation_opportunities.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
        <InfoCard title="Recommendations" items={a.recommendations} tone="purple" />
      </div>

      {/* Grounded sources */}
      {a.sources.length > 0 && (
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-ink">Sources ({a.sources.length})</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {a.sources.map((src, i) => (
              <a
                key={i}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl bg-canvas border border-line p-3 hover:border-ink transition flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink line-clamp-1">{src.title}</p>
                  <p className="text-[10px] text-ink-muted truncate mt-0.5">{src.url}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              </a>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
