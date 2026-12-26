import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  IndianRupee,
  Info,
  RefreshCw,
  Scale,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { financeApi } from '../../api/finance'
import { CostItemsEditor } from '../../components/finance/CostItemsEditor'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { KpiCard } from '../../components/ui/KpiCard'
import { AnalysisListSection } from '../../components/workspace/AnalysisListSection'
import { RegenerateConfirmModal } from '../../components/workspace/RegenerateConfirmModal'
import { useAuth } from '../../context/useAuth'
import { formatCurrency, formatDateTime } from '../../utils/formatters'

const SETUP_CATEGORIES = [
  'Equipment',
  'Software & Tech',
  'Legal & Registration',
  'Initial Inventory',
  'Marketing & Branding',
  'Office Setup',
  'Other',
]

const MONTHLY_CATEGORIES = [
  'Salaries',
  'Rent',
  'Software Subscriptions',
  'Marketing',
  'Utilities',
  'Maintenance',
  'Other',
]

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP']

function createEmptyForm(project) {
  return {
    setup_costs: [],
    monthly_fixed_expenses: [],
    variable_cost_per_unit: '',
    selling_price: '',
    expected_monthly_units: '',
    initial_budget: '',
    funding_amount: '0',
    currency: project?.currency || 'INR',
    include_ai_insights: false,
  }
}

function hydrateFormFromInputs(inputs) {
  return {
    setup_costs: (inputs.setup_costs || []).map((item) => ({
      name: String(item.name ?? ''),
      category: String(item.category ?? 'Other'),
      amount: String(item.amount ?? ''),
    })),
    monthly_fixed_expenses: (inputs.monthly_fixed_expenses || []).map((item) => ({
      name: String(item.name ?? ''),
      category: String(item.category ?? 'Other'),
      amount: String(item.amount ?? ''),
    })),
    variable_cost_per_unit: String(inputs.variable_cost_per_unit ?? ''),
    selling_price: String(inputs.selling_price ?? ''),
    expected_monthly_units: String(inputs.expected_monthly_units ?? ''),
    initial_budget:
      inputs.initial_budget_source === 'request'
        ? String(inputs.initial_budget ?? '')
        : '',
    funding_amount: String(inputs.funding_amount ?? '0'),
    currency: inputs.currency || 'INR',
    include_ai_insights: false,
  }
}

function FinanceSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-busy="true">
      <div className="h-24 rounded-xl border border-[#e5e7df] bg-white" />
      <div className="h-80 rounded-xl border border-[#e5e7df] bg-white" />
    </div>
  )
}

