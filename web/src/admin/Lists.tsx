import { type FormEvent, useContext, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { datePassed } from '../occasion'
import type { Theme } from '../themes'
import CopyLink from './CopyLink'
import type { Person } from './Gifts'
import LoadStatus from './LoadStatus'
import { SessionContext, saveError } from './session'
import { useLoad } from './useLoad'

export type List = {
  id: number
  title: string
  theme: Theme
  public: boolean
  /** Who the list is for. */
  personId: number
  personName: string
  /** Null when the link is off. */
  token: string | null
  archived: boolean
  /** The occasion, as YYYY-MM-DD. */
  date: string | null
}

const fetchLists = () => Promise.all([api<List[]>('/admin/lists'), api<Person[]>('/admin/people')])

function ListRow({ list, stale }: { list: List; stale: boolean }) {
  return (
    <article className="row list-row" aria-label={list.title}>
      <div>
        <h2>
          <Link className="title-link" to={`/admin/lists/${list.id}`}>
            {list.title}
          </Link>
        </h2>
        <p className="meta">For {list.personName}</p>
        {!list.archived && datePassed(list.date) && <p className="mine">Date passed</p>}
      </div>
      {list.token === null ? (
        <p className="meta">Link is off</p>
      ) : (
        <CopyLink key={list.token} token={list.token} title={list.title} disabled={stale} />
      )}
    </article>
  )
}

export default function Lists() {
  const { loggedOut } = useContext(SessionContext)
  const { data, failed, loading, load } = useLoad(fetchLists)
  const [title, setTitle] = useState('')
  const [chosenPerson, setChosenPerson] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [lists, people] = data ?? [[], []]
  // Most lists are for someone else, so start there.
  const personId = chosenPerson ?? (people.find((person) => !person.isOwner) ?? people[0])?.id
  const active = lists.filter((list) => !list.archived)
  const archived = lists.filter((list) => list.archived)

  async function add(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/admin/lists', { title, personId })
      setTitle('')
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    await load()
    setBusy(false)
  }

  return (
    <>
      <h1 className="title">Lists</h1>
      <LoadStatus hasData={data !== null} failed={failed} loading={loading} retry={() => void load()} />
      {data && (
        <>
          <form className="form in-line" onSubmit={(event) => void add(event)}>
            <label>
              Title
              <input maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              Who it is for
              <select value={personId} onChange={(event) => setChosenPerson(Number(event.target.value))}>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={busy}>
              Add list
            </button>
          </form>
          {lists.length === 0 && <p className="notice">No lists yet.</p>}
          {active.map((list) => (
            <ListRow key={list.id} list={list} stale={busy || failed} />
          ))}
          {archived.length > 0 && (
            <section aria-label="Archived">
              <h2 className="section">Archived</h2>
              {archived.map((list) => (
                <ListRow key={list.id} list={list} stale={busy || failed} />
              ))}
            </section>
          )}
        </>
      )}
      <div className="toast">{error && <p role="alert">{error}</p>}</div>
    </>
  )
}
