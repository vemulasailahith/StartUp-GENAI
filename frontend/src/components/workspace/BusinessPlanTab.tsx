import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Printer,
  RefreshCw,
} from 'lucide-react'
import { formatDate, formatMoney } from '../../lib/format'
import type { BusinessPlanResponse, ProjectResponse } from '../../types/api'
import {
  Button,
  Card,
  EmptyModuleState,
  ErrorBanner,
  InfoCard,
  ReportHero,
} from '../UiPrimitives'

function buildMarkdown(project: ProjectResponse, plan: BusinessPlanResponse): string {
  const s = plan.sections
  const lines: string[] = [
    `# ${project.title} — Business Plan`,
    `Industry: ${project.industry} | Location: ${project.target_location} | Generated: ${formatDate(plan.updated_at ?? plan.created_at)}`,
    '',
    '## 1. Executive Summary',
    s.executive_summary,
    '',
    '## 2. Problem Statement',
    s.problem_statement,
    '',
    '## 3. Proposed Solution',
    s.proposed_solution,
    '',
    '## 4. Product / Service Description',
    s.product_service_description,
    '',
    '## 5. Target Market',
    s.target_market,
    '',
    '## 6. Market & Competitor Analysis',
    s.market_and_competitor_analysis,
    '',
    '## 7. Marketing & Sales Strategy',
    s.marketing_and_sales_strategy,
    '',
    '## 8. Business Model',
    s.business_model,
    '',
    '## 9. Operations Plan',
    s.operations_plan,
    '',
    '## 10. Financial Estimates',
    s.financial_estimates_narrative,
    '',
    '## 11. Risks & Challenges',
    ...s.risks_and_challenges.map((x) => `- ${x}`),
    '',
    '## 12. Future Growth Opportunities',
    ...s.future_growth_opportunities.map((x) => `- ${x}`),
    '',
    '### Research Findings',
    ...s.research_findings.map((x) => `- ${x}`),
    '',
    '### AI Suggestions',
    ...s.ai_suggestions.map((x) => `- ${x}`),
    '',
    '### Assumptions & Limitations',
    ...s.assumptions_and_limitations.map((x) => `- ${x}`),
    '',
  ]
  if (s.cited_source_urls.length > 0) {
    lines.push('### Cited Sources', ...s.cited_source_urls.map((u) => `- ${u}`), '')
  }
  lines.push(`---`, plan.disclaimer)
  return lines.join('\n')
}