export function FinancialPlanningPage() {
  const { project } = useOutletContext()
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [state, setState] = useState({
    loadedProjectId: null,
    report: null,
    loadError: '',
    form: createEmptyForm(project),
  })
  const [reloadTick, setReloadTick] = useState(0)

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [pendingPayload, setPendingPayload] = useState(null)

  const projectId = project.id
  const isCurrentLoaded = state.loadedProjectId === projectId
  const loading = !isCurrentLoaded
  const report = isCurrentLoaded ? state.report : null
  const loadError = isCurrentLoaded ? state.loadError : ''
  const form = isCurrentLoaded ? state.form : createEmptyForm(project)

  const handleRetryLoad = useCallback(() => {
    setState((prev) => ({ ...prev, loadedProjectId: null, loadError: '' }))
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    financeApi
      .getFinancialPlan(projectId)
      .then((data) => {
        if (cancelled) return
        setState({
          loadedProjectId: projectId,
          report: data,
          loadError: '',
          form: hydrateFormFromInputs(data.inputs),
        })
      })
      .catch((err) => {
        if (cancelled) return
        if (err?.status === 401) {
          logout()
          navigate('/login', { replace: true })
          return
        }
        if (err?.status === 404) {
          setState({
            loadedProjectId: projectId,
            report: null,
            loadError: '',
            form: createEmptyForm(project),
          })
          return
        }
        setState({
          loadedProjectId: projectId,
          report: null,
          loadError: err?.message || 'Unable to load saved financial plan.',
          form: createEmptyForm(project),
        })
      })

    return () => {
      cancelled = true
    }
  }, [logout, navigate, project, projectId, reloadTick])

  function updateForm(field, value) {
    setState((prev) => ({
      ...prev,
      form: { ...prev.form, [field]: value },
    }))
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  function validateAndBuildPayload() {
    const errors = {}

    const validateItems = (items, key) => {
      const cleaned = []
      for (let i = 0; i < items.length; i++) {
        const name = items[i].name.trim()
        const category = items[i].category.trim()
        const amt = Number(items[i].amount)
        if (!name || !category || items[i].amount === '' || Number.isNaN(amt) || amt < 0) {
          errors[key] = 'Each cost row must have a name, category, and non-negative amount.'
          return null
        }
        cleaned.push({ name, category, amount: amt })
      }
      return cleaned
    }

    const setupCosts = validateItems(form.setup_costs, 'setup_costs')
    const monthlyFixed = validateItems(form.monthly_fixed_expenses, 'monthly_fixed_expenses')

    const varCost = Number(form.variable_cost_per_unit)
    if (form.variable_cost_per_unit === '' || Number.isNaN(varCost) || varCost < 0) {
      errors.variable_cost_per_unit = 'Enter a non-negative variable cost per unit.'
    }

    const sellingPrice = Number(form.selling_price)
    if (form.selling_price === '' || Number.isNaN(sellingPrice) || sellingPrice < 0) {
      errors.selling_price = 'Enter a non-negative selling price.'
    }

    const units = Number(form.expected_monthly_units)
    if (
      form.expected_monthly_units === '' ||
      Number.isNaN(units) ||
      !Number.isInteger(units) ||
      units < 0
    ) {
      errors.expected_monthly_units = 'Expected monthly units must be a whole number (0 or more).'
    }

    const funding = form.funding_amount === '' ? 0 : Number(form.funding_amount)
    if (Number.isNaN(funding) || funding < 0) {
      errors.funding_amount = 'Funding amount must be 0 or more.'
    }

    let initialBudget = null
    if (form.initial_budget !== '') {
      const parsedBudget = Number(form.initial_budget)
      if (Number.isNaN(parsedBudget) || parsedBudget < 0) {
        errors.initial_budget = 'Initial budget must be 0 or more.'
      } else {
        initialBudget = parsedBudget
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return null
    }

    const payload = {
      setup_costs: setupCosts || [],
      monthly_fixed_expenses: monthlyFixed || [],
      variable_cost_per_unit: varCost,
      selling_price: sellingPrice,
      expected_monthly_units: units,
      funding_amount: funding,
      currency: form.currency,
      include_ai_insights: form.include_ai_insights,
    }
    if (initialBudget !== null) {
      payload.initial_budget = initialBudget
    }
    return payload
  }

  async function submitCalculation(payload) {
    if (submitting) return
    setSubmitting(true)
    setActionError('')
    setSuccessMessage('')

    try {
      const result = await financeApi.calculateFinancialPlan(projectId, payload)
      setState((prev) => ({
        ...prev,
        loadedProjectId: projectId,
        report: result,
        loadError: '',
      }))
      setConfirmOpen(false)
      setPendingPayload(null)
      setSuccessMessage('Financial snapshot calculated and saved.')
    } catch (err) {
      if (err?.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      const retryNote = err?.retryAfter
        ? ` Please wait ${err.retryAfter} seconds before retrying.`
        : ''
      setActionError(
        `${err?.message || 'Failed to calculate financial plan.'}${retryNote}`
      )
      setConfirmOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    setActionError('')
    setSuccessMessage('')
    const payload = validateAndBuildPayload()
    if (!payload) return

    if (report) {
      setPendingPayload(payload)
      setConfirmOpen(true)
    } else {
      submitCalculation(payload)
    }
  }

  if (loading) {
    return <FinanceSkeleton />
  }

  if (loadError) {
    return (
      <Card surface="white" className="p-6 flex flex-col items-start gap-4">
        <div className="flex items-center gap-2.5 text-red-700">
          <AlertCircle size={20} />
          <h2 className="text-[18px] font-semibold">
            Unable to load Financial Planning
          </h2>
        </div>
        <p className="text-[14px] text-[#454839]">{loadError}</p>
        <Button variant="dark" size="sm" onClick={handleRetryLoad}>
          <RefreshCw size={14} />
          <span>Retry</span>
        </Button>
      </Card>
    )
  }

  const calc = report?.calculations ?? null
  const inputs = report?.inputs ?? null
  const scenarios = report?.scenarios ?? []
  const insights = report?.ai_insights ?? null
  const resCurrency = report?.currency || form.currency

  const maxScenarioBar = Math.max(
    1,
    ...scenarios.flatMap((s) => [s.monthly_revenue, s.monthly_total_expenses])
  )

  return (
    <div className="flex flex-col gap-6 animate-fade-up">
      {/* Header */}
      <Card surface="white" className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.2px] text-[#11120f]">
                Financial Planning &amp; Unit Economics
              </h2>
              <Badge variant="dark-pill" className="font-mono text-[11px]">
                Deterministic Engine
              </Badge>
              {report?.model_id && (
                <Badge variant="neutral" className="font-mono text-[11px]">
                  AI: {report.model_id}
                </Badge>
              )}
            </div>
            <p className="text-[13px] text-[#454839]">
              {report
                ? `Last calculated ${formatDateTime(report.updated_at || report.created_at)}`
                : 'Enter setup costs, monthly operating expenses, pricing, and sales volume to compute deterministic projections.'}
            </p>
          </div>
        </div>
      </Card>

      {/* Banners */}
      {actionError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-[#11120f]/20 bg-[#eff1e8] px-4 py-3 text-[13px] font-medium text-[#11120f]"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Input Form */}
      <Card surface="white" className="p-6">
        <form onSubmit={handleFormSubmit} className="flex flex-col gap-5" noValidate>
          <div className="flex items-center justify-between gap-2 border-b border-[#e5e7df] pb-3">
            <div className="flex items-center gap-2">
              <Calculator size={18} className="text-[#11120f]" />
              <h3 className="text-[16px] font-semibold text-[#11120f]">
                Financial Inputs
              </h3>
            </div>
            <span className="text-[12px] text-[#454839]">
              User-provided figures
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CostItemsEditor
              title="Initial Setup Costs"
              subtitle="One-time equipment, legal, software, inventory, or setup costs"
              items={form.setup_costs}
              categories={SETUP_CATEGORIES}
              currency={form.currency}
              onChange={(items) => updateForm('setup_costs', items)}
              error={fieldErrors.setup_costs}
            />
            <CostItemsEditor
              title="Monthly Fixed Expenses"
              subtitle="Recurring salaries, rent, subscriptions, utilities, or marketing"
              items={form.monthly_fixed_expenses}
              categories={MONTHLY_CATEGORIES}
              currency={form.currency}
              onChange={(items) => updateForm('monthly_fixed_expenses', items)}
              error={fieldErrors.monthly_fixed_expenses}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Input
              id="fin-selling-price"
              label={`Selling price per unit (${form.currency}) *`}
              type="number"
              min="0"
              step="any"
              placeholder="e.g., 500"
              value={form.selling_price}
              onChange={(e) => updateForm('selling_price', e.target.value)}
              error={fieldErrors.selling_price}
              required
            />
            <Input
              id="fin-variable-cost"
              label={`Variable cost per unit (${form.currency}) *`}
              type="number"
              min="0"
              step="any"
              placeholder="e.g., 200"
              value={form.variable_cost_per_unit}
              onChange={(e) =>
                updateForm('variable_cost_per_unit', e.target.value)
              }
              error={fieldErrors.variable_cost_per_unit}
              required
            />
            <Input
              id="fin-monthly-units"
              label="Expected monthly sales (units) *"
              type="number"
              min="0"
              step="1"
              placeholder="e.g., 100"
              value={form.expected_monthly_units}
              onChange={(e) =>
                updateForm('expected_monthly_units', e.target.value)
              }
              error={fieldErrors.expected_monthly_units}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <Input
              id="fin-initial-budget"
              label={`Initial budget override (${form.currency})`}
              type="number"
              min="0"
              step="any"
              placeholder={`Leave blank to use project budget (${formatCurrency(project.initial_budget, project.currency)})`}
              value={form.initial_budget}
              onChange={(e) => updateForm('initial_budget', e.target.value)}
              error={fieldErrors.initial_budget}
            />
            <Input
              id="fin-funding"
              label={`Optional funding amount (${form.currency})`}
              type="number"
              min="0"
              step="any"
              placeholder="0"
              value={form.funding_amount}
              onChange={(e) => updateForm('funding_amount', e.target.value)}
              error={fieldErrors.funding_amount}
            />
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="fin-currency"
                className="text-[13px] font-medium text-[#11120f]"
              >
                Currency
              </label>
              <select
                id="fin-currency"
                value={form.currency}
                onChange={(e) => updateForm('currency', e.target.value)}
                className="w-full rounded-lg border border-[#e5e7df] bg-white px-3.5 py-2.5 text-[14px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#e5e7df] pt-4">
            <label className="inline-flex items-center gap-2.5 text-[13px] text-[#11120f] cursor-pointer">
              <input
                type="checkbox"
                checked={form.include_ai_insights}
                onChange={(e) =>
                  updateForm('include_ai_insights', e.target.checked)
                }
                className="h-4 w-4 rounded border-[#e5e7df] accent-[#11120f]"
              />
              <span>
                Include optional AI financial commentary (never modifies calculations)
              </span>
            </label>

            <Button type="submit" disabled={submitting} size="md">
              <IndianRupee size={15} />
              <span>
                {submitting
                  ? 'Calculating...'
                  : report
                  ? 'Recalculate & Save Snapshot'
                  : 'Calculate Financial Plan'}
              </span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Empty State or Results */}
      {!calc ? (
        <Card
          surface="white"
          className="p-8 flex flex-col items-center text-center gap-3"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#11120f] text-[#c8ff00]">
            <Scale size={20} />
          </div>
          <h3 className="text-[17px] font-semibold text-[#11120f]">
            No financial snapshot calculated yet
          </h3>
          <p className="max-w-md text-[13px] text-[#454839]">
            Complete the financial inputs above and click{' '}
            <strong>Calculate Financial Plan</strong> to generate deterministic
            profit, break-even, and scenario projections.
          </p>
        </Card>
      ) : (
        <>
          {/* KPI Summary */}
          <section
            aria-label="Deterministic financial metrics"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <KpiCard
              value={formatCurrency(calc.monthly_revenue, resCurrency)}
              label="Monthly Revenue"
              sublabel={`Annualized (12×): ${formatCurrency(calc.monthly_revenue * 12, resCurrency)}`}
            />
            <KpiCard
              value={formatCurrency(calc.monthly_total_expenses, resCurrency)}
              label="Monthly Total Expenses"
              sublabel={`Fixed: ${formatCurrency(calc.total_monthly_fixed_expenses, resCurrency)} · Var: ${formatCurrency(calc.total_variable_expenses, resCurrency)}`}
            />
            <KpiCard
              value={formatCurrency(calc.monthly_profit_or_loss, resCurrency)}
              label="Monthly Profit / Loss"
              sublabel={
                calc.profit_margin_percent !== null
                  ? `Margin: ${calc.profit_margin_percent}% · Annualized: ${formatCurrency(calc.monthly_profit_or_loss * 12, resCurrency)}`
                  : `Annualized: ${formatCurrency(calc.monthly_profit_or_loss * 12, resCurrency)}`
              }
            />
            <KpiCard
              dark
              value={
                calc.break_even_achievable && calc.break_even_units !== null
                  ? `${calc.break_even_units.toLocaleString()} units`
                  : 'Not achievable'
              }
              label="Break-even Point"
              sublabel={
                calc.break_even_revenue !== null
                  ? `Revenue: ${formatCurrency(calc.break_even_revenue, resCurrency)}`
                  : `Contribution/unit: ${formatCurrency(calc.contribution_margin_per_unit, resCurrency)}`
              }
            />
          </section>

          {/* Setup Capital & Break-Even Details */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card surface="white" className="lg:col-span-6 p-6 flex flex-col gap-3">
              <h3 className="text-[16px] font-semibold text-[#11120f]">
                Initial Setup &amp; Capital Position
              </h3>
              <dl className="grid grid-cols-2 gap-3 text-[13px]">
                <div className="rounded-lg bg-[#f7f8f3] p-3">
                  <dt className="text-[#454839]">Total Setup Costs</dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold text-[#11120f]">
                    {formatCurrency(calc.total_setup_costs, resCurrency)}
                  </dd>
                </div>
                <div className="rounded-lg bg-[#f7f8f3] p-3">
                  <dt className="text-[#454839]">
                    Total Capital ({inputs?.initial_budget_source === 'project' ? 'Project Budget' : 'Custom'} + Funding)
                  </dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold text-[#11120f]">
                    {formatCurrency(calc.total_available_capital, resCurrency)}
                  </dd>
                </div>
                <div className="rounded-lg bg-[#f7f8f3] p-3">
                  <dt className="text-[#454839]">Remaining After Setup</dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold text-[#11120f]">
                    {formatCurrency(calc.budget_remaining_after_setup, resCurrency)}
                  </dd>
                </div>
                <div className="rounded-lg bg-[#f7f8f3] p-3">
                  <dt className="text-[#454839]">Budget Shortfall</dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold text-[#11120f]">
                    {formatCurrency(calc.budget_shortfall, resCurrency)}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card surface="sage" className="lg:col-span-6 p-6 flex flex-col gap-3">
              <div className="flex items-center gap-2 text-[#11120f]">
                <Scale size={17} />
                <h3 className="text-[16px] font-semibold">Break-even Analysis</h3>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <span className="text-[#454839]">Selling Price / Unit: </span>
                  <span className="font-mono font-medium text-[#11120f]">
                    {formatCurrency(inputs?.selling_price, resCurrency)}
                  </span>
                </div>
                <div>
                  <span className="text-[#454839]">Variable Cost / Unit: </span>
                  <span className="font-mono font-medium text-[#11120f]">
                    {formatCurrency(inputs?.variable_cost_per_unit, resCurrency)}
                  </span>
                </div>
                <div>
                  <span className="text-[#454839]">Contribution / Unit: </span>
                  <span className="font-mono font-medium text-[#11120f]">
                    {formatCurrency(calc.contribution_margin_per_unit, resCurrency)}
                  </span>
                </div>
                <div>
                  <span className="text-[#454839]">Monthly Fixed Costs: </span>
                  <span className="font-mono font-medium text-[#11120f]">
                    {formatCurrency(calc.total_monthly_fixed_expenses, resCurrency)}
                  </span>
                </div>
              </div>
              <p className="mt-1 rounded-lg border border-[#e5e7df] bg-white p-3.5 text-[13px] leading-[21px] text-[#454839]">
                {calc.break_even_note}
              </p>
            </Card>
          </section>

          {/* Scenarios Table + Visual Comparison */}
          <Card surface="white" className="p-6 flex flex-col gap-5">
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-[#11120f]" />
              <div>
                <h3 className="text-[16px] font-semibold text-[#11120f]">
                  Low / Medium / High Scenarios
                </h3>
                <p className="text-[13px] text-[#454839]">
                  Deterministic monthly projections across sales volume multipliers
                </p>
              </div>
            </div>

            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[660px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#e5e7df] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#454839]">
                    <th className="py-2.5 pr-4">Scenario</th>
                    <th className="py-2.5 pr-4">Assumptions</th>
                    <th className="py-2.5 pr-4">Units</th>
                    <th className="py-2.5 pr-4">Revenue</th>
                    <th className="py-2.5 pr-4">Total Expenses</th>
                    <th className="py-2.5 pr-4">Profit / Loss</th>
                    <th className="py-2.5">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e7df]">
                  {scenarios.map((sc) => (
                    <tr key={sc.name} className="align-top">
                      <td className="py-3 pr-4 font-semibold capitalize text-[#11120f]">
                        {sc.name} ({sc.volume_multiplier}×)
                      </td>
                      <td className="py-3 pr-4 text-[#454839]">{sc.assumptions}</td>
                      <td className="py-3 pr-4 font-mono text-[#11120f]">
                        {sc.units_sold.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[#11120f]">
                        {formatCurrency(sc.monthly_revenue, resCurrency)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[#454839]">
                        {formatCurrency(sc.monthly_total_expenses, resCurrency)}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold text-[#11120f]">
                        {formatCurrency(sc.monthly_profit_or_loss, resCurrency)}
                      </td>
                      <td className="py-3 font-mono text-[#454839]">
                        {sc.profit_margin_percent !== null
                          ? `${sc.profit_margin_percent}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Revenue vs Expenses Visual Bars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#e5e7df] pt-4">
              {scenarios.map((sc) => {
                const revPct = Math.round((sc.monthly_revenue / maxScenarioBar) * 100)
                const expPct = Math.round(
                  (sc.monthly_total_expenses / maxScenarioBar) * 100
                )
                return (
                  <div
                    key={`bar-${sc.name}`}
                    className="rounded-lg border border-[#e5e7df] bg-[#f7f8f3] p-3.5 flex flex-col gap-2"
                  >
                    <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[#11120f]">
                      {sc.name} Case
                    </p>
                    <div className="flex flex-col gap-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-[#454839]">Revenue</span>
                        <span className="font-mono text-[#11120f]">
                          {formatCurrency(sc.monthly_revenue, resCurrency)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#11120f]"
                          style={{ width: `${revPct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-[#454839]">Expenses</span>
                        <span className="font-mono text-[#454839]">
                          {formatCurrency(sc.monthly_total_expenses, resCurrency)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#77796f]"
                          style={{ width: `${expPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Optional AI Commentary */}
          {insights && (
            <section className="flex flex-col gap-4">
              <Card surface="dark" className="p-6 flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-[#c8ff00]" />
                  <h3 className="text-[16px] font-semibold text-white">
                    AI Financial Commentary (Advisory Only)
                  </h3>
                </div>
                <p className="text-[14px] leading-[22px] text-[#e1e4cf]">
                  {insights.summary}
                </p>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <AnalysisListSection
                  title="Observations"
                  icon={Info}
                  items={insights.observations ?? []}
                />
                <AnalysisListSection
                  title="Cost Optimization"
                  icon={IndianRupee}
                  items={insights.cost_optimization_suggestions ?? []}
                  accent="lime"
                />
                <AnalysisListSection
                  title="Risks & Caveats"
                  icon={AlertCircle}
                  items={insights.risks_and_caveats ?? []}
                />
              </div>
            </section>
          )}

          {/* Disclaimer */}
          <p className="text-[12px] leading-[18px] text-[#77796f]">
            {report.disclaimer}
          </p>
        </>
      )}

      <RegenerateConfirmModal
        open={confirmOpen}
        title="Save New Financial Snapshot?"
        description="This will compute and save a new financial plan snapshot for your project. Your previous snapshot remains visible until calculation completes."
        confirmLabel="Calculate & Save"
        isSubmitting={submitting}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => pendingPayload && submitCalculation(pendingPayload)}
      />
    </div>
  )
}
