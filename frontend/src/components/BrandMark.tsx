export function BrandMark({
  size = 34,
  inverted = false,
}: {
  size?: number
  inverted?: boolean
}) {
  const bg = inverted ? '#C8F928' : '#151621'
  const stroke = inverted ? '#151621' : '#C8F928'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="18" cy="18" r="17" fill={bg} />
      <path d="M7 13.5C12.5 9.8 23.5 9.8 29 13.5" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6 18.2C12.2 14.5 23.8 14.5 30 18.2" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M8 23C13.2 19.8 22.8 19.8 28 23" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}
