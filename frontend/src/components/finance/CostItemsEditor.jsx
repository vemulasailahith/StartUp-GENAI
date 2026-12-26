import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'

export function CostItemsEditor({
  title,
  subtitle,
  items = [],
  categories = [],
  currency = 'INR',
  onChange,
  error = '',
}) {
  function handleAdd() {
    onChange([
      ...items,
      {
        name: '',
        category: categories[0] || 'Other',
        amount: '',
      },
    ])
  }

  function handleUpdate(index, field, value) {
    const next = items.map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item
    )
    onChange(next)
  }

  function handleRemove(index) {
    onChange(items.filter((_, idx) => idx !== index))
  }

  return (
    <div className="rounded-xl border border-[#e5e7df] bg-[#f7f8f3] p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[14px] font-semibold text-[#11120f]">{title}</h4>
          {subtitle && <p className="text-[12px] text-[#454839]">{subtitle}</p>}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={handleAdd}>
          <Plus size={14} />
          <span>Add Item</span>
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-[12px] text-[#77796f]">
          No items added (defaults to 0). Click &ldquo;Add Item&rdquo; to itemize costs.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item, idx) => (
            <div
              key={`${title}-${idx}`}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <input
                type="text"
                aria-label={`${title} item ${idx + 1} name`}
                placeholder="Item name"
                value={item.name}
                onChange={(e) => handleUpdate(idx, 'name', e.target.value)}
                className="sm:col-span-5 rounded-lg border border-[#e5e7df] bg-white px-3 py-2 text-[13px] text-[#11120f] placeholder:text-[#77796f] focus:border-[#11120f] focus:outline-none"
              />
              <select
                aria-label={`${title} item ${idx + 1} category`}
                value={item.category}
                onChange={(e) => handleUpdate(idx, 'category', e.target.value)}
                className="sm:col-span-3 rounded-lg border border-[#e5e7df] bg-white px-2.5 py-2 text-[13px] text-[#11120f] focus:border-[#11120f] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="sm:col-span-3 relative">
                <input
                  type="number"
                  min="0"
                  step="any"
                  aria-label={`${title} item ${idx + 1} amount (${currency})`}
                  placeholder={`Amount (${currency})`}
                  value={item.amount}
                  onChange={(e) => handleUpdate(idx, 'amount', e.target.value)}
                  className="w-full rounded-lg border border-[#e5e7df] bg-white px-3 py-2 font-mono text-[13px] text-[#11120f] placeholder:text-[#77796f] focus:border-[#11120f] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                className="sm:col-span-1 inline-flex items-center justify-center rounded-lg p-2 text-[#454839] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                aria-label={`Remove ${title} item ${idx + 1}`}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-[12px] text-red-600">{error}</p>}
    </div>
  )
}
