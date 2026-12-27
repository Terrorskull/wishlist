import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, Navigate, Outlet, Route } from 'react-router'
import { ApiError, api } from '../api'
import Gifts from './Gifts'
import ListDetail from './ListDetail'
import Lists from './Lists'
import Login from './Login'
import People from './People'
import { SessionContext } from './session'

type State = 'checking' | 'unreachable' | 'out' | 'in' | 'expired'

function AdminLayout() {
  const [state, setState] = useState<State>('checking')
  const [logoutFailed, setLogoutFailed] = useState(false)

  const check = useCallback(async () => {
    setState('checking')
    try {
      const { admin } = await api<{ admin: boolean }>('/admin/session')
      setState(admin ? 'in' : 'out')
    } catch {
      setState('unreachable')
    }
  }, [])

  useEffect(() => {
    void check()
  }, [check])

  const loggedOut = useCallback((error: unknown) => {
    if (!(error instanceof ApiError) || error.status !== 401) return false
    setState('expired')
    return true
  }, [])

  const session = useMemo(() => ({ expired: state === 'expired', loggedOut }), [state, loggedOut])

  async function logOut() {
    setLogoutFailed(false)
    try {
      await api('/admin/logout', {})
      setState('out')
    } catch {
      setLogoutFailed(true)
    }
  }

  return (
    <SessionContext value={session}>
      <header className="bar">Wishlist</header>
      <main className="page">
        {state === 'checking' && <p className="notice">Loading...</p>}
        {state === 'unreachable' && (
          <div className="notice" role="alert">
            <p>Could not reach the server.</p>
            <button type="button" onClick={() => void check()}>
              Try again
            </button>
          </div>
        )}
        {(state === 'out' || state === 'expired') && <Login onLogin={() => setState('in')} />}
        {(state === 'in' || state === 'expired') && (
          <div hidden={state === 'expired'}>
            <nav className="nav">
              <NavLink to="/admin/lists">Lists</NavLink>
              <NavLink to="/admin/gifts">Gifts</NavLink>
              <NavLink to="/admin/people">People</NavLink>
              <button type="button" className="undo" onClick={() => void logOut()}>
                Log out
              </button>
            </nav>
            {logoutFailed && (
              <p className="notice" role="alert">
                Could not log out. Please try again.
              </p>
            )}
            <Outlet />
          </div>
        )}
      </main>
    </SessionContext>
  )
}

export const adminRoutes = (
  <Route path="/admin" element={<AdminLayout />}>
    <Route index element={<Navigate to="gifts" replace />} />
    <Route path="gifts" element={<Gifts />} />
    <Route path="people" element={<People />} />
    <Route path="lists" element={<Lists />} />
    <Route path="lists/:id" element={<ListDetail />} />
  </Route>
)
