import { CheckCircle2, RefreshCw, Sparkles, Target, Users } from 'lucide-react'
import { formatDate } from '../../lib/format'
import type { IdeaAnalysisResponse } from '../../types/api'
import {
  Button,
  Card,
  EmptyModuleState,
  ErrorBanner,
  InfoCard,
  ReportHero,
} from '../UiPrimitives'

export function IdeaAnalysisTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: IdeaAnalysisResponse | null
  loading: boolean
  error: string | null
  onGenerate: () => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No idea analysis generated yet"
          description="Generate a structured executive summary, problem/solution framing, target audience, risks, assumptions, and feasibility score."
          actionLabel="Run Idea Analysis"
          loading={loading}
          onAction={onGenerate}
          icon={<Sparkles className="w-5 h-5" />}
        />
      </div>
    )
  }

  const a = report.analysis

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<Sparkles className="w-3.5 h-3.5" />}
        eyebrow="Idea Analysis"
        meta={`${report.model_id} · Updated ${formatDate(report.updated_at ?? report.created_at)}`}
        title="Executive Summary"
        description={a.executive_summary}
        score={{ value: a.feasibility_score, label: 'Feasibility Score' }}
        actions={
          <Button
            variant="accent"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={onGenerate}
          >
            {loading ? 'Analyzing...' : 'Regenerate'}
          </Button>
        }
      />

      {/* Core framing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-deep">
            <Target className="w-4 h-4" /> Problem Statement
          </div>
          <p className="text-sm text-ink-soft leading-relaxed">{a.problem_statement}</p>
        </Card>
        <Card className="p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-mint-deep">
            <CheckCircle2 className="w-4 h-4" /> Proposed Solution
          </div>
          <p className="text-sm text-ink-soft leading-relaxed">{a.proposed_solution}</p>
        </Card>
        <Card className="p-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-purple">
            <Users className="w-4 h-4" /> Target Audience
          </div>
          <p className="text-sm text-ink-soft leading-relaxed">{a.target_audience}</p>
        </Card>
        <div className="rounded-3xl bg-lime-hero p-5 text-ink shadow-card space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider">Value Proposition</h4>
          <p className="text-sm font-medium leading-relaxed">{a.value_proposition}</p>
        </div>
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <InfoCard title="Key Strengths" items={a.strengths} tone="lime" />
        <InfoCard title="Risks & Challenges" items={a.risks_and_challenges} tone="rose" />
        <InfoCard title="Key Assumptions" items={a.key_assumptions} tone="neutral" />
        <InfoCard title="Recommended Next Steps" items={a.recommended_next_steps} tone="purple" />
      </div>
    </div>
  )
}
