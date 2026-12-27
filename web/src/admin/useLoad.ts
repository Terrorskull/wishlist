import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { SessionContext } from './session'

/**
 * Loads on showing, when `fetcher` changes and after logging in again.
 * `load` answers true when what it fetched is now showing.
 */
export function useLoad<T>(fetcher: () => Promise<T>) {
  const { expired, loggedOut } = useContext(SessionContext)
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latest.current
    setLoading(true)
    try {
      const result = await fetcher()
      // A slower, older reply must not replace a newer one.
      if (request !== latest.current) return false
      setData(result)
      setFailed(false)
      setLoading(false)
      return true
    } catch (error) {
      if (request !== latest.current) return false
      if (!loggedOut(error)) setFailed(true)
    }
    setLoading(false)
    return false
  }, [fetcher, loggedOut])

  useEffect(() => {
    if (!expired) void load()
  }, [load, expired])

  return { data, failed, loading, load }
}
