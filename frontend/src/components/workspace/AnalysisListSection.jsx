import { Card } from '../ui/Card'

export function AnalysisListSection({
  title,
  icon: Icon,
  items = [],
  accent = 'neutral',
}) {
  const iconWrap =
    accent === 'lime'
      ? 'bg-[#11120f] text-[#c8ff00]'
      : 'bg-[#eff1e8] text-[#454839]'

  return (
    <Card surface="white" className="p-6 flex flex-col gap-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconWrap}`}
        >
          <Icon size={16} />
        </div>
        <h3 className="text-[16px] font-semibold text-[#11120f]">{title}</h3>
      </div>

      {items.length === 0 ? (
        <p className="text-[13px] text-[#77796f]">No items returned.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item, idx) => (
            <li
              key={`${title}-${idx}`}
              className="flex items-start gap-2.5 text-[14px] leading-[22px] text-[#454839]"
            >
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#11120f]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
