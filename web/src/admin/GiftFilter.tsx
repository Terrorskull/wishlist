import type { Gift, Person } from './Gifts'

export type Filter = { search: string; personId: number | null }

export const NO_FILTER: Filter = { search: '', personId: null }

/** By name and whose wish it is only, so it can give nothing away about purchases. */
export function matches(gift: Gift, filter: Filter) {
  return (
    gift.name.toLowerCase().includes(filter.search.trim().toLowerCase()) &&
    (filter.personId === null || gift.personId === filter.personId)
  )
}

export default function GiftFilter({
  people,
  value,
  onChange,
}: {
  people: Person[]
  value: Filter
  onChange: (filter: Filter) => void
}) {
  return (
    // The list changes as you type, so Enter has nothing to send.
    <form className="form in-line" onSubmit={(event) => event.preventDefault()}>
      <label>
        Search gifts
        <input type="search" value={value.search} onChange={(event) => onChange({ ...value, search: event.target.value })} />
      </label>
      <label>
        Wished by
        <select
          value={value.personId ?? ''}
          onChange={(event) =>
            onChange({ ...value, personId: event.target.value ? Number(event.target.value) : null })
          }
        >
          <option value="">Everyone</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </label>
    </form>
  )
}
