import { LayoutGrid, RefreshCw } from 'lucide-react'
import { cn } from '../../lib/cn'
import { formatDate } from '../../lib/format'
import type { BusinessModelCanvasResponse } from '../../types/api'
import { Button, EmptyModuleState, ErrorBanner, ReportHero } from '../UiPrimitives'

function CanvasBlock({
  title,
  items,
  tone = 'neutral',
  className = '',
}: {
  title: string
  items: string[]
  tone?: 'neutral' | 'muted' | 'lime' | 'purple' | 'rose' | 'mint'
  className?: string
}) {
  const tones = {
    neutral: 'bg-surface',
    muted: 'bg-canvas',
    lime: 'bg-lime-soft/70',
    purple: 'bg-purple-soft/60',
    rose: 'bg-rose-soft/60',
    mint: 'bg-mint/70',
  }
  return (
    <div
      className={cn(
        'rounded-2xl border border-line p-4 flex flex-col gap-2 shadow-card',
        tones[tone],
        className
      )}
    >
      <h4 className="text-xs font-bold uppercase tracking-wider text-ink">{title}</h4>
      <ul className="space-y-1.5 text-xs text-ink-soft leading-relaxed list-disc pl-4">
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

export function CanvasTab({
  report,
  loading,
  error,
  onGenerate,
}: {
  report: BusinessModelCanvasResponse | null
  loading: boolean
  error: string | null
  onGenerate: (forceRefresh?: boolean) => void
}) {
  if (!report) {
    return (
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <EmptyModuleState
          title="No Business Model Canvas generated yet"
          description="Generate a classic 9-block visual canvas covering partners, activities, value propositions, customer segments, costs, and revenue streams."
          actionLabel="Generate Canvas"
          loading={loading}
          onAction={() => onGenerate(false)}
          icon={<LayoutGrid className="w-5 h-5" />}
        />
      </div>
    )
  }

  const c = report.canvas

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      <ReportHero
        icon={<LayoutGrid className="w-3.5 h-3.5" />}
        eyebrow="Business Model Canvas"
        meta={`${report.model_id} · Updated ${formatDate(report.updated_at ?? report.created_at)}`}
        title="9-Block Business Model Canvas"
        description="Classic strategy canvas across partners, activities, resources, value propositions, relationships, channels, segments, costs, and revenue."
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        <CanvasBlock title="Key Partners" items={c.key_partners} className="lg:row-span-2" />
        <CanvasBlock title="Key Activities" items={c.key_activities} tone="muted" />
        <CanvasBlock
          title="Value Propositions"
          items={c.value_propositions}
          tone="lime"
          className="lg:row-span-2"
        />
        <CanvasBlock
          title="Customer Relationships"
          items={c.customer_relationships}
          tone="muted"
        />
        <CanvasBlock
          title="Customer Segments"
          items={c.customer_segments}
          tone="purple"
          className="lg:row-span-2"
        />
        <CanvasBlock title="Key Resources" items={c.key_resources} tone="muted" />
        <CanvasBlock title="Channels" items={c.channels} tone="muted" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <CanvasBlock title="Cost Structure" items={c.cost_structure} tone="rose" />
        <CanvasBlock title="Revenue Streams" items={c.revenue_streams} tone="mint" />
      </div>

      {c.assumptions_and_notes.length > 0 && (
        <div className="rounded-2xl bg-amber-soft/70 border border-line p-5 shadow-card">
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-deep mb-2">
            Assumptions &amp; Notes
          </h4>
          <ul className="space-y-1.5 text-xs text-amber-deep/90 list-disc pl-4">
            {c.assumptions_and_notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
