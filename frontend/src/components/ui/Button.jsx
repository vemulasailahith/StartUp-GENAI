const VARIANTS = {
  primary:
    'bg-[#c8ff00] text-[#11120f] hover:bg-[#d9ff75] active:bg-[#b8eb00] border border-transparent',
  secondary:
    'bg-[#20221c] text-white hover:bg-[#2a2d25] border border-[#454839]',
  outline:
    'bg-white text-[#11120f] hover:bg-[#f7f8f3] border border-[#e5e7df]',
  dark:
    'bg-[#11120f] text-white hover:bg-[#20221c] border border-[#20221c]',
  ghost:
    'bg-transparent text-[#454839] hover:bg-[#eff1e8] hover:text-[#11120f] border border-transparent',
  'ghost-dark':
    'bg-transparent text-[#e1e4cf] hover:bg-[#20221c] hover:text-white border border-transparent',
}

const SIZES = {
  sm: 'px-3.5 py-2 text-[13px] leading-5 rounded-lg',
  md: 'px-5 py-2.5 text-[14px] leading-5 rounded-lg',
  lg: 'px-7 py-3.5 text-[14px] leading-5 rounded-lg',
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  type = 'button',
  ...props
}) {
  const variantClass = VARIANTS[variant] || VARIANTS.primary
  const sizeClass = SIZES[size] || SIZES.md

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c8ff00] focus-visible:ring-offset-2 focus-visible:ring-offset-[#11120f] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
