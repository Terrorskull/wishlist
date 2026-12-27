import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { ApiError, NOT_SAVED, api } from '../api'
import type { Theme } from '../themes'
import Banner from './Banner'
import GiftCard, { type SharedGift } from './GiftCard'
import NotFound from './NotFound'

type List = { title: string; theme?: Theme; archived: boolean; gifts: SharedGift[] }

const STALE = 'Someone else just updated this. Here is the latest.'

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
  const [retrying, setRetrying] = useState(false)
  const [pending, setPending] = useState(false)
  const [stale, setStale] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  /** True when the list on screen is now the latest. */
  const load = useCallback(async () => {
    try {
      setList(await api<List>(path))
      // Cleared only on success, so the buttons stay off while a retry is in flight.
      setLoadFailed(false)
      return true
    } catch (error) {
      if (isStatus(error, 404)) setMissing(true)
      else setLoadFailed(true)
      return false
    }
  }, [path])

  useEffect(() => {
    void load()
  }, [load])

  // For list links the server has set this already, so the colors are right while loading.
  const theme = list?.theme ?? (document.documentElement.dataset.theme as Theme | undefined)

  // The colors are on the page itself, so they reach the space around the list.
  useEffect(() => {
    if (!list?.theme) return
    document.documentElement.dataset.theme = list.theme
    return () => {
      delete document.documentElement.dataset.theme
    }
  }, [list?.theme])

  async function retry() {
    setRetrying(true)
    await load()
    setRetrying(false)
  }

  async function change(gift: SharedGift, mine: number) {
    setPending(true)
    setStale(false)
    setSaveFailed(false)
    try {
      setList(await api<List>(`${path}/gifts/${gift.id}`, { mine, was: gift.mine }))
    } catch (error) {
      // Reload whatever went wrong: the change may have been saved, and a 404 can
      // mean only this gift is gone rather than the whole link.
      const reloaded = await load()
      if (isStatus(error, 409) || isStatus(error, 404)) setStale(reloaded)
      else setSaveFailed(true)
    }
    setPending(false)
  }

  if (missing) return <NotFound />

  // Saying whose wish each gift is tells nothing when they are all one person's.
  const mixed = new Set(list?.gifts.map((gift) => gift.wishedBy)).size > 1

  const ideas = list?.gifts.filter((gift) => !gift.removed).length ?? 0
  const summary =
    ideas > 0 &&
    `${ideas} gift idea${ideas === 1 ? '' : 's'}.${list?.archived ? '' : ' Mark what you buy so nobody doubles up.'}`

  const loadError = loadFailed && (
    <div className="notice" role="alert">
      <p>Could not load this list.</p>
      <button type="button" disabled={retrying} onClick={() => void retry()}>
        {retrying ? 'Loading...' : 'Try again'}
      </button>
    </div>
  )

  return (
    <>
      <Banner title={list?.title ?? 'Wishlist'} theme={theme}>{summary}</Banner>
      <main className="page">
        {!list && loadError}
        {!list && !loadFailed && <p className="notice">Loading...</p>}
        {list && (
          <>
            {list.archived && <p className="notice">This list is closed</p>}
            {list.gifts.length === 0 && <p className="notice">No gifts on this list yet.</p>}
            {list.gifts.map((gift) => (
              <GiftCard
                key={gift.id}
                gift={gift}
                showWishedBy={mixed}
                closed={list.archived}
                disabled={pending || loadFailed}
                onChange={(mine) => void change(gift, mine)}
              />
            ))}
            {/* Sticks to the bottom of the screen, as the button pressed may be far down
                the list. Coming after the gifts, it never covers the last one. */}
            <div className="toast">
              <p role="status">{stale && !list.archived ? STALE : ''}</p>
              {saveFailed && <p role="alert">{NOT_SAVED}</p>}
              {loadError}
            </div>
          </>
        )}
      </main>
    </>
  )
}
