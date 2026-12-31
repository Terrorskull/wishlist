import { useContext, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { Gift } from './Gifts'
import { fromCents } from './money'
import { SessionContext } from './session'

/** The server may try a store twice. */
const CHECK_TIMEOUT_MS = 20_000

type Result = { status: 'changed' | 'same' | 'unchecked'; oldCents: number | null; priceCents: number | null }

export type Report = {
  running: boolean
  total: number
  /** How many gifts have an answer. */
  done: number
  changed: { id: number; name: string; oldCents: number | null; priceCents: number | null }[]
  same: number
  unchecked: string[]
}

/** Checks one gift at a time, as each may take the store a while to answer. */
export function usePriceCheck() {
  const { loggedOut } = useContext(SessionContext)
  const [report, setReport] = useState<Report | null>(null)
  const stopped = useRef(false)
  // Leaving the page stops the check too.
  useEffect(() => {
    stopped.current = false
    return () => {
      stopped.current = true
    }
  }, [])

  async function run(gifts: Gift[]) {
    stopped.current = false
    let next: Report = { running: true, total: gifts.length, done: 0, changed: [], same: 0, unchecked: [] }
    setReport(next)
    for (const { id, name } of gifts) {
      if (stopped.current) break
      let result: Result | null = null
      try {
        result = await api<Result>(`/admin/gifts/${id}/price`, {}, CHECK_TIMEOUT_MS)
      } catch (failure) {
        if (loggedOut(failure)) return
      }
      next = {
        ...next,
        done: next.done + 1,
        changed: result?.status === 'changed' ? [...next.changed, { id, name, ...result }] : next.changed,
        same: next.same + (result?.status === 'same' ? 1 : 0),
        unchecked: !result || result.status === 'unchecked' ? [...next.unchecked, name] : next.unchecked,
      }
      setReport(next)
    }
    setReport({ ...next, running: false })
  }

  return {
    report,
    run,
    stop: () => {
      stopped.current = true
    },
    close: () => setReport(null),
  }
}

const price = (cents: number | null) => (cents === null ? 'no price' : `$${fromCents(cents)}`)

type Props = { report: Report | null; stop: () => void; close: () => void }

export default function PriceReport({ report, stop, close }: Props) {
  if (!report) return null
  const { running, total, done, changed, same, unchecked } = report

  return (
    <section className="notice price-report" aria-label="Price check">
      <p role="status">
        {running
          ? `Checking price ${Math.min(done + 1, total)} of ${total}...`
          : done < total
            ? `Stopped after ${done} of ${total}.`
            : changed.length === 0
              ? 'No prices changed.'
              : 'These prices were updated:'}
      </p>
      {changed.length > 0 && (
        <ul>
          {changed.map((gift) => (
            <li key={gift.id}>
              {gift.name}: {price(gift.oldCents)} → {price(gift.priceCents)}
            </li>
          ))}
        </ul>
      )}
      {!running && same > 0 && <p>{same === 1 ? '1 price is the same.' : `${same} prices are the same.`}</p>}
      {!running && unchecked.length > 0 && <p className="meta">Could not check: {unchecked.join(', ')}</p>}
      <button type="button" className="undo" onClick={running ? stop : close}>
        {running ? 'Stop' : 'Close'}
      </button>
    </section>
  )
}
