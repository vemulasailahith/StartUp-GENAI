import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { milestonesApi } from '../../api/milestones'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { useAuth } from '../../context/useAuth'
import { formatDateTime } from '../../utils/formatters'

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'blocked', label: 'Blocked' },
]

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

const SORT_OPTIONS = [
  { value: 'due_asc', label: 'Due Date (Earliest First)' },
  { value: 'due_desc', label: 'Due Date (Latest First)' },
  { value: 'priority_desc', label: 'Priority (High to Low)' },
  { value: 'updated_desc', label: 'Recently Updated' },
]

const STATUS_BADGE = {
  pending: 'neutral',
  in_progress: 'info',
  completed: 'lime',
  blocked: 'danger',
}

const PRIORITY_BADGE = {
  low: 'neutral',
  medium: 'warning',
  high: 'danger',
}

const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1,
}

const EMPTY_PROGRESS = {
  total: 0,
  completed: 0,
  in_progress: 0,
  pending: 0,
  blocked: 0,
  completion_percent: 0,
}

function getStatusLabel(status) {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label || status
}

function getPriorityLabel(priority) {
  return PRIORITY_OPTIONS.find((p) => p.value === priority)?.label || priority
}

function isMilestoneOverdue(milestone) {
  if (!milestone?.due_date || milestone.status === 'completed') return false
  const dueDatePart = String(milestone.due_date).slice(0, 10)
  const now = new Date()
  const todayPart = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  return dueDatePart < todayPart
}

function formatShortDate(isoString) {
  if (!isoString) return 'No due date'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'No due date'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function toDateInputValue(isoString) {
  if (!isoString) return ''
  return String(isoString).slice(0, 10)
}

function toApiDueDate(dateInput) {
  if (!dateInput) return null
  return `${dateInput}T00:00:00Z`
}

function MilestonesSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse">
      <Card surface="white" className="p-6 h-32" />
      <Card surface="white" className="p-6 h-64" />
    </div>
  )
}

