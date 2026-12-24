import { useState } from 'react'

export const CHART_COLORS = {
  ink: '#0e0f12',
  lime: '#c8f928',
  purple: '#6f2cf4',
  purpleSoft: '#b596f8',
  mint: '#0e7a45',
  line: '#e6e8ee',
  muted: '#8b91a2',
}

export function ProgressRing({
  percent,
  size = 36,
  strokeWidth = 4,
  color = CHART_COLORS.purple,
  track = CHART_COLORS.line,
  label,
  labelClassName,
}: {
  percent: number
  size?: number
  strokeWidth?: number
  color?: string
  track?: string
  label?: string
  labelClassName?: string
}) {
  const clamped = Math.max(0, Math.min(100, percent))
  const r = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * r
  const offset = circumference * (1 - clamped / 100)

  return (
    <div className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      {label !== undefined && (
        <span className={labelClassName ?? 'text-xs font-semibold text-ink'}>{label}</span>
      )}
    </div>
  )
}

export function Sparkline({
  points,
  color = CHART_COLORS.purple,
  width = 140,
  height = 30,
}: {
  points: number[]
  color?: string
  width?: number
  height?: number
}) {
  const max = Math.max(...points, 1)
  const min = Math.min(...points, 0)
  const span = Math.max(max - min, 1)
  const coords = points.map((v, i) => {
    const x = (i / Math.max(points.length - 1, 1)) * (width - 4) + 2
    const y = height - 4 - ((v - min) / span) * (height - 8)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const d = `M${coords.join(' L')}`
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} fill="none" preserveAspectRatio="none">
      <path d={d} stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export interface SlimBarDatum {
  label: string
  value: number
  hint?: string
  highlight?: boolean
}

export function SlimBarChart({
  data,
  height = 190,
  barWidth = 10,
  valueFormatter = (v) => String(v),
}: {
  data: SlimBarDatum[]
  height?: number
  barWidth?: number
  valueFormatter?: (value: number) => string
}) {
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1)
  const defaultActive = Math.max(
    0,
    data.findIndex((d) => d.highlight)
  )
  const [hovered, setHovered] = useState<number | null>(null)
  const activeIdx = hovered ?? defaultActive

  return (
    <div className="relative pt-12 pb-1">
      <div
        className="flex items-end justify-between gap-2 px-2 border-b border-dashed border-line"
        style={{ height }}
      >
        {data.map((item, idx) => {
          const isActive = idx === activeIdx
          const ratio = Math.max(item.value > 0 ? 0.08 : 0.03, Math.abs(item.value) / max)
          const px = Math.round(ratio * (height - 16))
          return (
            <div
              key={`${item.label}-${idx}`}
              className="relative flex flex-col items-center justify-end flex-1 h-full group cursor-pointer"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
            >
              {isActive && (
                <div className="absolute -top-12 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-xl bg-ink px-3 py-1.5 text-left shadow-float">
                  <div className="text-[11px] font-bold text-lime leading-tight">
                    {valueFormatter(item.value)}
                  </div>
                  {item.hint && (
                    <div className="text-[9px] text-white/60 leading-tight">{item.hint}</div>
                  )}
                </div>
              )}
              <div
                className="rounded-full transition-all duration-300"
                style={{
                  width: barWidth,
                  height: px,
                  backgroundColor: isActive ? CHART_COLORS.lime : CHART_COLORS.ink,
                  boxShadow: isActive ? '0 0 0 4px rgba(200, 249, 40, 0.28)' : undefined,
                }}
              />
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-2 px-2 pt-2.5">
        {data.map((item, idx) => (
          <span
            key={`lbl-${item.label}-${idx}`}
            className={`flex-1 text-center text-[10px] truncate ${
              idx === activeIdx ? 'font-semibold text-ink' : 'font-medium text-ink-muted'
            }`}
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function MiniPurpleChart({
  title,
  values,
  labels,
}: {
  title: string
  values: number[]
  labels: string[]
}) {
  const max = Math.max(...values, 1)
  return (
    <div className="rounded-2xl bg-surface border border-line p-4 shadow-float">
      <p className="text-[10px] font-medium text-ink-soft mb-3">{title}</p>
      <div className="flex items-end justify-between gap-2 h-20">
        {values.map((v, i) => {
          const pct = Math.max(18, Math.round((v / max) * 100))
          const strong = i === 1 || i === 3
          return (
            <div key={labels[i] ?? i} className="flex flex-col items-center gap-1.5 flex-1 h-full justify-end">
              <div
                className="w-3.5 rounded-full transition-all"
                style={{
                  height: `${pct}%`,
                  backgroundColor: strong ? CHART_COLORS.purple : CHART_COLORS.purpleSoft,
                }}
              />
              <span className="text-[9px] text-ink-muted font-medium">{labels[i]}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
