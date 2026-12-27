import { useId, useState } from 'react'
import { priorityLabel } from '../priority'

type GiftDetails = {
  id: number
  name: string
  wishedBy: string
  priority: number
  url: string | null
  priceCents: number | null
  imageUrl: string | null
  notes: string | null
  mine: number
}

/** A removed gift is only sent to those who bought it, without counts. */
export type SharedGift = GiftDetails &
  ({ removed: false; wanted: number; left: number } | { removed: true })

/** Above this many wanted, the bars would be too small to read. */
const MAX_BARS = 10

const price = (cents: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)

type Props = {
  gift: SharedGift
  showWishedBy: boolean
  closed: boolean
  disabled: boolean
  onChange: (mine: number) => void
}

export default function GiftCard({ gift, showWishedBy, closed, disabled, onChange }: Props) {
  const nameId = useId()
  const [brokenImage, setBrokenImage] = useState<string | null>(null)

  const allBought = !gift.removed && gift.left === 0
  const canBuy = !closed && !gift.removed && gift.left > 0
  const canUndo = !closed && gift.mine > 0

  return (
    <article className={allBought && gift.mine === 0 ? 'item done' : 'item'} aria-labelledby={nameId}>
      {gift.imageUrl && gift.imageUrl !== brokenImage ? (
        <img
          className="pic"
          src={gift.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setBrokenImage(gift.imageUrl)}
        />
      ) : (
        <div className="pic" aria-hidden="true">
          🎁
        </div>
      )}

      <div className="body">
        <h2 id={nameId}>{gift.name}</h2>
        {showWishedBy && <p className="meta">Wished by {gift.wishedBy}</p>}
        {!gift.removed && <p className="meta">{priorityLabel(gift.priority)}</p>}
        {gift.priceCents !== null && <p className="meta">{price(gift.priceCents)}</p>}
        {gift.notes && <p className="meta notes">{gift.notes}</p>}
        {gift.url && (
          <a className="store" href={gift.url} target="_blank" rel="noopener noreferrer">
            View at store
          </a>
        )}
        {!gift.removed && (
          <div className="count">
            {gift.wanted <= MAX_BARS && (
              <span className="pips" aria-hidden="true">
                {Array.from({ length: gift.wanted }, (_, i) => (
                  <span key={i} className={i < gift.wanted - gift.left ? 'pip on' : 'pip'} />
                ))}
              </span>
            )}
            <span className="meta">
              {allBought
                ? 'all bought'
                : gift.wanted > 1
                  ? `${gift.wanted} wanted, ${gift.left} left`
                  : '1 wanted'}
            </span>
          </div>
        )}
        {gift.mine > 0 && (
          <p className="mine">{gift.removed ? 'you bought this' : `You bought ${gift.mine}`}</p>
        )}
      </div>

      {(canBuy || canUndo) && (
        <div className="side">
          {canBuy && (
            <button
              type="button"
              disabled={disabled}
              aria-label={`Bought ${gift.name}`}
              onClick={() => onChange(gift.mine + 1)}
            >
              Bought
            </button>
          )}
          {canUndo && (
            <button
              type="button"
              className="undo"
              disabled={disabled}
              aria-label={`Undo ${gift.name}`}
              onClick={() => onChange(gift.mine - 1)}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </article>
  )
}
