import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, NOT_SAVED, api } from '../api'
import { countdown } from '../occasion'
import type { Theme } from '../themes'
import Banner from './Banner'
import GiftCard, { type SharedGift } from './GiftCard'
import NotFound from './NotFound'
import useGiftView from './useGiftView'
import usePageTheme from './usePageTheme'

/** When hidden, the gifts come without what is left or what was bought here. */
type List = { title: string; theme?: Theme; date?: string | null; archived: boolean; hidden?: boolean; gifts: SharedGift[] }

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
  // The admin asked to see purchases. Gone on leaving or reloading the page.
  const [reveal, setReveal] = useState(false)
  const query = reveal ? '?reveal=1' : ''

  // Every fetch and purchase takes a number, and only the latest one's reply counts.
  const latest = useRef(0)
  // Set while there is a list to keep up to date.
  const loaded = useRef(false)
  // Set while a purchase or a retry is in flight, which a refresh must not overtake.
  const busy = useRef(false)

  const showList = useCallback((next: List) => {
    loaded.current = true
    setList(next)
  }, [])

  /** True when the list on screen is now the latest. A quiet load reports no failure. */
  const load = useCallback(
    async (quiet = false) => {
      const turn = ++latest.current
      try {
        const next = await api<List>(`${path}${query}`)
        if (turn !== latest.current) return false
        showList(next)
        // Cleared only on success, so the buttons stay off while a retry is in flight.
        setLoadFailed(false)
        return true
      } catch (error) {
        if (turn !== latest.current) return false
        if (isStatus(error, 404)) {
          loaded.current = false
          setMissing(true)
        } else if (!quiet) setLoadFailed(true)
        return false
      }
    },
    [path, query, showList],
  )

  useEffect(() => {
    void load()
  }, [load])

  // People often leave the page open while shopping, so catch up when they return.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible' || !loaded.current || busy.current) return
      void load(true)
    }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [load])

  // For list links the server has set this already, so the colors are right while loading.
  const theme = list?.theme ?? (document.documentElement.dataset.theme as Theme | undefined)

  usePageTheme(missing ? undefined : list?.theme)

  // The not-available page has its own colors, and the server's may still be on the page.
  useEffect(() => {
    if (missing) delete document.documentElement.dataset.theme
  }, [missing])

  async function retry() {
    busy.current = true
    setRetrying(true)
    await load()
    setRetrying(false)
    busy.current = false
  }

  async function change(gift: SharedGift, mine: number) {
    busy.current = true
    setPending(true)
    setStale(false)
    setSaveFailed(false)
    const turn = ++latest.current
    try {
      const next = await api<List>(`${path}/gifts/${gift.id}${query}`, { mine, was: gift.mine })
      if (turn === latest.current) showList(next)
    } catch (error) {
      // Reload whatever went wrong: the change may have been saved, and a 404 can
      // mean only this gift is gone rather than the whole link.
      const reloaded = await load()
      if (isStatus(error, 409) || isStatus(error, 404)) setStale(reloaded)
      else setSaveFailed(true)
    }
    setPending(false)
    busy.current = false
  }

  const { controls, shown } = useGiftView(list?.gifts ?? [])

  if (missing) return <NotFound />

  // Saying whose wish each gift is tells nothing when they are all one person's.
  const mixed = new Set(list?.gifts.map((gift) => gift.wishedBy)).size > 1

  const ideas = list?.gifts.filter((gift) => !gift.removed).length ?? 0
  const summary =
    ideas > 0 &&
    `${ideas} gift idea${ideas === 1 ? '' : 's'}.${list?.archived || list?.hidden ? '' : ' Mark what you buy so nobody doubles up.'}`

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
      <Banner title={list?.title ?? 'Wishlist'} theme={theme} countdown={list?.archived ? null : countdown(list?.date)}>
        {summary}
      </Banner>
      <main className="page">
        {!list && loadError}
        {!list && !loadFailed && <p className="notice">Loading...</p>}
        {list && (
          <>
            {list.archived && <p className="notice">This list is closed</p>}
            {list.hidden && (
              <div className="notice">
                <p>Purchases are hidden, as this is the admin's browser.</p>
                <button type="button" disabled={reveal && !loadFailed} onClick={() => setReveal(true)}>
                  Show purchases
                </button>
              </div>
            )}
            {list.gifts.length === 0 && <p className="notice">No gifts on this list yet.</p>}
            {controls}
            {shown.map((gift) => (
              <GiftCard
                key={gift.id}
                // Hidden gifts are drawn view only, so these stand-ins show nothing.
                gift={list.hidden && !gift.removed ? { ...gift, left: gift.wanted, mine: 0 } : gift}
                viewOnly={list.hidden}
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
            <p className="back">
              <Link className="store" to="/">
                All lists
              </Link>
            </p>
          </>
        )}
      </main>
    </>
  )
}
