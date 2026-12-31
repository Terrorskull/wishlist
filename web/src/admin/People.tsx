import { type FormEvent, useContext, useState } from 'react'
import { api } from '../api'
import type { Person } from './Gifts'
import LoadStatus from './LoadStatus'
import { SessionContext, saveError } from './session'
import { useLoad } from './useLoad'

const CONFIRM_DELETE = 'Delete this person forever? This cannot be undone.'

const fetchPeople =() => api<Person[]>('/admin/people')

export default function People() {
  const { loggedOut } = useContext(SessionContext)
  const { data, failed, loading, load } = useLoad(fetchPeople)
  const [newName, setNewName] = useState('')
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  /** Keeps what was typed unless the save worked. */
  async function save(event: FormEvent, path: string, name: string, done: () => void) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(path, { name })
      done()
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    await load()
    setBusy(false)
  }

  async function deleteForever(person: Person) {
    if (!window.confirm(CONFIRM_DELETE)) return
    setBusy(true)
    setError('')
    try {
      await api(`/admin/people/${person.id}/delete`, {})
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    await load()
    setBusy(false)
  }

  return (
    <>
      <h1 className="title">People</h1>
      <LoadStatus hasData={data !== null} failed={failed} loading={loading} retry={() => void load()} />
      {data?.map((person) =>
        renaming?.id === person.id ? (
          <form
            key={person.id}
            className="form"
            onSubmit={(event) =>
              void save(event, `/admin/people/${person.id}`, renaming.name, () => setRenaming(null))
            }
          >
            <label>
              Name for {person.name}
              <input
                maxLength={100}
                value={renaming.name}
                onChange={(event) => setRenaming({ id: person.id, name: event.target.value })}
              />
            </label>
            <div className="actions">
              <button type="submit" disabled={busy}>
                Save
              </button>
              <button type="button" className="undo" disabled={busy} onClick={() => setRenaming(null)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div key={person.id} className="row person">
            <div>
              <h2>{person.name}</h2>
              {person.isOwner && <p className="meta">You</p>}
            </div>
            <div className="actions">
              <button
                type="button"
                className="undo"
                aria-label={`Rename ${person.name}`}
                disabled={busy}
                onClick={() => setRenaming({ id: person.id, name: person.name })}
              >
                Rename
              </button>
              {person.deletable && (
                <button
                  type="button"
                  className="undo"
                  aria-label={`Delete ${person.name} forever`}
                  disabled={busy}
                  onClick={() => void deleteForever(person)}
                >
                  Delete forever
                </button>
              )}
            </div>
          </div>
        ),
      )}
      {data && (
        <form className="form" onSubmit={(event) => void save(event, '/admin/people', newName, () => setNewName(''))}>
          <label>
            New person
            <input maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} />
          </label>
          <button type="submit" disabled={busy}>
            Add person
          </button>
        </form>
      )}
      {/* Sticks to the bottom of the screen, as the button pressed may be far down the list. */}
      <div className="toast">{error && <p role="alert">{error}</p>}</div>
    </>
  )
}
