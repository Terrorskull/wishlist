import { type FormEvent, useContext, useRef, useState } from 'react'
import { api } from '../api'
import { DEFAULT_PRIORITY, PRIORITIES } from '../priority'
import type { Gift, Person } from './Gifts'
import type { List } from './Lists'
import { fromCents, toCents } from './money'
import PictureField from './PictureField'
import TagField, { withTag } from './TagField'
import { SessionContext, saveError } from './session'

const NO_DETAILS = 'Could not read the link. Fill in the boxes yourself.'
/** The server may try a store twice. */
const LOOKUP_TIMEOUT_MS = 20_000

type Found = { name?: unknown; priceCents?: unknown; imageUrl?: unknown }

type Props = { gift: Gift | null; people: Person[]; lists: List[]; onSaved: () => void; onCancel: () => void }

export default function GiftForm({ gift, people, lists, onSaved, onCancel }: Props) {
  const { loggedOut } = useContext(SessionContext)
  const [personId, setPersonId] = useState(people[0]?.id)
  const [name, setName] = useState(gift?.name ?? '')
  const [quantity, setQuantity] = useState(String(gift?.quantity ?? 1))
  const [priority, setPriority] = useState(gift?.priority ?? DEFAULT_PRIORITY)
  const [url, setUrl] = useState(gift?.url ?? '')
  const [secondUrl, setSecondUrl] = useState(gift?.secondUrl ?? '')
  const [price, setPrice] = useState(fromCents(gift?.priceCents ?? null))
  const [notes, setNotes] = useState(gift?.notes ?? '')
  const [imageUrl, setImageUrl] = useState(gift?.imageUrl ?? '')
  const [pictureBusy, setPictureBusy] = useState(false)
  const [tags, setTags] = useState(gift?.tags ?? [])
  const [newTag, setNewTag] = useState('')
  /** The lists ticked for a new gift. */
  const [ticked, setTicked] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [looking, setLooking] = useState(false)
  const [looked, setLooked] = useState<'no' | 'done' | 'failed'>('no')
  /** The lookup whose reply is still wanted. */
  const latest = useRef(0)

  function changeLink(link: string) {
    latest.current++
    setLooking(false)
    setLooked('no')
    setUrl(link)
  }

  /** Fills only the empty boxes, so nothing typed is ever replaced. */
  async function fillIn() {
    const sent = ++latest.current
    setLooking(true)
    setLooked('no')
    try {
      const found: Found = await api('/admin/details', { url: url.trim() }, LOOKUP_TIMEOUT_MS)
      if (sent !== latest.current) return
      const { name, priceCents, imageUrl } = found
      if (typeof name === 'string') setName((typed) => (typed.trim() ? typed : name))
      if (typeof priceCents === 'number') setPrice((typed) => (typed.trim() ? typed : fromCents(priceCents)))
      if (typeof imageUrl === 'string') setImageUrl((typed) => (typed.trim() ? typed : imageUrl))
      setLooked('done')
    } catch (failure) {
      // A login that ran out matters even when the details no longer do.
      if (!loggedOut(failure) && sent === latest.current) setLooked('failed')
      if (sent !== latest.current) return
    }
    setLooking(false)
  }

  const empty = [!name.trim() && 'name', !price.trim() && 'price', !imageUrl.trim() && 'picture'].filter(Boolean)

  const active = lists.filter((list) => !list.archived)

  async function save(event: FormEvent) {
    event.preventDefault()
    const priceCents = toCents(price)
    if (price.trim() && priceCents === null) {
      setError('Enter the price like 19.99')
      return
    }
    setSaving(true)
    setError('')
    const fields = {
      name,
      // Anything but digits is sent as typed, for the server to refuse.
      quantity: /^\d+$/.test(quantity) ? Number(quantity) : quantity,
      priority,
      url,
      secondUrl,
      priceCents,
      imageUrl,
      notes,
      // A tag typed and not yet added is meant too.
      tags: withTag(tags, newTag),
    }
    try {
      if (gift) await api(`/admin/gifts/${gift.id}`, fields)
      else {
        // Only lists that are still shown, so that none is sent that cannot be unticked.
        const listIds = active.filter((list) => ticked.includes(list.id)).map((list) => list.id)
        await api('/admin/gifts', { personId, ...fields, ...(listIds.length > 0 && { listIds }) })
      }
      onSaved()
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
      setSaving(false)
    }
  }

  return (
    <form className="form" noValidate onSubmit={(event) => void save(event)}>
      <h1>{gift ? 'Edit gift' : 'Add a gift'}</h1>
      {gift ? (
        <p>Whose wish: {gift.personName}</p>
      ) : (
        <label>
          Whose wish
          <select value={personId} onChange={(event) => setPersonId(Number(event.target.value))}>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Store link
        <input inputMode="url" maxLength={2000} value={url} onChange={(event) => changeLink(event.target.value)} />
      </label>
      <button type="button" className="undo" disabled={looking || !url.trim()} onClick={() => void fillIn()}>
        Fill in from link
      </button>
      {looking && <p role="status">Reading the link...</p>}
      {looked === 'failed' && <p role="alert">{NO_DETAILS}</p>}
      {looked === 'done' && (
        <p role="status">
          {empty.length ? `Still empty: ${empty.join(', ')}. Check the rest before saving.` : 'Check these before saving.'}
        </p>
      )}
      <label>
        Second store link
        <input inputMode="url" maxLength={2000} value={secondUrl} onChange={(event) => setSecondUrl(event.target.value)} />
      </label>
      <label>
        Name
        <input maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        How many
        <input inputMode="numeric" maxLength={2} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </label>
      <label>
        Priority
        <select value={priority} onChange={(event) => setPriority(Number(event.target.value))}>
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Price
        <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
      </label>
      <label>
        Notes
        <textarea rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <TagField value={tags} onChange={setTags} draft={newTag} onDraft={setNewTag} />
      <PictureField storeLink={url} value={imageUrl} onChange={setImageUrl} busy={pictureBusy} onBusy={setPictureBusy} />
      {!gift && active.length > 0 && (
        <fieldset>
          <legend>Add to lists</legend>
          {active.map((list) => (
            <label key={list.id} className="check">
              <input
                type="checkbox"
                checked={ticked.includes(list.id)}
                onChange={(event) =>
                  setTicked((ids) => (event.target.checked ? [...ids, list.id] : ids.filter((id) => id !== list.id)))
                }
              />
              {list.title}
            </label>
          ))}
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving || pictureBusy || looking}>
          Save
        </button>
        <button type="button" className="undo" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
