import { useCallback, useContext, useState } from 'react'
import { api } from '../api'
import { priorityLabel } from '../priority'
import { tagsOf } from '../tags'
import BoughtCounts from './BoughtCounts'
import GiftFilter, { NO_FILTER, current, matches } from './GiftFilter'
import GiftForm from './GiftForm'
import LoadStatus from './LoadStatus'
import PriceReport, { usePriceCheck } from './PriceCheck'
import type { List } from './Lists'
import { fromCents } from './money'
import { SessionContext, saveError } from './session'
import { useLoad } from './useLoad'

/** Deletable means not the owner, with no gifts and no lists. */
export type Person = { id: number; name: string; isOwner: boolean; deletable: boolean }

export type Gift = {
  id: number
  personId: number
  personName: string
  isOwnerWish: boolean
  name: string
  quantity: number
  /** 5 is highest, 1 is lowest. */
  priority: number
  url: string | null
  secondUrl: string | null
  priceCents: number | null
  imageUrl: string | null
  notes: string | null
  removed: boolean
  tags: string[]
  /** Not sent for the owner's own wishes. */
  bought?: number
  boughtByList?: { listId: number; title: string; quantity: number }[]
}

/** The same for every gift, so it can give nothing away. */
const CONFIRM_REMOVE = 'Remove this gift? It will no longer appear on lists.'
const CONFIRM_DELETE = 'Delete this gift forever? This cannot be undone. Anyone who bought it will no longer see it.'

