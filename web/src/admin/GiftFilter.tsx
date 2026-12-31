import type { Gift, Person } from './Gifts'

export type Filter = { search: string; personId: number | null; tag: string | null }

export const NO_FILTER: Filter = { search: '', personId: null, tag: null }

/** The filter without a tag that no gift here has, as happens after renaming one. */
export const current = (filter: Filter, tags: string[]): Filter =>
  filter.tag === null || tags.includes(filter.tag) ? filter : { ...filter, tag: null }

/** By name, tag and whose wish it is only, so it can give nothing away about purchases. */
export function matches(gift: Gift, filter: Filter) {
  return (
    gift.name.toLowerCase().includes(filter.search.trim().toLowerCase()) &&
    (filter.personId === null || gift.personId === filter.personId) &&
    (filter.tag === null || (gift.tags?.includes(filter.tag) ?? false))
  )
}

export default function GiftFilter({
  people,
  tags,
  value,
  onChange,
}: {
  people: Person[]
  tags: string[]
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
      {tags.length > 0 && (
        <label>
          Tag
          <select value={value.tag ?? ''} onChange={(event) => onChange({ ...value, tag: event.target.value || null })}>
            <option value="">Any</option>
            {tags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </label>
      )}
    </form>
  )
}
