import { Calculator, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../../lib/api'
import { formatMoney } from '../../lib/format'
import type { CostItem, FinancialPlanResponse, ProjectResponse } from '../../types/api'
import { SlimBarChart } from '../Charts'
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  IconButton,
  InfoCard,
  Input,
  Select,
} from '../UiPrimitives'

function KpiCard({
  label,
  value,
  hint,
  tone = 'light',
}: {
  label: string
  value: string
  hint: string
  tone?: 'light' | 'dark' | 'lime'
}) {
  if (tone === 'lime') {
    return (
      <div className="rounded-3xl bg-lime-hero p-5 text-ink shadow-card">
        <p className="text-xs font-semibold">{label}</p>
        <p className="text-2xl font-bold mt-2">{value}</p>
        <p className="text-[11px] mt-1 text-ink/70">{hint}</p>
      </div>
    )
  }
  if (tone === 'dark') {
    return (
      <div className="rounded-3xl bg-ink p-5 text-white shadow-card">
        <p className="text-xs text-white/55">{label}</p>
        <p className="text-2xl font-bold mt-2 text-lime">{value}</p>
        <p className="text-[11px] text-white/55 mt-1">{hint}</p>
      </div>
    )
  }
  return (
    <Card className="p-5">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="text-2xl font-bold text-ink mt-2">{value}</p>
      <p className="text-[11px] text-ink-soft mt-1 line-clamp-2">{hint}</p>
    </Card>
  )
}