export default function Gifts() {
  const { loggedOut } = useContext(SessionContext)
  const [showRemoved, setShowRemoved] = useState(false)
  const fetcher = useCallback(
    () =>
      Promise.all([
        api<Gift[]>(showRemoved ? '/admin/gifts?removed=1' : '/admin/gifts'),
        api<Person[]>('/admin/people'),
        api<List[]>('/admin/lists'),
      ]),
    [showRemoved],
  )
  const { data, failed, loading, load } = useLoad(fetcher)
  /** The gift being edited, 'new' when adding, null when showing the list. */
  const [editing, setEditing] = useState<Gift | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)
  /** The ids ticked for removing together, or null when not selecting. */
  const [selected, setSelected] = useState<number[] | null>(null)

  const prices = usePriceCheck()

  /** True when the change was saved. */
  async function act(path: string, body: object = {}) {
    setBusy(true)
    setError('')
    let saved = false
    try {
      await api(path, body)
      saved = true
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    await load()
    setBusy(false)
    return saved
  }

  async function checkPrices(all: Gift[]) {
    setBusy(true)
    setError('')
    await prices.run(all.filter((gift) => !gift.removed && gift.url))
    await load()
    setBusy(false)
  }

  function remove(gift: Gift) {
    if (window.confirm(CONFIRM_REMOVE)) void act(`/admin/gifts/${gift.id}/remove`)
  }

  function deleteForever(gift: Gift) {
    if (window.confirm(CONFIRM_DELETE)) void act(`/admin/gifts/${gift.id}/delete`)
  }

  const status = <LoadStatus hasData={data !== null} failed={failed} loading={loading} retry={() => void load()} />

  if (!data) return status
  const [gifts, people, lists] = data
  const tags = tagsOf(gifts)
  const applied = current(filter, tags)
  const found = gifts.filter((gift) => matches(gift, applied))
  // Only gifts on screen that can still be removed count as ticked.
  const ticked = found.filter((gift) => !gift.removed && selected?.includes(gift.id)).map((gift) => gift.id)
  const count = ticked.length === 1 ? '1 gift' : `${ticked.length} gifts`

  function changeFilter(next: typeof filter) {
    setFilter(next)
    // What the filter hides is unticked, so it stays unticked when shown again.
    setSelected((ids) => ids && ids.filter((id) => gifts.some((gift) => gift.id === id && matches(gift, next))))
  }

  function tick(id: number, on: boolean) {
    setSelected(on ? [...ticked, id] : ticked.filter((other) => other !== id))
  }

  async function removeTicked() {
    // Worded from the number ticked alone, so it can give nothing away.
    const question =
      ticked.length === 1 ? CONFIRM_REMOVE : `Remove ${count}? They will no longer appear on lists.`
    if (window.confirm(question) && (await act('/admin/gifts/remove', { giftIds: ticked }))) setSelected(null)
  }

  if (editing) {
    return (
      <GiftForm
        gift={editing === 'new' ? null : editing}
        people={people}
        lists={lists}
        onCancel={() => {
          setEditing(null)
          // Tags may have been renamed or removed meanwhile.
          void load()
        }}
        onSaved={() => {
          // So that a new gift is not hidden by what was searched for before.
          if (editing === 'new') setFilter(NO_FILTER)
          setEditing(null)
          void load()
        }}
      />
    )
  }

  return (
    <>
      <h1 className="title">Gifts</h1>
      <div className="tools">
        {!selected && (
            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setEditing('new')
                }}
              >
                Add a gift
              </button>
              {gifts.some((gift) => !gift.removed) && (
                <button type="button" className="undo" disabled={busy} onClick={() => setSelected([])}>
                  Select gifts
                </button>
              )}
              {gifts.some((gift) => !gift.removed && gift.url) && (
                <button type="button" className="undo" disabled={busy || failed} onClick={() => void checkPrices(gifts)}>
                  Check prices
                </button>
              )}
            </div>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={showRemoved}
              disabled={busy}
              onChange={(event) => setShowRemoved(event.target.checked)}
            />
            Show removed
          </label>
        </div>
        {status}
        <PriceReport report={prices.report} stop={prices.stop} close={prices.close} />
        {gifts.length === 0 ? (
          <p className="notice">No gifts yet.</p>
        ) : (
          <>
            <GiftFilter people={people} tags={tags} value={applied} onChange={changeFilter} />
            {found.length === 0 && <p className="notice">No gifts match.</p>}
          </>
        )}
        {found.map((gift) => (
          <article key={gift.id} className="row gift compact" data-priority={gift.priority} aria-label={gift.name}>
            {selected && !gift.removed && (
              <label className="check pick">
                <input
                  type="checkbox"
                  aria-label={`Select ${gift.name}`}
                  checked={ticked.includes(gift.id)}
                  disabled={busy}
                  onChange={(event) => tick(gift.id, event.target.checked)}
                />
              </label>
            )}
            <div className="text">
              <h2>{gift.name}</h2>
              <div className="facts">
                <p className="meta">Wished by {gift.personName}</p>
                <p className="priority">{priorityLabel(gift.priority)}</p>
                <p className="meta">
                  Wants {gift.quantity}
                  {gift.priceCents !== null && `, $${fromCents(gift.priceCents)}`}
                </p>
                {gift.tags.length > 0 && <p className="meta">Tags: {gift.tags.join(', ')}</p>}
                {gift.removed && <p className="mine">Removed</p>}
              </div>
              <BoughtCounts gift={gift} />
            </div>
            {!selected && (
            <div className="actions">
              <button
                type="button"
                className="undo"
                aria-label={`Edit ${gift.name}`}
                disabled={busy}
                onClick={() => {
                  setError('')
                  setEditing(gift)
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className="undo"
                aria-label={`Duplicate ${gift.name}`}
                disabled={busy}
                onClick={() => void act(`/admin/gifts/${gift.id}/duplicate`)}
              >
                Duplicate
              </button>
              {gift.removed ? (
                <button
                  type="button"
                  className="undo"
                  aria-label={`Delete ${gift.name} forever`}
                  disabled={busy}
                  onClick={() => deleteForever(gift)}
                >
                  Delete forever
                </button>
              ) : (
                <button
                  type="button"
                  className="undo"
                  aria-label={`Remove ${gift.name}`}
                  disabled={busy}
                  onClick={() => remove(gift)}
                >
                  Remove
                </button>
              )}
            </div>
          )}
        </article>
      ))}
      {/* Sticks to the bottom of the screen, as the button pressed may be far down the list. */}
      <div className="toast">
        {error && <p role="alert">{error}</p>}
        {selected && (
          <div className="selection">
            <button type="button" className="undo" disabled={busy} onClick={() => setSelected(null)}>
              Cancel
            </button>
            <button type="button" disabled={busy || failed || ticked.length === 0} onClick={() => void removeTicked()}>
              {ticked.length === 0 ? 'Remove gifts' : `Remove ${count}`}
            </button>
          </div>
        )}
      </div>
    </>
  )
}