export function MilestonesPage() {
  const { project } = useOutletContext()
  const projectId = project.id
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [state, setState] = useState({
    loadedProjectId: null,
    items: [],
    progress: EMPTY_PROGRESS,
    loadError: '',
  })
  const [reloadTick, setReloadTick] = useState(0)
  const [actionError, setActionError] = useState('')

  const [statusFilter, setStatusFilter] = useState('')
  const [sortBy, setSortBy] = useState('due_asc')

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState('pending')
  const [priority, setPriority] = useState('medium')
  const [dueDate, setDueDate] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [updatingId, setUpdatingId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const isCurrentLoaded = state.loadedProjectId === projectId
  const loading = !isCurrentLoaded
  const items = useMemo(
    () => (isCurrentLoaded ? state.items : []),
    [isCurrentLoaded, state.items]
  )
  const progress = isCurrentLoaded ? state.progress : EMPTY_PROGRESS
  const loadError = isCurrentLoaded ? state.loadError : ''

  const triggerReload = useCallback(() => {
    setState((prev) => ({ ...prev, loadedProjectId: null, loadError: '' }))
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    milestonesApi
      .listByProject(projectId, { status: statusFilter })
      .then((data) => {
        if (cancelled) return
        setState({
          loadedProjectId: projectId,
          items: Array.isArray(data?.items) ? data.items : [],
          progress: data?.progress || EMPTY_PROGRESS,
          loadError: '',
        })
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        setState({
          loadedProjectId: projectId,
          items: [],
          progress: EMPTY_PROGRESS,
          loadError: err?.message || 'Unable to load project milestones.',
        })
      })

    return () => {
      cancelled = true
    }
  }, [projectId, statusFilter, reloadTick, logout, navigate])

  const sortedItems = useMemo(() => {
    const copy = [...items]
    copy.sort((a, b) => {
      if (sortBy === 'due_asc' || sortBy === 'due_desc') {
        const aTime = a.due_date ? new Date(a.due_date).getTime() : null
        const bTime = b.due_date ? new Date(b.due_date).getTime() : null
        if (aTime === null && bTime === null) return 0
        if (aTime === null) return 1
        if (bTime === null) return -1
        return sortBy === 'due_asc' ? aTime - bTime : bTime - aTime
      }
      if (sortBy === 'priority_desc') {
        return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0)
      }
      const aUpd = a.updated_at ? new Date(a.updated_at).getTime() : 0
      const bUpd = b.updated_at ? new Date(b.updated_at).getTime() : 0
      return bUpd - aUpd
    })
    return copy
  }, [items, sortBy])

  function openCreateForm() {
    setEditingId(null)
    setTitle('')
    setDescription('')
    setStatus('pending')
    setPriority('medium')
    setDueDate('')
    setFormError('')
    setActionError('')
    setFormOpen(true)
  }

  function openEditForm(milestone) {
    setEditingId(milestone.id)
    setTitle(milestone.title || '')
    setDescription(milestone.description || '')
    setStatus(milestone.status || 'pending')
    setPriority(milestone.priority || 'medium')
    setDueDate(toDateInputValue(milestone.due_date))
    setFormError('')
    setActionError('')
    setFormOpen(true)
  }

  function closeForm() {
    if (submitting) return
    setFormOpen(false)
    setEditingId(null)
    setFormError('')
  }

  function handleFilterChange(nextStatus) {
    setStatusFilter(nextStatus)
    setState((prev) => ({ ...prev, loadedProjectId: null, loadError: '' }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return

    const trimmedTitle = title.trim()
    const trimmedDesc = description.trim()

    if (trimmedTitle.length < 2 || trimmedTitle.length > 120) {
      setFormError('Milestone title must be between 2 and 120 characters.')
      return
    }
    if (trimmedDesc.length > 2000) {
      setFormError('Description cannot exceed 2000 characters.')
      return
    }

    setSubmitting(true)
    setFormError('')
    setActionError('')

    const payload = {
      title: trimmedTitle,
      description: trimmedDesc,
      status,
      priority,
      due_date: toApiDueDate(dueDate),
    }

    try {
      if (editingId) {
        await milestonesApi.update(editingId, payload)
      } else {
        await milestonesApi.create(projectId, payload)
      }
      setFormOpen(false)
      setEditingId(null)
      triggerReload()
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote =
        err?.status === 429 && err?.retryAfter
          ? ` Retry after ${err.retryAfter}s.`
          : ''
      setFormError(`${err?.message || 'Unable to save milestone.'}${retryNote}`)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleStatusChange(milestone, nextStatus) {
    if (updatingId === milestone.id || milestone.status === nextStatus) return
    setUpdatingId(milestone.id)
    setActionError('')
    try {
      await milestonesApi.update(milestone.id, { status: nextStatus })
      triggerReload()
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote =
        err?.status === 429 && err?.retryAfter
          ? ` Retry after ${err.retryAfter}s.`
          : ''
      setActionError(
        `${err?.message || 'Unable to update milestone status.'}${retryNote}`
      )
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setActionError('')
    try {
      await milestonesApi.remove(deleteTarget.id)
      setDeleteTarget(null)
      triggerReload()
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setActionError(err?.message || 'Unable to delete milestone.')
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const overdueCount = useMemo(
    () => items.filter((item) => isMilestoneOverdue(item)).length,
    [items]
  )

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header + Progress Summary */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Milestones & Progress
              </h2>
              <Badge variant="neutral" className="font-mono text-[11px]">
                {progress.completed} / {progress.total} completed
              </Badge>
            </div>
            <p className="text-[13px] text-[#454839]">
              Execution milestones for {project?.title || 'this project'}.
            </p>
          </div>

          <Button size="sm" onClick={openCreateForm} disabled={submitting}>
            <Plus size={15} />
            <span>Add Milestone</span>
          </Button>
        </div>

        {/* Deterministic Progress Bar */}
        <div className="mt-5 rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#11120f]">
              Milestone Completion
            </span>
            <span className="font-mono text-[14px] font-semibold text-[#11120f]">
              {Math.round(progress.completion_percent || 0)}%
            </span>
          </div>

          <div
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#e5e7df]"
            role="progressbar"
            aria-valuenow={Math.round(progress.completion_percent || 0)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Milestone completion percentage"
          >
            <div
              className="h-full rounded-full bg-[#11120f] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progress.completion_percent || 0))}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#454839]">
            <div className="flex flex-wrap items-center gap-3 font-mono">
              <span>Total: {progress.total}</span>
              <span>Completed: {progress.completed}</span>
              <span>In Progress: {progress.in_progress}</span>
              <span>Pending: {progress.pending}</span>
              <span>Blocked: {progress.blocked}</span>
              {overdueCount > 0 && (
                <span className="text-red-700 font-semibold">
                  Overdue (shown): {overdueCount}
                </span>
              )}
            </div>
            <span className="text-[11px] text-[#77796f]">
              Calculated strictly from milestone statuses (completed / total).
            </span>
          </div>
        </div>
      </Card>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Inline Create / Edit Form */}
      {formOpen && (
        <Card surface="white" className="p-5 sm:p-6 border-[#11120f]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h3 className="text-[16px] font-semibold text-[#11120f]">
              {editingId ? 'Edit Milestone' : 'Create Milestone'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              disabled={submitting}
              aria-label="Close milestone form"
              className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-800"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="milestone-title"
                  className="block text-[13px] font-medium text-[#11120f] mb-1.5"
                >
                  Title <span className="text-red-600">*</span>
                </label>
                <input
                  id="milestone-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Complete pilot onboarding with 5 customers"
                  className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="milestone-description"
                  className="block text-[13px] font-medium text-[#11120f] mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="milestone-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  placeholder="Acceptance criteria, deliverables, or dependencies..."
                  className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-status"
                  className="block text-[13px] font-medium text-[#11120f] mb-1.5"
                >
                  Status
                </label>
                <select
                  id="milestone-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="milestone-priority"
                  className="block text-[13px] font-medium text-[#11120f] mb-1.5"
                >
                  Priority
                </label>
                <select
                  id="milestone-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none"
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="milestone-due-date"
                  className="block text-[13px] font-medium text-[#11120f] mb-1.5"
                >
                  Due Date
                </label>
                <input
                  id="milestone-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={closeForm}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : 'Create Milestone'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filter & Sort Controls */}
      <Card surface="white" className="p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleFilterChange('')}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                statusFilter === ''
                  ? 'bg-[#11120f] text-[#c8ff00]'
                  : 'bg-[#f7f8f3] text-[#454839] hover:bg-[#eff1e8]'
              }`}
            >
              All
            </button>
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleFilterChange(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                  statusFilter === opt.value
                    ? 'bg-[#11120f] text-[#c8ff00]'
                    : 'bg-[#f7f8f3] text-[#454839] hover:bg-[#eff1e8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="milestone-sort"
              className="text-[12px] font-medium text-[#454839] shrink-0"
            >
              Sort by
            </label>
            <select
              id="milestone-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-3 py-1.5 text-[12px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Milestone List */}
      {loading ? (
        <MilestonesSkeleton />
      ) : loadError ? (
        <Card surface="white" className="p-6 flex flex-col items-start gap-4">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertCircle size={20} />
            <h3 className="text-[17px] font-semibold">
              Unable to load milestones
            </h3>
          </div>
          <p className="text-[14px] text-[#454839]">{loadError}</p>
          <Button
            variant="dark"
            size="sm"
            onClick={triggerReload}
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </Button>
        </Card>
      ) : sortedItems.length === 0 ? (
        <Card surface="white" className="p-8 sm:p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <CheckCircle2 size={22} />
          </div>
          <h3 className="mt-4 text-[18px] font-semibold text-[#11120f]">
            {statusFilter
              ? `No ${getStatusLabel(statusFilter).toLowerCase()} milestones`
              : 'No milestones yet'}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-[22px] text-[#454839]">
            {statusFilter
              ? 'Try switching the status filter or create a new milestone.'
              : 'Add your first execution milestone to track due dates, priorities, and completion progress.'}
          </p>
          <div className="mt-5 flex justify-center gap-2.5">
            {statusFilter && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleFilterChange('')}
              >
                Show All
              </Button>
            )}
            <Button size="sm" onClick={openCreateForm}>
              <Plus size={15} />
              <span>Add Milestone</span>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {sortedItems.map((milestone) => {
            const overdue = isMilestoneOverdue(milestone)
            const isUpdating = updatingId === milestone.id

            return (
              <Card
                key={milestone.id}
                surface="white"
                className={`p-4 sm:p-5 transition-colors ${
                  overdue ? 'border-red-300' : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex flex-col gap-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[16px] font-semibold text-[#11120f] break-words">
                        {milestone.title}
                      </h3>
                      <Badge variant={STATUS_BADGE[milestone.status] || 'neutral'}>
                        {getStatusLabel(milestone.status)}
                      </Badge>
                      <Badge variant={PRIORITY_BADGE[milestone.priority] || 'neutral'}>
                        {getPriorityLabel(milestone.priority)} Priority
                      </Badge>
                      {overdue && (
                        <Badge variant="danger">
                          <Clock size={11} className="mr-1" />
                          Overdue
                        </Badge>
                      )}
                    </div>

                    {milestone.description && (
                      <p className="text-[14px] leading-[22px] text-[#454839] whitespace-pre-wrap">
                        {milestone.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#77796f]">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Calendar size={13} />
                        {milestone.due_date
                          ? `Due ${formatShortDate(milestone.due_date)}`
                          : 'No due date'}
                      </span>
                      {milestone.updated_at && (
                        <span>Updated {formatDateTime(milestone.updated_at)}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Update status for ${milestone.title}`}
                      value={milestone.status}
                      disabled={isUpdating}
                      onChange={(e) =>
                        handleStatusChange(milestone, e.target.value)
                      }
                      className="rounded-lg border border-[#e5e7df] bg-[#f7f8f3] px-2.5 py-1.5 text-[12px] font-medium text-[#11120f] focus:border-[#11120f] focus:outline-none disabled:opacity-50"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEditForm(milestone)}
                      aria-label={`Edit ${milestone.title}`}
                    >
                      <Pencil size={13} />
                      <span>Edit</span>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteTarget(milestone)}
                      aria-label={`Delete ${milestone.title}`}
                      className="text-red-700 hover:bg-red-50 hover:border-red-200"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-milestone-title"
        >
          <div className="w-full max-w-[440px] rounded-2xl border border-[#e5e7df] bg-white p-6 text-[#11120f] animate-fade-up">
            <div className="flex items-start justify-between gap-3">
              <h3 id="delete-milestone-title" className="text-[18px] font-semibold">
                Delete Milestone?
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                disabled={deleting}
                aria-label="Close delete dialog"
                className="rounded-lg p-1.5 text-[#77796f] hover:bg-[#eff1e8] hover:text-[#11120f] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-3 text-[14px] leading-[22px] text-[#454839]">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-[#11120f]">
                {deleteTarget.title}
              </span>
              ? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="dark"
                size="sm"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="bg-red-700 text-white hover:bg-red-800"
              >
                {deleting ? 'Deleting...' : 'Delete Milestone'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
