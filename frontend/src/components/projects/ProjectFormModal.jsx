import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { PROJECT_STATUSES } from '../../api/projects'
import { formatStatusLabel } from '../../utils/formatters'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP']

function buildInitialValues(project) {
  return {
    title: project?.title ?? '',
    description: project?.description ?? '',
    industry: project?.industry ?? '',
    target_location: project?.target_location ?? '',
    target_customers: project?.target_customers ?? '',
    initial_budget:
      project?.initial_budget !== undefined && project?.initial_budget !== null
        ? String(project.initial_budget)
        : '',
    currency: project?.currency ?? 'INR',
    status: project?.status ?? 'draft',
  }
}

export function ProjectFormModal({
  mode = 'create',
  initialProject = null,
  onClose,
  onSubmit,
}) {
  const isEdit = mode === 'edit'
  const [values, setValues] = useState(() => buildInitialValues(initialProject))
  const [fieldErrors, setFieldErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, submitting])

  function updateField(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }))
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function validate() {
    const errors = {}
    const title = values.title.trim()
    const description = values.description.trim()
    const industry = values.industry.trim()
    const targetLocation = values.target_location.trim()
    const targetCustomers = values.target_customers.trim()
    const budgetNum = Number(values.initial_budget)

    if (title.length < 2 || title.length > 120) {
      errors.title = 'Startup name must be between 2 and 120 characters.'
    }
    if (description.length < 10 || description.length > 5000) {
      errors.description = 'Idea description must be between 10 and 5000 characters.'
    }
    if (industry.length < 2 || industry.length > 80) {
      errors.industry = 'Industry must be between 2 and 80 characters.'
    }
    if (targetLocation.length < 2 || targetLocation.length > 120) {
      errors.target_location = 'Target location must be between 2 and 120 characters.'
    }
    if (targetCustomers.length < 2 || targetCustomers.length > 500) {
      errors.target_customers = 'Target customers must be between 2 and 500 characters.'
    }
    if (
      values.initial_budget === '' ||
      Number.isNaN(budgetNum) ||
      !Number.isFinite(budgetNum) ||
      budgetNum < 0
    ) {
      errors.initial_budget = 'Initial budget must be a number of 0 or more.'
    }

    return errors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    setApiError('')

    const errors = validate()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    const normalized = {
      title: values.title.trim(),
      description: values.description.trim(),
      industry: values.industry.trim(),
      target_location: values.target_location.trim(),
      target_customers: values.target_customers.trim(),
      initial_budget: Number(values.initial_budget),
      currency: values.currency.trim().toUpperCase(),
    }

    let payload = normalized
    if (isEdit && initialProject) {
      payload = {}
      for (const [key, val] of Object.entries(normalized)) {
        if (val !== initialProject[key]) {
          payload[key] = val
        }
      }
      if (values.status !== initialProject.status) {
        payload.status = values.status
      }
      if (Object.keys(payload).length === 0) {
        setApiError('Make at least one change before saving.')
        return
      }
    }

    setSubmitting(true)
    try {
      await onSubmit(payload)
    } catch (err) {
      setApiError(err?.message || 'Unable to save startup project.')
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="flex flex-col w-full max-w-[800px] max-h-[calc(100vh-1.5rem)] sm:max-h-[min(90vh,860px)] rounded-2xl border border-[#e5e7df] bg-white text-[#11120f] shadow-2xl overflow-hidden animate-fade-up">
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-[#e5e7df] bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <p className="text-[12px] font-medium tracking-[0.1px] text-[#454839]">
              {isEdit ? 'Update Venture' : 'New Venture'}
            </p>
            <h2 id="project-modal-title" className="mt-0.5 text-[22px] font-semibold tracking-[-0.3px]">
              {isEdit ? 'Edit Startup Project' : 'Create Startup Project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 min-h-0 flex-col" noValidate>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-7 sm:py-5 flex flex-col gap-4">
          {apiError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
            >
              {apiError}
            </div>
          )}

          <Input
            id="project-title"
            label="Startup name *"
            placeholder="e.g., KisanLink Logistics"
            value={values.title}
            onChange={(e) => updateField('title', e.target.value)}
            error={fieldErrors.title}
            required
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="project-description" className="text-[13px] font-medium text-[#11120f]">
              Startup idea description *
            </label>
            <textarea
              id="project-description"
              rows={4}
              placeholder="Describe the problem, proposed solution, and how your startup delivers value..."
              value={values.description}
              onChange={(e) => updateField('description', e.target.value)}
              className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-[14px] text-[#11120f] placeholder:text-[#77796f] focus:outline-none focus:ring-2 focus:ring-[#11120f]/15 ${
                fieldErrors.description
                  ? 'border-red-600 focus:border-red-600'
                  : 'border-[#e5e7df] focus:border-[#11120f]'
              }`}
              required
            />
            {fieldErrors.description && (
              <p className="text-[12px] text-red-600">{fieldErrors.description}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="project-industry"
              label="Industry / Category *"
              placeholder="e.g., AgriTech, FinTech, SaaS"
              value={values.industry}
              onChange={(e) => updateField('industry', e.target.value)}
              error={fieldErrors.industry}
              required
            />
            <Input
              id="project-location"
              label="Target location *"
              placeholder="e.g., Bengaluru, India"
              value={values.target_location}
              onChange={(e) => updateField('target_location', e.target.value)}
              error={fieldErrors.target_location}
              required
            />
          </div>

          <Input
            id="project-customers"
            label="Target customers *"
            placeholder="e.g., Mid-market logistics operators and FPOs"
            value={values.target_customers}
            onChange={(e) => updateField('target_customers', e.target.value)}
            error={fieldErrors.target_customers}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="project-budget"
              label="Initial budget *"
              type="number"
              min="0"
              step="any"
              placeholder="e.g., 250000"
              value={values.initial_budget}
              onChange={(e) => updateField('initial_budget', e.target.value)}
              error={fieldErrors.initial_budget}
              required
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="project-currency" className="text-[13px] font-medium text-[#11120f]">
                Currency
              </label>
              <select
                id="project-currency"
                value={values.currency}
                onChange={(e) => updateField('currency', e.target.value)}
                className="w-full rounded-lg border border-[#e5e7df] bg-white px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:outline-none focus:ring-2 focus:ring-[#11120f]/15"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isEdit && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="project-status" className="text-[13px] font-medium text-[#11120f]">
                Project status
              </label>
              <select
                id="project-status"
                value={values.status}
                onChange={(e) => updateField('status', e.target.value)}
                className="w-full rounded-lg border border-[#e5e7df] bg-white px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:outline-none focus:ring-2 focus:ring-[#11120f]/15"
              >
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {formatStatusLabel(status)}
                  </option>
                ))}
              </select>
            </div>
          )}

          </div>

          <div className="shrink-0 flex flex-wrap items-center justify-end gap-3 border-t border-[#e5e7df] bg-[#f7f8f3]/80 px-5 py-3.5 sm:px-7 sm:py-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? isEdit
                  ? 'Saving changes...'
                  : 'Creating startup...'
                : isEdit
                ? 'Save Changes'
                : 'Create Startup'}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
