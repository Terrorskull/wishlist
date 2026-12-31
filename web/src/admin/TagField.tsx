import { useState } from 'react'
import { api } from '../api'
import LoadStatus from './LoadStatus'
import TagEditor, { type Tag } from './TagEditor'
import { useLoad } from './useLoad'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The names with this one added, unless it is there already or blank. */
export function withTag(names: string[], typed: string) {
  const name = typed.trim()
  return !name || names.some((one) => same(one, name)) ? names : [...names, name]
}

const fetchTags = () => api<Tag[]>('/admin/tags')

type Props = {
  value: string[]
  onChange: (change: (names: string[]) => string[]) => void
  /** What is in the new tag box, which the form saves too. */
  draft: string
  onDraft: (draft: string) => void
}

/** The tags of the gift being edited: tap to put one on or take it off, or type a new one. */
export default function TagField({ value, onChange, draft, onDraft }: Props) {
  const { data, failed, loading, load } = useLoad(fetchTags)
  const [editing, setEditing] = useState(false)
  const known = data?.map((tag) => tag.name) ?? []
  const names = value.reduce(withTag, known)

  function add() {
    // An existing tag keeps its spelling.
    onChange((chosen) => withTag(chosen, known.find((name) => same(name, draft.trim())) ?? draft))
    onDraft('')
  }

  return (
    <fieldset>
      <legend>Tags</legend>
      <LoadStatus hasData={data !== null} failed={failed} loading={loading} retry={() => void load()} />
      <div className="limits">
        {names.map((name) => {
          const on = value.some((one) => same(one, name))
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => onChange((chosen) => (on ? chosen.filter((one) => !same(one, name)) : [...chosen, name]))}
            >
              {name}
            </button>
          )
        })}
      </div>
      <div className="new-tag">
        <input
          aria-label="New tag"
          placeholder="New tag"
          maxLength={30}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            // Or it would save the whole gift.
            event.preventDefault()
            add()
          }}
        />
        <button type="button" className="undo" disabled={!draft.trim()} onClick={add}>
          Add
        </button>
      </div>
      <button type="button" className="undo" disabled={data === null} onClick={() => setEditing(true)}>
        Edit tags
      </button>
      {editing && data && (
        <TagEditor
          tags={data}
          reload={load}
          onClose={() => setEditing(false)}
          onChanged={(from, to) =>
            onChange((chosen) => {
              if (!chosen.some((one) => same(one, from))) return chosen
              const rest = chosen.filter((one) => !same(one, from))
              return to === null ? rest : withTag(rest, to)
            })
          }
        />
      )}
    </fieldset>
  )
}
