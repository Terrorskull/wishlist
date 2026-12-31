import { useState, type ReactNode } from 'react'
import { tagsOf } from '../tags'

type Gift = { name: string; priceCents: number | null; removed?: boolean; tags?: string[] }

/** The budgets offered, in cents. A gift is under one only if it costs less. */
const LIMITS = [5000, 10000, 50000]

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

type Choice<V> = {
  /** What the row of buttons is called. */
  label: string
  /** The wording for no choice. */
  none: string
  offered: V[]
  chosen: V | null
  text: (value: V) => string
  choose: (value: V | null) => void
}

/** A row of buttons, one pressed at a time. Left out when there is nothing to choose. */
function Buttons<V extends string | number>({ label, none, offered, chosen, text, choose }: Choice<V>) {
  if (offered.length === 0) return null
  return (
    <div className="limits" role="group" aria-label={label}>
      {[null, ...offered].map((value) => (
        <button key={value ?? ''} type="button" aria-pressed={value === chosen} onClick={() => choose(value)}>
          {value === null ? none : text(value)}
        </button>
      ))}
    </div>
  )
}

/** The visitor's tag, sort and price limit: the controls for them, and the gifts to draw. */
export default function useGiftView<T extends Gift>(gifts: T[]): { controls: ReactNode; shown: T[] } {
  const [chosen, setChosen] = useState<number | null>(null)
  const [sort, setSort] = useState('priority')
  const [picked, setPicked] = useState<string | null>(null)

  // A tag that every gift has would hide nothing.
  const tags = tagsOf(gifts).filter((name) => gifts.some((gift) => !gift.tags?.includes(name)))
  const tag = picked !== null && tags.includes(picked) ? picked : null

  // A limit is offered only when it would hide something and leave something.
  const offered = LIMITS.filter(
    (limit) => gifts.some((gift) => under(gift, limit)) && gifts.some((gift) => !under(gift, limit)),
  )
  const limit = chosen !== null && offered.includes(chosen) ? chosen : null

  const kept = gifts.filter(
    (gift) => (tag === null || gift.tags?.includes(tag)) && (limit === null || under(gift, limit)),
  )
  const compare = SORTS.find((one) => one.id === sort)?.compare
  // Gifts no longer offered stay at the end, whatever the order.
  const shown = compare
    ? [...kept.filter((gift) => !gift.removed).sort(compare), ...kept.filter((gift) => gift.removed)]
    : kept

  const sortable = gifts.length > 1
  const controls = (tags.length > 0 || offered.length > 0 || sortable) && (
    <>
    <div className="controls">
      <Buttons label="Tag" none="All tags" offered={tags} chosen={tag} text={(name) => name} choose={setPicked} />
      <Buttons
        label="Price"
        none="Any price"
        offered={offered}
        chosen={limit}
        text={(cents) => `Under $${cents / 100}`}
        choose={setChosen}
      />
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
    {gifts.length > 0 && shown.length === 0 && <p className="notice">No gifts match.</p>}
    </>
  )

  return { controls, shown }
}
