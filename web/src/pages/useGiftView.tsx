import { useState, type ReactNode } from 'react'

type Gift = { name: string; priceCents: number | null; removed?: boolean }

/** The budgets offered, in cents. A gift is under one only if it costs less. */
const LIMITS = [10000, 50000]

const under = (gift: Gift, limit: number) => gift.priceCents !== null && gift.priceCents < limit

/** Cheapest first when the direction is 1, dearest first when -1. No price goes last either way. */
const byPrice = (direction: 1 | -1) => (a: Gift, b: Gift) => {
  if (a.priceCents === null || b.priceCents === null) {
    return Number(a.priceCents === null) - Number(b.priceCents === null)
  }
  return direction * (a.priceCents - b.priceCents)
}

const SORTS = [
  // The order the gifts arrive in: by priority, then the admin's own ordering.
  { id: 'priority', label: 'Priority', compare: undefined },
  {
    id: 'name',
    label: 'Name',
    compare: (a: Gift, b: Gift) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
  },
  { id: 'cheapest', label: 'Price: low to high', compare: byPrice(1) },
  { id: 'dearest', label: 'Price: high to low', compare: byPrice(-1) },
]

/** The visitor's sort and price limit: the controls for them, and the gifts to draw. */
export default function useGiftView<T extends Gift>(gifts: T[]): { controls: ReactNode; shown: T[] } {
  const [chosen, setChosen] = useState<number | null>(null)
  const [sort, setSort] = useState('priority')

  // A limit is offered only when it would hide something and leave something.
  const offered = LIMITS.filter(
    (limit) => gifts.some((gift) => under(gift, limit)) && gifts.some((gift) => !under(gift, limit)),
  )
  const limit = chosen !== null && offered.includes(chosen) ? chosen : null

  const kept = limit === null ? gifts : gifts.filter((gift) => under(gift, limit))
  const compare = SORTS.find((one) => one.id === sort)?.compare
  // Gifts no longer offered stay at the end, whatever the order.
  const shown = compare
    ? [...kept.filter((gift) => !gift.removed).sort(compare), ...kept.filter((gift) => gift.removed)]
    : kept

  const sortable = gifts.length > 1
  const controls = (offered.length > 0 || sortable) && (
    <div className="controls">
      {offered.length > 0 && (
        <div className="limits" role="group" aria-label="Price">
          {[null, ...offered].map((value) => (
            <button key={value ?? 'all'} type="button" aria-pressed={value === limit} onClick={() => setChosen(value)}>
              {value === null ? 'All' : `Under $${value / 100}`}
            </button>
          ))}
        </div>
      )}
      {sortable && (
        <label className="sort">
          Sort
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            {SORTS.map((one) => (
              <option key={one.id} value={one.id}>
                {one.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )

  return { controls, shown }
}
