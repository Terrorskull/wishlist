import { Link } from 'react-router'
import { api } from '../api'
import { useLoad } from '../admin/useLoad'
import type { Theme } from '../themes'
import Banner, { ThemeArt } from './Banner'

export type PublicSummary = { id: number; title: string; theme: Theme; wishers: string[] }

export const wishesOf = (names: string[]) =>
  names.length > 0 && `Wishes of ${new Intl.ListFormat('en-US').format(names)}`

const load = () => api<PublicSummary[]>('/public/lists')

export default function Home() {
  const { data, failed, loading, load: retry } = useLoad(load)

  return (
    <>
      <Banner title="Wishlists">{data && data.length > 0 && 'Gift ideas, all year round.'}</Banner>
      <main className="page">
        {!data && !failed && <p className="notice">Loading...</p>}
        {!data && failed && (
          <div className="notice" role="alert">
            <p>Could not load the lists.</p>
            <button type="button" disabled={loading} onClick={() => void retry()}>
              Try again
            </button>
          </div>
        )}
        {data?.length === 0 && <p className="notice">No public lists right now.</p>}
        {data?.map((list) => (
          <Link key={list.id} className="public-list" data-theme={list.theme} to={`/lists/${list.id}`}>
            <div className="art">
              <ThemeArt theme={list.theme} />
            </div>
            <div className="about">
              <h2>{list.title}</h2>
              <p className="meta">{wishesOf(list.wishers)}</p>
            </div>
          </Link>
        ))}
      </main>
    </>
  )
}
