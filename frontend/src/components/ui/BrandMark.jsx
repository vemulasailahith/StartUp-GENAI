import { Rocket } from 'lucide-react'

export function BrandMark({ lightText = true, size = 'md' }) {
  const iconBoxSize = size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-7 w-7 rounded-lg'
  const iconSize = size === 'sm' ? 14 : 16
  const textClass = lightText ? 'text-white' : 'text-[#11120f]'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex items-center justify-center bg-[#c8ff00] text-[#11120f] ${iconBoxSize}`}
        aria-hidden="true"
      >
        <Rocket size={iconSize} strokeWidth={2.2} />
      </span>
      <span className={`font-semibold tracking-tight text-[16px] leading-6 ${textClass}`}>
        StartupGen AI
      </span>
    </span>
  )
}
