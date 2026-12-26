import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'

export function Input({
  id,
  label,
  type = 'text',
  error = '',
  hint = '',
  className = '',
  ...props
}) {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === 'password'
  const inputType = isPassword && showPassword ? 'text' : type

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={id} className="text-[13px] font-medium text-[#11120f]">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type={inputType}
          className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-[14px] text-[#11120f] placeholder:text-[#77796f] transition-colors focus:outline-none focus:ring-2 focus:ring-[#11120f]/15 ${
            error
              ? 'border-red-600 focus:border-red-600'
              : 'border-[#e5e7df] focus:border-[#11120f]'
          } ${isPassword ? 'pr-10' : ''} ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-[#77796f] hover:text-[#11120f] cursor-pointer"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
      {error && <p className="text-[12px] text-red-600">{error}</p>}
      {!error && hint && <p className="text-[12px] text-[#77796f]">{hint}</p>}
    </div>
  )
}
