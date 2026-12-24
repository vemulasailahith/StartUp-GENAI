import { ExternalLink, Globe, RefreshCw, Users } from 'lucide-react'
import { formatDate } from '../../lib/format'
import type { MarketResearchResponse } from '../../types/api'
import {
  Button,
  Card,
  EmptyModuleState,
  ErrorBanner,
  InfoCard,
  ReportHero,
} from '../UiPrimitives'

export function ResearchTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: MarketResearchResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No market research generated yet"
          description="Run live Tavily-grounded web research to gather industry overview, customer personas, trends, verified facts, and cited sources."
          actionLabel="Run Market Research"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<Globe className="w-5 h-5" />}
        />
      </div>
    )
  }

  const a = report.analysis

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<Globe className="w-3.5 h-3.5" />}
        eyebrow={`${report.search_provider.toUpperCase()} Grounded`}
        meta={`${report.model_id} · ${formatDate(report.updated_at ?? report.created_at)}`}
        title="Industry Overview"
        description={a.industry_overview}
        footer={
          <p className="text-[11px] text-white/45">
            Query: <span className="text-white/70">{report.search_query}</span>
          </p>
        }
        actions={
          <Button
            variant="accent"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => onGenerate(true)}
          >
            {loading ? 'Searching...' : 'Refresh Research'}
          </Button>
        }
      />

      {/* Preliminary demand */}
      <div className="rounded-3xl bg-lime-hero p-5 text-ink shadow-card">
        <h4 className="text-xs font-bold uppercase tracking-wider mb-1.5">
          Preliminary Demand Assessment
        </h4>
        <p className="text-sm font-medium leading-relaxed">{a.preliminary_demand_assessment}</p>
      </div>

      {/* Customer personas */}
      {a.customer_personas.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-ink inline-flex items-center gap-2">
            <Users className="w-4 h-4 text-purple" /> Customer Personas
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {a.customer_personas.map((persona, idx) => (
              <Card key={idx} className="p-5 space-y-3">
                <div>
                  <h5 className="text-sm font-semibold text-ink">{persona.name}</h5>
                  <p className="text-xs text-ink-soft mt-1 leading-relaxed">
                    {persona.description}
                  </p>
                </div>
                <div className="rounded-2xl bg-rose-soft/70 p-3">
                  <p className="text-[10px] font-bold uppercase text-rose-deep mb-1">Pain points</p>
                  <ul className="space-y-1 text-xs text-ink-soft list-disc pl-4">
                    {persona.pain_points.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-lime-soft/70 p-3">
                  <p className="text-[10px] font-bold uppercase text-lime-deep mb-1">Goals</p>
                  <ul className="space-y-1 text-xs text-ink-soft list-disc pl-4">
                    {persona.goals.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Segments / trends / needs / opportunities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InfoCard title="Target Market & Segments" items={a.target_market_and_segments} tone="neutral" />
        <InfoCard title="Market Trends" items={a.market_trends} tone="purple" />
        <InfoCard title="Customer Needs" items={a.customer_needs} tone="lime" />
        <InfoCard title="Market Opportunities" items={a.market_opportunities} tone="mint" />
        <InfoCard
          title="Market Entry Recommendations"
          items={a.market_entry_recommendations}
          tone="neutral"
        />
        <InfoCard
          title="Assumptions & Limitations"
          items={a.assumptions_and_limitations}
          tone="amber"
        />
      </div>

      {/* Facts vs interpretations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 border-mint-deep/25">
          <h4 className="text-sm font-semibold text-mint-deep mb-3">
            Retrieved Facts (Grounded)
          </h4>
          <ul className="space-y-2 text-xs text-ink-soft list-disc pl-4">
            {a.retrieved_facts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </Card>
        <Card className="p-5 border-purple/20">
          <h4 className="text-sm font-semibold text-purple mb-3">AI Interpretations</h4>
          <ul className="space-y-2 text-xs text-ink-soft list-disc pl-4">
            {a.ai_interpretations.map((interp, i) => (
              <li key={i}>{interp}</li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Sources */}
      {a.sources.length > 0 && (
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-ink">
            Verified Sources ({a.sources.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {a.sources.map((src, i) => (
              <a
                key={i}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl bg-canvas border border-line p-3.5 hover:border-ink transition flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink line-clamp-1">{src.title}</p>
                  <p className="text-[11px] text-ink-soft mt-1 line-clamp-2">{src.snippet}</p>
                  <p className="text-[10px] text-ink-muted mt-1.5 truncate">{src.url}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