export function BusinessPlanTab({
  project,
  report,
  loading,
  error,
  onGenerate,
}: {
  project: ProjectResponse
  report: BusinessPlanResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No business plan generated yet"
          description="Synthesize your saved idea analysis, validation, SWOT, Tavily research, competitors, canvas, and financial snapshot into a 12-section investor-ready plan."
          actionLabel="Generate 12-Section Plan"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<FileText className="w-5 h-5" />}
        />
      </div>
    )
  }

  const s = report.sections
  const narrativeSections = [
    { num: '01', title: 'Executive Summary', body: s.executive_summary },
    { num: '02', title: 'Problem Statement', body: s.problem_statement },
    { num: '03', title: 'Proposed Solution', body: s.proposed_solution },
    { num: '04', title: 'Product & Service Description', body: s.product_service_description },
    { num: '05', title: 'Target Market', body: s.target_market },
    { num: '06', title: 'Market & Competitor Analysis', body: s.market_and_competitor_analysis },
    { num: '07', title: 'Marketing & Sales Strategy', body: s.marketing_and_sales_strategy },
    { num: '08', title: 'Business Model', body: s.business_model },
    { num: '09', title: 'Operations Plan', body: s.operations_plan },
    { num: '10', title: 'Financial Estimates', body: s.financial_estimates_narrative },
  ]

  function handleDownloadMarkdown() {
    const md = buildMarkdown(project, report!)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-business-plan.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <div className="no-print">
        <ReportHero
          icon={<FileText className="w-3.5 h-3.5" />}
          eyebrow="12-Section Business Plan"
          meta={`${report.model_id} · Generated ${formatDate(report.updated_at ?? report.created_at)}`}
          title={project.title}
          description="Investor-ready plan synthesized from your saved upstream reports, deterministic financials, and verified research citations."
          actions={
            <>
              <Button variant="on-dark" size="sm" icon={<Download className="w-3.5 h-3.5" />} onClick={handleDownloadMarkdown}>
                Export .md
              </Button>
              <Button variant="on-dark" size="sm" icon={<Printer className="w-3.5 h-3.5" />} onClick={() => window.print()}>
                Print / PDF
              </Button>
              <Button
                variant="accent"
                size="sm"
                loading={loading}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => onGenerate(true)}
              >
                {loading ? 'Generating...' : 'Regenerate'}
              </Button>
            </>
          }
        />
      </div>

      {/* Source reports */}
      <Card className="p-5 flex flex-wrap gap-6">
        <div className="flex-1 min-w-[200px]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-lime-deep mb-2">
            Upstream Reports Reused ({report.source_reports_used.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {report.source_reports_used.length === 0 ? (
              <span className="text-xs text-ink-muted">
                Generated directly from project details
              </span>
            ) : (
              report.source_reports_used.map((r) => (
                <span
                  key={r}
                  className="inline-flex items-center gap-1 rounded-full bg-lime-soft px-2.5 py-1 text-[11px] font-medium text-lime-deep"
                >
                  <CheckCircle2 className="w-3 h-3" /> {r.replace(/_/g, ' ')}
                </span>
              ))
            )}
          </div>
        </div>
        {report.missing_source_reports.length > 0 && (
          <div className="flex-1 min-w-[200px]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2">
              Not Yet Generated ({report.missing_source_reports.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {report.missing_source_reports.map((r) => (
                <span
                  key={r}
                  className="rounded-full bg-[#eef0f4] px-2.5 py-1 text-[11px] font-medium text-ink-soft"
                >
                  {r.replace(/_/g, ' ')}
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Embedded financial snapshot */}
      {report.financial_snapshot && (
        <div className="rounded-3xl bg-lime-hero p-6 text-ink shadow-card space-y-3">
          <h4 className="text-sm font-bold uppercase tracking-wider">
            Embedded Financial Snapshot ({report.financial_snapshot.currency})
          </h4>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Monthly Revenue',
                value: formatMoney(
                  report.financial_snapshot.calculations.monthly_revenue,
                  report.financial_snapshot.currency
                ),
              },
              {
                label: 'Monthly Profit / Loss',
                value: formatMoney(
                  report.financial_snapshot.calculations.monthly_profit_or_loss,
                  report.financial_snapshot.currency
                ),
              },
              {
                label: 'Break-Even Units',
                value: report.financial_snapshot.calculations.break_even_achievable
                  ? String(report.financial_snapshot.calculations.break_even_units ?? '—')
                  : 'N/A',
              },
              {
                label: 'Total Setup Costs',
                value: formatMoney(
                  report.financial_snapshot.calculations.total_setup_costs,
                  report.financial_snapshot.currency
                ),
              },
            ].map((metric) => (
              <div key={metric.label} className="rounded-2xl bg-surface/85 p-3.5">
                <p className="text-[10px] text-ink-soft">{metric.label}</p>
                <p className="text-lg font-bold text-ink">{metric.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10 narrative sections */}
      <div className="space-y-4">
        {narrativeSections.map((sec) => (
          <Card key={sec.num} className="p-6 space-y-2 break-inside-avoid">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-ink text-lime text-[10px] font-bold px-2.5 py-0.5">
                {sec.num}
              </span>
              <h4 className="text-base font-semibold text-ink">{sec.title}</h4>
            </div>
            <p className="text-sm text-ink-soft leading-relaxed whitespace-pre-line">{sec.body}</p>
          </Card>
        ))}
      </div>

      {/* Sections 11 & 12 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 break-inside-avoid">
        <div className="rounded-2xl bg-rose-soft/70 border border-line p-6 shadow-card">
          <div className="flex items-center gap-2 mb-3">
            <span className="rounded-full bg-rose-deep text-white text-[10px] font-bold px-2.5 py-0.5">
              11
            </span>
            <h4 className="text-base font-semibold text-ink">Risks &amp; Challenges</h4>
          </div>
          <ul className="space-y-2 text-xs text-ink-soft leading-relaxed list-disc pl-4">
            {s.risks_and_challenges.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-lime-soft/70 border border-line p-6 shadow-card">
          <div className="flex items-center gap-2 mb-3">
            <span className="rounded-full bg-ink text-lime text-[10px] font-bold px-2.5 py-0.5">
              12
            </span>
            <h4 className="text-base font-semibold text-ink">Future Growth Opportunities</h4>
          </div>
          <ul className="space-y-2 text-xs text-ink-soft leading-relaxed list-disc pl-4">
            {s.future_growth_opportunities.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Appendix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 break-inside-avoid">
        <InfoCard title="Research Findings" items={s.research_findings} tone="neutral" />
        <InfoCard title="AI Suggestions" items={s.ai_suggestions} tone="purple" />
        <InfoCard
          title="Assumptions & Limitations"
          items={s.assumptions_and_limitations}
          tone="amber"
        />
      </div>

      {/* Research sources */}
      {report.research_sources.length > 0 && (
        <Card className="p-5 space-y-3">
          <h4 className="text-sm font-semibold text-ink">
            Cited Research Sources ({report.research_sources.length})
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {report.research_sources.map((src, i) => (
              <a
                key={i}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl bg-canvas border border-line px-4 py-3 hover:border-ink transition flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink truncate">{src.title}</p>
                  <p className="text-[10px] text-ink-muted truncate">{src.url}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-ink-muted shrink-0" />
              </a>
            ))}
          </div>
        </Card>
      )}

      <p className="text-[11px] text-ink-muted px-1">{report.disclaimer}</p>
    </div>
  )
}
