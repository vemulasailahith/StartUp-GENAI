import { AlertTriangle, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react'
import { formatDate } from '../../lib/format'
import type { IdeaValidationResponse } from '../../types/api'
import {
  Button,
  Card,
  EmptyModuleState,
  ErrorBanner,
  InfoCard,
  ReportHero,
} from '../UiPrimitives'

export function ValidationTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: IdeaValidationResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No idea validation generated yet"
          description="Stress-test problem-solution fit, strengths, weaknesses, market opportunities, key assumptions, and receive a validation score with caveats."
          actionLabel="Validate Startup Idea"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<ShieldCheck className="w-5 h-5" />}
        />
      </div>
    )
  }

  const a = report.analysis

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<ShieldCheck className="w-3.5 h-3.5" />}
        eyebrow="Idea Validation"
        meta={`${report.model_id} · Updated ${formatDate(report.updated_at ?? report.created_at)}`}
        title="Problem-Solution Fit"
        description={a.problem_solution_fit}
        score={{ value: a.validation_score, label: 'Validation Score' }}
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

      {/* Feasibility & score limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-purple">
            <Sparkles className="w-4 h-4" /> Feasibility Assessment
          </div>
          <p className="text-sm text-ink-soft leading-relaxed">{a.feasibility_assessment}</p>
        </Card>
        <div className="rounded-2xl bg-amber-soft/70 border border-line p-5 shadow-card space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-deep">
            <AlertTriangle className="w-4 h-4" /> Score Limitations
          </div>
          <p className="text-xs text-amber-deep/90 leading-relaxed">{a.score_limitations}</p>
        </div>
      </div>

      {/* Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InfoCard title="Strengths" items={a.strengths} tone="lime" />
        <InfoCard title="Weaknesses" items={a.weaknesses} tone="rose" />
        <InfoCard title="Market Opportunities" items={a.market_opportunities} tone="mint" />
        <InfoCard title="Risks & Challenges" items={a.risks_and_challenges} tone="amber" />
        <InfoCard title="Key Assumptions" items={a.key_assumptions} tone="neutral" />
        <InfoCard
          title="Actionable Recommendations"
          items={a.actionable_recommendations}
          tone="purple"
        />
      </div>
    </div>
  )
}
