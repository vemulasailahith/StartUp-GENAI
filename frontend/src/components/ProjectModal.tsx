import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import type { ProjectResponse } from '../types/api'
import { Button, ErrorBanner, Field, IconButton, Input, Select, Textarea } from './UiPrimitives'

export function ProjectModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: ProjectResponse | null
  onClose: () => void
  onSaved: (project: ProjectResponse) => void
}) {
  const isEdit = Boolean(initial)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [industry, setIndustry] = useState(initial?.industry ?? '')
  const [targetLocation, setTargetLocation] = useState(initial?.target_location ?? '')
  const [targetCustomers, setTargetCustomers] = useState(initial?.target_customers ?? '')
  const [initialBudget, setInitialBudget] = useState(
    initial?.initial_budget !== undefined ? String(initial.initial_budget) : '500000'
  )
  const [currency, setCurrency] = useState(initial?.currency ?? 'INR')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const budgetNum = Number(initialBudget)
    if (Number.isNaN(budgetNum) || budgetNum < 0) {
      setError('Initial budget must be a non-negative number.')
      return
    }
    if (description.trim().length < 10) {
      setError('Description must be at least 10 characters.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        industry: industry.trim(),
        target_location: targetLocation.trim(),
        target_customers: targetCustomers.trim(),
        initial_budget: budgetNum,
        currency: currency.trim().toUpperCase(),
      }
      const saved =
        isEdit && initial
          ? await api.updateProject(initial.id, payload)
          : await api.createProject(payload)
      onSaved(saved)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to save project.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-xl rounded-3xl bg-surface border border-line shadow-float overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-line">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {isEdit ? 'Edit startup project' : 'Create new startup project'}
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Used across AI validation, research, canvas, finance &amp; business plan.
            </p>
          </div>
          <IconButton variant="ghost" onClick={onClose} aria-label="Close modal">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && <ErrorBanner message={error} />}

          <Field label="Project title">
            <Input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. FinTech SaaS MVP"
            />
          </Field>

          <Field label="Idea description">
            <Textarea
              required
              minLength={10}
              maxLength={5000}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the problem, proposed product, and how it creates value..."
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Industry">
              <Input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="FinTech, EdTech, HealthTech..."
              />
            </Field>
            <Field label="Target location">
              <Input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                placeholder="India, Global, US..."
              />
            </Field>
          </div>

          <Field label="Target customers">
            <Input
              type="text"
              required
              minLength={2}
              maxLength={500}
              value={targetCustomers}
              onChange={(e) => setTargetCustomers(e.target.value)}
              placeholder="e.g. Early-stage SMBs and independent accountants"
            />
          </Field>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <Field label="Initial budget" className="col-span-1 sm:col-span-2">
              <Input
                type="number"
                required
                min={0}
                step="any"
                value={initialBudget}
                onChange={(e) => setInitialBudget(e.target.value)}
              />
            </Field>
            <Field label="Currency">
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </Select>
            </Field>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-line">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {isEdit ? 'Save changes' : 'Create project'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
