const CARD_SURFACES = {
  white: 'bg-white border border-[#e5e7df] text-[#11120f]',
  light: 'bg-[#f7f8f3] border border-[#e5e7df] text-[#11120f]',
  sage: 'bg-[#eff1e8] border border-[#e5e7df] text-[#11120f]',
  dark: 'bg-[#11120f] border border-[#20221c] text-white',
  'dark-elevated': 'bg-[#20221c] border border-[#454839] text-white',
}

export function Card({ children, surface = 'white', className = '', ...props }) {
  const surfaceClass = CARD_SURFACES[surface] || CARD_SURFACES.white

  return (
    <div className={`rounded-xl ${surfaceClass} ${className}`} {...props}>
      {children}
    </div>
  )
}
