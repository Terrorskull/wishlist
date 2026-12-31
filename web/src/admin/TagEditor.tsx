import { useContext, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../api'
import { SessionContext, saveError } from './session'

export type Tag = { id: number; name: string; gifts: number }

type Props = {
  tags: Tag[]
  /** A tag was renamed to `to`, or removed when `to` is null. */
  onChanged: (from: string, to: string | null) => void
  /** Fetches the tags again. */
  reload: () => Promise<boolean>
  onClose: () => void
}

const count = (gifts: number) => `${gifts} gift${gifts === 1 ? '' : 's'}`

/** A pop-up to rename and remove tags. Each change is saved at once. */
export default function TagEditor({ tags, onChanged, reload, onClose }: Props) {
  const { loggedOut } = useContext(SessionContext)
  const dialog = useRef<HTMLDialogElement>(null)
  /** The tag being renamed, and what has been typed for it. */
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  async function change(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
      setRenaming(null)
    } catch (failure) {
      if (!loggedOut(failure)) setError(saveError(failure))
    }
    await reload()
    setBusy(false)
  }

  function rename(tag: Tag) {
    const name = renaming?.name.trim()
    if (!name || name === tag.name) return setRenaming(null)
    void change(async () => {
      try {
        await api(`/admin/tags/${tag.id}`, { name })
      } catch (failure) {
        if (!(failure instanceof ApiError && failure.status === 409)) throw failure
        if (!window.confirm(`There is already a tag called "${name}". Merge "${tag.name}" into it?`)) return
        await api(`/admin/tags/${tag.id}`, { name, merge: true })
      }
      onChanged(tag.name, name)
    })
  }

  function remove(tag: Tag) {
    if (!window.confirm(`Remove the tag "${tag.name}" from ${count(tag.gifts)}? The gifts stay.`)) return
    void change(async () => {
      await api(`/admin/tags/${tag.id}/remove`, {})
      onChanged(tag.name, null)
    })
  }

  return (
    <dialog ref={dialog} className="tag-editor" aria-label="Edit tags" onClose={onClose}>
      <h2>Edit tags</h2>
      {tags.length === 0 && <p className="meta">No tags yet.</p>}
      {tags.map((tag) =>
        renaming?.id === tag.id ? (
          <div key={tag.id} className="tag-row">
            <input
              aria-label={`New name for ${tag.name}`}
              maxLength={30}
              autoFocus
              value={renaming.name}
              onChange={(event) => setRenaming({ id: tag.id, name: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                // Or it would save the gift form this sits in.
                event.preventDefault()
                rename(tag)
              }}
            />
            <button type="button" disabled={busy} onClick={() => rename(tag)}>
              Save name
            </button>
            <button type="button" className="undo" disabled={busy} onClick={() => setRenaming(null)}>
              Keep
            </button>
          </div>
        ) : (
          <div key={tag.id} className="tag-row">
            <p>
              {tag.name} <span className="meta">{count(tag.gifts)}</span>
            </p>
            <button
              type="button"
              className="undo"
              aria-label={`Rename ${tag.name}`}
              disabled={busy}
              onClick={() => setRenaming({ id: tag.id, name: tag.name })}
            >
              Rename
            </button>
            <button
              type="button"
              className="undo"
              aria-label={`Remove tag ${tag.name}`}
              disabled={busy}
              onClick={() => remove(tag)}
            >
              Remove
            </button>
          </div>
        ),
      )}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="close" onClick={() => dialog.current?.close()}>
        Close
      </button>
    </dialog>
  )
}
