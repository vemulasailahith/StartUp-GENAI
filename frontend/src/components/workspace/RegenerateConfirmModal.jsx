import { RefreshCw, X } from 'lucide-react'
import { Button } from '../ui/Button'

export function RegenerateConfirmModal({
  open,
  title = 'Regenerate Idea Analysis?',
  description = 'This will send your startup details to the AI service and save a new idea analysis report. Your existing report remains visible until generation completes.',
  confirmLabel = 'Regenerate Analysis',
  isSubmitting = false,
  onClose,
  onConfirm,
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="regenerate-modal-title"
    >
      <div className="w-full max-w-[460px] rounded-2xl border border-[#e5e7df] bg-white p-6 text-[#11120f] animate-fade-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#11120f] text-[#c8ff00]">
              <RefreshCw size={18} />
            </div>
            <div>
              <h2 id="regenerate-modal-title" className="text-[18px] font-semibold">
                {title}
              </h2>
              <p className="text-[12px] text-[#454839]">
                Creates a fresh AI-generated report
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
            aria-label="Close confirmation dialog"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-[14px] leading-[22px] text-[#454839]">
          {description}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? 'Regenerating...' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
