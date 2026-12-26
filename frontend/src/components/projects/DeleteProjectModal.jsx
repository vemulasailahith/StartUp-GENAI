import { AlertTriangle, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../ui/Button'

export function DeleteProjectModal({ project, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  if (!project) return null

  async function handleConfirm() {
    if (deleting) return
    setError('')
    setDeleting(true)
    try {
      await onConfirm(project)
    } catch (err) {
      setError(err?.message || 'Unable to delete project.')
      setDeleting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-project-title"
    >
      <div className="w-full max-w-[460px] rounded-2xl border border-[#e5e7df] bg-white p-6 text-[#11120f] animate-fade-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h2 id="delete-project-title" className="text-[18px] font-semibold">
                Delete startup project?
              </h2>
              <p className="text-[13px] text-[#454839]">
                This action cannot be undone.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
            aria-label="Close delete dialog"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-[14px] leading-[22px] text-[#454839]">
          Deleting{' '}
          <span className="font-semibold text-[#11120f]">{project.title}</span>{' '}
          will permanently remove the project along with its associated reports
          and milestones, and unlink any connected AI Mentor conversations.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2.5 text-[14px] font-medium text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
          >
            {deleting ? 'Deleting...' : 'Delete Project'}
          </button>
        </div>
      </div>
    </div>
  )
}
