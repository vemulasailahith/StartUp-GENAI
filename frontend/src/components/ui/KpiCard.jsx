export function KpiCard({ value, label, sublabel = '', dark = false, className = '' }) {
  return (
    <div
      className={`rounded-xl border p-5 ${
        dark
          ? 'bg-[#20221c] border-[#454839] text-white'
          : 'bg-white border-[#e5e7df] text-[#11120f]'
      } ${className}`}
    >
      <div className="font-mono text-[26px] font-semibold leading-8 tracking-[-0.4px]">
        {value}
      </div>
      <div
        className={`mt-1 text-[13px] font-medium ${
          dark ? 'text-[#e1e4cf]' : 'text-[#454839]'
        }`}
      >
        {label}
      </div>
      {sublabel && (
        <div className="mt-1 text-[12px] text-[#77796f]">{sublabel}</div>
      )}
    </div>
  )
}
