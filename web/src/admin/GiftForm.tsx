import { type FormEvent, useContext, useState } from 'react'
import { api } from '../api'
import { DEFAULT_PRIORITY, PRIORITIES } from '../priority'
import type { Gift, Person } from './Gifts'
import { fromCents, toCents } from './money'
import PictureField from './PictureField'
import { SessionContext, saveError } from './session'

type Props = { gift: Gift | null; people: Person[]; onSaved: () => void; onCancel: () => void }

export default function GiftForm({ gift, people, onSaved, onCancel }: Props) {
  const { loggedOut } = useContext(SessionContext)
  const [personId, setPersonId] = useState(people[0]?.id)
  const [name, setName] = useState(gift?.name ?? '')
  const [quantity, setQuantity] = useState(String(gift?.quantity ?? 1))
  const [priority, setPriority] = useState(gift?.priority ?? DEFAULT_PRIORITY)
  const [url, setUrl] = useState(gift?.url ?? '')
  const [price, setPrice] = useState(fromCents(gift?.priceCents ?? null))
  const [notes, setNotes] = useState(gift?.notes ?? '')
  const [imageUrl, setImageUrl] = useState(gift?.imageUrl ?? '')
  const [pictureBusy, setPictureBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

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
      priceCents,
      imageUrl,
      notes,
    }
    try {
      if (gift) await api(`/admin/gifts/${gift.id}`, fields)
      else await api('/admin/gifts', { personId, ...fields })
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
        Store link
        <input inputMode="url" maxLength={2000} value={url} onChange={(event) => setUrl(event.target.value)} />
      </label>
      <label>
        Price
        <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
      </label>
      <label>
        Notes
        <textarea rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <PictureField storeLink={url} value={imageUrl} onChange={setImageUrl} busy={pictureBusy} onBusy={setPictureBusy} />
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" disabled={saving || pictureBusy}>
          Save
        </button>
        <button type="button" className="undo" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