export function FinanceTab({
  project,
  plan,
  onUpdated,
}: {
  project: ProjectResponse
  plan: FinancialPlanResponse | null
  onUpdated: (next: FinancialPlanResponse) => void
}) {
  const [setupCosts, setSetupCosts] = useState<CostItem[]>(
    plan?.inputs.setup_costs?.length
      ? plan.inputs.setup_costs
      : [
          { name: 'MVP Development', category: 'Product', amount: 150000 },
          { name: 'Legal & Registration', category: 'Compliance', amount: 25000 },
        ]
  )
  const [fixedExpenses, setFixedExpenses] = useState<CostItem[]>(
    plan?.inputs.monthly_fixed_expenses?.length
      ? plan.inputs.monthly_fixed_expenses
      : [
          { name: 'Cloud & API Hosting', category: 'Infrastructure', amount: 18000 },
          { name: 'Marketing & Growth', category: 'Acquisition', amount: 25000 },
        ]
  )
  const [variableCost, setVariableCost] = useState(String(plan?.inputs.variable_cost_per_unit ?? 250))
  const [sellingPrice, setSellingPrice] = useState(String(plan?.inputs.selling_price ?? 1200))
  const [monthlyUnits, setMonthlyUnits] = useState(String(plan?.inputs.expected_monthly_units ?? 120))
  const [fundingAmount, setFundingAmount] = useState(String(plan?.inputs.funding_amount ?? 0))
  const [currency, setCurrency] = useState(plan?.currency ?? project.currency ?? 'INR')
  const [includeAi, setIncludeAi] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function updateItem(
    list: CostItem[],
    setter: (items: CostItem[]) => void,
    idx: number,
    patch: Partial<CostItem>
  ) {
    setter(list.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  async function handleCalculate(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const cleanedSetup = setupCosts.filter((c) => c.name.trim() && c.category.trim())
      const cleanedFixed = fixedExpenses.filter((c) => c.name.trim() && c.category.trim())
      const res = await api.runFinance(project.id, {
        setup_costs: cleanedSetup,
        monthly_fixed_expenses: cleanedFixed,
        variable_cost_per_unit: Math.max(0, Number(variableCost) || 0),
        selling_price: Math.max(0, Number(sellingPrice) || 0),
        expected_monthly_units: Math.max(0, Math.round(Number(monthlyUnits) || 0)),
        initial_budget: project.initial_budget,
        funding_amount: Math.max(0, Number(fundingAmount) || 0),
        currency,
        include_ai_insights: includeAi,
      })
      onUpdated(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to calculate financial plan.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} />}

      {/* Results */}
      {plan && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              tone="lime"
              label="Monthly Revenue"
              value={formatMoney(plan.calculations.monthly_revenue, plan.currency)}
              hint={`${plan.inputs.expected_monthly_units} units × ${formatMoney(plan.inputs.selling_price, plan.currency)}`}
            />
            <KpiCard
              tone="dark"
              label="Monthly Profit / Loss"
              value={formatMoney(plan.calculations.monthly_profit_or_loss, plan.currency)}
              hint={`Margin: ${
                plan.calculations.profit_margin_percent !== null
                  ? `${plan.calculations.profit_margin_percent.toFixed(1)}%`
                  : 'N/A'
              }`}
            />
            <KpiCard
              label="Break-Even Units"
              value={
                plan.calculations.break_even_achievable && plan.calculations.break_even_units !== null
                  ? `${plan.calculations.break_even_units} units`
                  : 'Not achievable'
              }
              hint={plan.calculations.break_even_note}
            />
            <KpiCard
              label="Capital After Setup"
              value={formatMoney(plan.calculations.budget_remaining_after_setup, plan.currency)}
              hint={
                plan.calculations.budget_shortfall > 0
                  ? `Shortfall: ${formatMoney(plan.calculations.budget_shortfall, plan.currency)}`
                  : `Total available: ${formatMoney(plan.calculations.total_available_capital, plan.currency)}`
              }
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <h3 className="text-base font-semibold text-ink">Scenario Revenue Comparison</h3>
              <p className="text-xs text-ink-muted mb-2">
                Deterministic low / medium / high monthly volume projections
              </p>
              <SlimBarChart
                height={180}
                barWidth={34}
                valueFormatter={(v) => formatMoney(v, plan.currency)}
                data={plan.scenarios.map((s) => ({
                  label: `${s.name.toUpperCase()} (${s.volume_multiplier}×)`,
                  value: s.monthly_revenue,
                  hint: `${s.units_sold} units · Net ${formatMoney(s.monthly_profit_or_loss, plan.currency)}`,
                  highlight: s.name === 'medium',
                }))}
              />
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-base font-semibold text-ink">Scenario Breakdown</h3>
              <div className="space-y-2.5">
                {plan.scenarios.map((s) => (
                  <div
                    key={s.name}
                    className="rounded-2xl bg-canvas border border-line p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-ink capitalize">
                        {s.name} case ({s.volume_multiplier}× · {s.units_sold} units)
                      </p>
                      <p className="text-[11px] text-ink-muted">{s.assumptions}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-ink">
                        {formatMoney(s.monthly_profit_or_loss, plan.currency)}
                      </p>
                      <p className="text-[10px] text-ink-soft">
                        Rev {formatMoney(s.monthly_revenue, plan.currency)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {plan.ai_insights && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple" />
                <h3 className="text-base font-semibold text-ink">AI Financial Commentary</h3>
              </div>
              <p className="text-sm text-ink-soft leading-relaxed">{plan.ai_insights.summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <InfoCard
                  title="Observations"
                  items={plan.ai_insights.observations}
                  tone="muted"
                />
                <InfoCard
                  title="Cost Optimization"
                  items={plan.ai_insights.cost_optimization_suggestions}
                  tone="lime"
                />
                <InfoCard
                  title="Risks & Caveats"
                  items={plan.ai_insights.risks_and_caveats}
                  tone="rose"
                />
              </div>
            </Card>
          )}

          <p className="text-[11px] text-ink-muted px-1">{plan.disclaimer}</p>
        </div>
      )}

      {/* Calculator form */}
      <Card className="p-6 space-y-6">
        <form onSubmit={handleCalculate} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-ink inline-flex items-center gap-2">
                <Calculator className="w-4 h-4 text-purple" />
                {plan ? 'Recalculate Financial Plan' : 'Build Deterministic Financial Plan'}
              </h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Calculated server-side with Python Decimal precision (default INR).
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={includeAi}
                onChange={(e) => setIncludeAi(e.target.checked)}
                className="accent-ink w-4 h-4 rounded"
              />
              Include AI commentary
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Field label="Selling price">
              <Input
                type="number"
                min={0}
                step="any"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
              />
            </Field>
            <Field label="Variable cost/unit">
              <Input
                type="number"
                min={0}
                step="any"
                value={variableCost}
                onChange={(e) => setVariableCost(e.target.value)}
              />
            </Field>
            <Field label="Monthly units">
              <Input
                type="number"
                min={0}
                step={1}
                value={monthlyUnits}
                onChange={(e) => setMonthlyUnits(e.target.value)}
              />
            </Field>
            <Field label="Funding amount">
              <Input
                type="number"
                min={0}
                step="any"
                value={fundingAmount}
                onChange={(e) => setFundingAmount(e.target.value)}
              />
            </Field>
            <Field label="Currency">
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </Select>
            </Field>
          </div>

          {[
            { label: 'One-time setup costs', list: setupCosts, setter: setSetupCosts },
            { label: 'Monthly fixed expenses', list: fixedExpenses, setter: setFixedExpenses },
          ].map((group) => (
            <div key={group.label} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-ink">{group.label}</h4>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="w-3 h-3" />}
                  onClick={() =>
                    group.setter([...group.list, { name: '', category: 'Operations', amount: 0 }])
                  }
                >
                  Add item
                </Button>
              </div>
              <div className="space-y-2">
                {group.list.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_140px_120px_36px] gap-2 items-center"
                  >
                    <Input
                      type="text"
                      placeholder="Item name"
                      value={item.name}
                      onChange={(e) =>
                        updateItem(group.list, group.setter, idx, { name: e.target.value })
                      }
                    />
                    <Input
                      type="text"
                      placeholder="Category"
                      value={item.category}
                      onChange={(e) =>
                        updateItem(group.list, group.setter, idx, { category: e.target.value })
                      }
                    />
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Amount"
                      value={item.amount}
                      onChange={(e) =>
                        updateItem(group.list, group.setter, idx, {
                          amount: Number(e.target.value) || 0,
                        })
                      }
                    />
                    <IconButton
                      variant="danger"
                      className="w-9 h-9"
                      onClick={() => group.setter(group.list.filter((_, i) => i !== idx))}
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <Button
              type="submit"
              size="lg"
              loading={saving}
              icon={<Calculator className="w-4 h-4 text-lime" />}
            >
              {saving ? 'Calculating...' : 'Calculate & Save Plan'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
