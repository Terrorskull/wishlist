import { type FormEvent, useCallback, useContext, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api'
import { priorityLabel } from '../priority'
import { tagsOf } from '../tags'
import { THEMES, type Theme } from '../themes'
import BoughtCounts from './BoughtCounts'
import CopyLink from './CopyLink'
import GiftFilter, { NO_FILTER, current, matches } from './GiftFilter'
import type { Gift, Person } from './Gifts'
import type { List } from './Lists'
import LoadStatus from './LoadStatus'
import { SessionContext, saveError } from './session'
import { useLoad } from './useLoad'

type Detail = List & { gifts: Gift[] }

const CONFIRM_REPLACE = 'Replace the link? The old link will stop working.'
const CONFIRM_OFF = 'Turn off the link? It will stop working.'
const CONFIRM_COPY = 'Copy this list? Its gifts are copied too, with nothing marked as bought.'
const CONFIRM_DELETE =
  'Delete this list forever? This cannot be undone. Its link stops working, and anything marked bought through it counts as not bought, so a gift that is also on another list could be bought twice.'

export default function ListDetail() {
  const { id = '' } = useParams()
  // Another list starts from nothing, so nothing carries over from the one before.
  return <ListPage key={id} id={id} />
}

function ListPage({ id }: { id: string }) {
  const { loggedOut } = useContext(SessionContext)
  const fetcher = useCallback(
    () =>
      Promise.all([
        api<Detail>(`/admin/lists/${id}`),
        api<Gift[]>('/admin/gifts'),
        api<Person[]>('/admin/people'),
      ]),
    [id],
  )
  const { data, failed, loading, load } = useLoad(fetcher)
  /** What was changed here and not yet saved. Null means: as the server has it. */
  const [details, setDetails] = useState<Pick<List, 'title' | 'personId' | 'theme' | 'public' | 'date'> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)
  const navigate = useNavigate()

  async function copyList() {
    if (!window.confirm(CONFIRM_COPY)) return
    setBusy(true)
    setError('')
    try {
      const copy = await api<List>(`/admin/lists/${id}/copy`, {})
      void navigate(`/admin/lists/${copy.id}`)
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
      setBusy(false)
    }
  }

  async function deleteList() {
    if (!window.confirm(CONFIRM_DELETE)) return
    setBusy(true)
    setError('')
    try {
      await api(`/admin/lists/${id}/delete`, {})
      void navigate('/admin/lists')
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
      await load()
      setBusy(false)
    }
  }

  /** True when the save worked and the page shows the result. */
  async function act(path: string, body: object) {
    setBusy(true)
    setError('')
    let saved = false
    try {
      await api(`/admin/lists/${id}${path}`, body)
      saved = true
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    const shown = await load()
    setBusy(false)
    return saved && shown
  }

  const top = (
    <>
      <p className="back">
        <Link className="store" to="/admin/lists">
          All lists
        </Link>
      </p>
      <LoadStatus hasData={data !== null} failed={failed} loading={loading} retry={() => void load()} />
    </>
  )
  if (!data) return top
  const [list, allGifts, people] = data

  const form = details ?? { title: list.title, personId: list.personId, theme: list.theme, public: list.public, date: list.date }
  const { title, personId, theme } = form
  const detailsUnsaved = title !== list.title || personId !== list.personId || theme !== list.theme || form.public !== list.public || form.date !== list.date

  async function saveDetails(event: FormEvent) {
    event.preventDefault()
    if (await act('', form)) setDetails(null)
  }

  // Highest priority first. The sort keeps the given order within a priority.
  const byPriority = (gifts: Gift[]) => [...gifts].sort((a, b) => b.priority - a.priority)
  const chosen = byPriority(list.gifts)
  const ids = chosen.map((gift) => gift.id)
  const others = allGifts.filter((gift) => !ids.includes(gift.id))
  const tags = tagsOf(others)
  const applied = current(filter, tags)
  const found = others.filter((gift) => matches(gift, applied))

  function move(index: number, by: -1 | 1) {
    const next = [...ids]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    saveGifts(next)
  }

  function saveGifts(giftIds: number[]) {
    void act('/gifts', { giftIds })
  }

  function changeLink(action: 'replace' | 'off', question?: string) {
    if (!question || window.confirm(question)) void act('/link', { action })
  }

  return (
    <>
      {top}
      <h1 className="title">{list.title}</h1>
      <div className="row">
        <p className="meta">For {list.personName}</p>
        {list.archived && <p className="mine">Archived</p>}
        {list.token === null && <p className="meta">Link is off</p>}
        <div className="actions toolbar">
          {list.token === null ? (
            <button type="button" disabled={busy} onClick={() => changeLink('replace')}>
              Create link
            </button>
          ) : (
            <>
              <CopyLink key={list.token} token={list.token} title={list.title} disabled={busy || failed} />
              <button
                type="button"
                className="undo"
                disabled={busy}
                onClick={() => changeLink('replace', CONFIRM_REPLACE)}
              >
                Replace link
              </button>
              <button type="button" className="undo" disabled={busy} onClick={() => changeLink('off', CONFIRM_OFF)}>
                Turn off link
              </button>
            </>
          )}
          <button type="button" className="undo" disabled={busy} onClick={() => void copyList()}>
            Copy list
          </button>
          <button
            type="button"
            className="undo"
            disabled={busy}
            onClick={() => void act('/archive', { archived: !list.archived })}
          >
            {list.archived ? 'Bring back from archive' : 'Archive list'}
          </button>
          {list.archived && (
            <button type="button" className="undo" disabled={busy} onClick={() => void deleteList()}>
              Delete forever
            </button>
          )}
        </div>
      </div>

      <form className="form in-line" onSubmit={(event) => void saveDetails(event)}>
        <label>
          Title
          <input
            maxLength={200}
            value={title}
            disabled={busy}
            onChange={(event) => setDetails({ ...form, title: event.target.value })}
          />
        </label>
        <label>
          Who it is for
          <select
            value={personId}
            disabled={busy}
            onChange={(event) => setDetails({ ...form, personId: Number(event.target.value) })}
          >
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Theme
          <select
            value={theme}
            disabled={busy}
            onChange={(event) => setDetails({ ...form, theme: event.target.value as Theme })}
          >
            {THEMES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Occasion date
          <input
            type="date"
            value={form.date ?? ''}
            disabled={busy}
            onChange={(event) => setDetails({ ...form, date: event.target.value || null })}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={form.public}
            disabled={busy}
            onChange={(event) => setDetails({ ...form, public: event.target.checked })}
          />
          Show on front page
        </label>
        {form.public && <p className="meta">Anyone who finds the site can see its gifts and notes.</p>}
        {detailsUnsaved && <p className="mine">Details are not saved.</p>}
        <button type="submit" disabled={busy}>
          Save details
        </button>
      </form>

      <section aria-label="On this list">
        <h2 className="section">On this list</h2>
        <p className="meta section-note">Sorted by priority. Up and Down order gifts with the same priority.</p>
        {chosen.length === 0 && <p className="notice">No gifts on this list yet.</p>}
        {chosen.map((gift, index) => (
          <article key={gift.id} className="row gift compact" data-priority={gift.priority} aria-label={gift.name}>
            <div className="text">
              <h3>{gift.name}</h3>
              <div className="facts">
                <p className="meta">Wished by {gift.personName}</p>
                <p className="priority">{priorityLabel(gift.priority)}</p>
                {gift.tags.length > 0 && <p className="meta">Tags: {gift.tags.join(', ')}</p>}
              </div>
              <BoughtCounts gift={gift} />
            </div>
            <div className="actions">
              <button
                type="button"
                className="undo"
                aria-label={`Move ${gift.name} up`}
                disabled={busy || failed || loading || chosen[index - 1]?.priority !== gift.priority}
                onClick={() => move(index, -1)}
              >
                Up
              </button>
              <button
                type="button"
                className="undo"
                aria-label={`Move ${gift.name} down`}
                disabled={busy || failed || loading || chosen[index + 1]?.priority !== gift.priority}
                onClick={() => move(index, 1)}
              >
                Down
              </button>
              <button
                type="button"
                className="undo"
                aria-label={`Take ${gift.name} off`}
                disabled={busy || failed || loading}
                onClick={() => saveGifts(ids.filter((giftId) => giftId !== gift.id))}
              >
                Take off
              </button>
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Add gifts">
        <h2 className="section">Add gifts</h2>
        {others.length === 0 ? (
          <p className="notice">No other gifts to add.</p>
        ) : (
          <>
            <GiftFilter people={people} tags={tags} value={applied} onChange={setFilter} />
            {found.length === 0 && <p className="notice">No gifts match.</p>}
          </>
        )}
        {found.map((gift) => (
          <div key={gift.id} className="row person gift" data-priority={gift.priority}>
            <div>
              <h3>{gift.name}</h3>
              <div className="facts">
                <p className="meta">Wished by {gift.personName}</p>
                <p className="priority">{priorityLabel(gift.priority)}</p>
                {gift.tags.length > 0 && <p className="meta">Tags: {gift.tags.join(', ')}</p>}
              </div>
            </div>
            <button
              type="button"
              className="undo"
              aria-label={`Add ${gift.name}`}
              disabled={busy || failed || loading}
              onClick={() => saveGifts(byPriority([...chosen, gift]).map((added) => added.id))}
            >
              Add
            </button>
          </div>
        ))}
      </section>

      <div className="toast">{error && <p role="alert">{error}</p>}</div>
    </>
  )
}
