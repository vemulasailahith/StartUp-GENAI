const BADGE_VARIANTS = {
  lime: 'bg-[#c8ff00] text-[#11120f]',
  'dark-pill': 'bg-[#20221c] text-[#d9ff75] border border-[#454839]',
  'dark-lime': 'bg-[#11120f] text-[#c8ff00]',
  neutral: 'bg-[#eff1e8] text-[#454839] border border-[#e5e7df]',
}

export function Badge({ children, variant = 'lime', className = '' }) {
  const variantClass = BADGE_VARIANTS[variant] || BADGE_VARIANTS.lime

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium leading-4 tracking-[0.1px] ${variantClass} ${className}`}
    >
      {children}
    </span>
  )
}
