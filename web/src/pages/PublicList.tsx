import { useCallback } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, api } from '../api'
import { countdown } from '../occasion'
import { useLoad } from '../admin/useLoad'
import Banner from './Banner'
import GiftCard, { type SharedGift } from './GiftCard'
import { type PublicSummary, wishesOf } from './Home'
import NotFound from './NotFound'
import useGiftView from './useGiftView'
import usePageTheme from './usePageTheme'

type PublicGift = Omit<SharedGift, 'mine' | 'removed'> & { wanted: number }
type List = PublicSummary & { date?: string | null; gifts: PublicGift[] }

export default function PublicList() {
  const { id = '' } = useParams()
  return <ListPage key={id} id={id} />
}

function ListPage({ id }: { id: string }) {
  const fetchList = useCallback(async () => {
    try {
      return await api<List>(`/public/lists/${encodeURIComponent(id)}`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return 'missing' as const
      throw error
    }
  }, [id])
  const { data, failed, loading, load } = useLoad(fetchList)
  const list = data === 'missing' ? null : data

  usePageTheme(list?.theme)
  const { controls, shown } = useGiftView(list?.gifts ?? [])

  if (data === 'missing') return <NotFound />

  const mixed = (list?.wishers.length ?? 0) > 1

  return (
    <>
      <Banner title={list?.title ?? 'Wishlist'} theme={list?.theme} countdown={countdown(list?.date)}>
        {list && wishesOf(list.wishers)}
      </Banner>
      <main className="page">
        <p className="back">
          <Link className="store" to="/">
            All lists
          </Link>
        </p>
        {!list && !failed && <p className="notice">Loading...</p>}
        {!list && failed && (
          <div className="notice" role="alert">
            <p>Could not load this list.</p>
            <button type="button" disabled={loading} onClick={() => void load()}>
              Try again
            </button>
          </div>
        )}
        {list && <p className="notice">Buying something? Ask for the private link first, so nobody doubles up.</p>}
        {list?.gifts.length === 0 && <p className="notice">No gifts on this list yet.</p>}
        {controls}
        {shown.map((gift) => (
          // The card is shaped for a private list. These stand-ins show nothing when view only.
          <GiftCard key={gift.id} gift={{ ...gift, removed: false, left: gift.wanted, mine: 0 }} showWishedBy={mixed} viewOnly />
        ))}
      </main>
    </>
  )
}
