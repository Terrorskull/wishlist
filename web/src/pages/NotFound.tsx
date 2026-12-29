import { Link } from 'react-router'
import Banner from './Banner'

export default function NotFound() {
  return (
    <>
      <Banner title="This link is not available" />
      <main className="page">
        <p className="notice">
          Ask whoever sent it for a new one.
          <br />
          <Link className="store" to="/">
            See the public lists
          </Link>
        </p>
      </main>
    </>
  )
}
