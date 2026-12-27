import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { ApiError, api } from '../api'
import GiftCard, { type SharedGift } from './GiftCard'
import NotFound from './NotFound'

type List = { title: string; archived: boolean; gifts: SharedGift[] }

const STALE = 'Someone else just updated this. Here is the latest.'
const NOT_SAVED = 'That did not save. Please try again.'

const isStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status

export default function SharedList() {
  const { token = '' } = useParams()
  // A different link starts from nothing, so one list is never shown under another.
  return <ListPage key={token} path={`/list/${encodeURIComponent(token)}`} />
}

function ListPage({ path }: { path: string }) {
  const [list, setList] = useState<List | null>(null)
  const [missing, setMissing] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [pending, setPending] = useState(false)
  const [stale, setStale] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  const load = useCallback(async () => {
    setLoadFailed(false)
    try {
      setList(await api<List>(path))
    } catch (error) {
      if (isStatus(error, 404)) setMissing(true)
      else setLoadFailed(true)
    }
  }, [path])

  useEffect(() => {
    void load()
  }, [load])

  async function change(gift: SharedGift, mine: number) {
    setPending(true)
    setStale(false)
    setSaveFailed(false)
    try {
      setList(await api<List>(`${path}/gifts/${gift.id}`, { mine, was: gift.mine }))
    } catch (error) {
      // 404 can mean only this gift is gone. Reloading tells that apart from a dead link.
      if (isStatus(error, 409) || isStatus(error, 404)) {
        await load()
        setStale(true)
      } else {
        setSaveFailed(true)
      }
    }
    setPending(false)
  }

  if (missing) return <NotFound />

  return (
    <>
      <header className="bar">Wishlist</header>
      <main className="page">
        {loadFailed && (
          <div className="notice" role="alert">
            <p>Could not load this list.</p>
            <button type="button" onClick={() => void load()}>
              Try again
            </button>
          </div>
        )}
        {!list && !loadFailed && <p className="notice">Loading...</p>}
        {list && (
          <>
            <h1 className="title">{list.title}</h1>
            {list.archived && <p className="notice">This list is closed</p>}
            {/* Stays in view, as the button pressed may be far down the list. */}
            <div className="toast">
              {stale && !list.archived && <p role="status">{STALE}</p>}
              {saveFailed && <p role="alert">{NOT_SAVED}</p>}
            </div>
            {list.gifts.length === 0 && <p className="notice">No gifts on this list yet.</p>}
            {list.gifts.map((gift) => (
              <GiftCard
                key={gift.id}
                gift={gift}
                closed={list.archived}
                pending={pending}
                onChange={(mine) => void change(gift, mine)}
              />
            ))}
          </>
        )}
      </main>
    </>
  )
}
