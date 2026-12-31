import { useId } from 'react'
import { priorityLabel } from '../priority'
import Picture from './Picture'

type GiftDetails = {
  id: number
  name: string
  wishedBy: string
  priority: number
  url: string | null
  secondUrl?: string | null
  priceCents: number | null
  imageUrl: string | null
  notes: string | null
  tags?: string[]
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

/** The store's domain, so people know where the link goes. */
const storeName = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '') || 'store'
  } catch {
    return 'store'
  }
}

type Props = {
  gift: SharedGift
  showWishedBy: boolean
  closed?: boolean
  disabled?: boolean
  onChange?: (mine: number) => void
  /** On the public pages: no buttons, and nothing about what is left. */
  viewOnly?: boolean
}

export default function GiftCard(props: Props) {
  const { gift, showWishedBy, disabled, viewOnly, onChange = () => {} } = props
  const closed = props.closed || viewOnly
  const nameId = useId()

  const allBought = !gift.removed && gift.left === 0
  const canBuy = !closed && !gift.removed && gift.left > 0
  const canUndo = !closed && gift.mine > 0

  // Buying and undoing must not move anything, so a card that can change keeps room
  // for the line and the buttons it does not show yet. With one wanted, Bought and
  // Undo take turns in one place. With more, each has its own.
  const canChange = !closed && !gift.removed && (gift.left > 0 || gift.mine > 0)
  const spare = canChange && gift.wanted > 1 && <span className="slot" />

  return (
    <article
      className={allBought && gift.mine === 0 ? 'item gift done' : 'item gift'}
      data-priority={gift.removed ? undefined : gift.priority}
      aria-labelledby={nameId}
    >
      <Picture src={gift.imageUrl} name={gift.name} />

      <div className="body">
        <h2 id={nameId}>{gift.name}</h2>
        {gift.tags && gift.tags.length > 0 && (
          <ul className="tags" aria-label="Tags">
            {gift.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
        {showWishedBy && <p className="meta">Wished by {gift.wishedBy}</p>}
        {gift.notes && <p className="meta notes">{gift.notes}</p>}
        {(gift.url || gift.secondUrl) && (
          <div className="stores">
            {[gift.url, gift.secondUrl].map(
              (url, i) =>
                url && (
                  <a key={i} className="store" href={url} target="_blank" rel="noopener noreferrer">
                    View at {storeName(url)}
                  </a>
                ),
            )}
          </div>
        )}
        {!gift.removed && (
          <div className="count">
            {!viewOnly && gift.wanted <= MAX_BARS && (
              <span className="pips" aria-hidden="true">
                {Array.from({ length: gift.wanted }, (_, i) => (
                  <span key={i} className={i < gift.wanted - gift.left ? 'pip on' : 'pip'} />
                ))}
              </span>
            )}
            <span className="meta">
              {viewOnly
                ? `${gift.wanted} wanted`
                : allBought
                ? 'all bought'
                : gift.wanted > 1
                  ? `${gift.wanted} wanted, ${gift.left} left`
                  : '1 wanted'}
            </span>
          </div>
        )}
        {(gift.mine > 0 || canChange) && (
          <p className="mine">
            {gift.mine === 0 ? '\u00a0' : gift.removed ? 'you bought this' : `You bought ${gift.mine}`}
          </p>
        )}
      </div>

      {(!gift.removed || gift.priceCents !== null || canUndo) && (
        <div className="side">
          {!gift.removed && <p className="priority">{priorityLabel(gift.priority)}</p>}
          {(canBuy || canUndo || spare) && (
            <div className="buttons">
              {canBuy ? (
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Bought ${gift.name}`}
                  onClick={() => onChange(gift.mine + 1)}
                >
                  Bought
                </button>
              ) : (
                spare
              )}
              {canUndo ? (
                <button
                  type="button"
                  className="undo"
                  disabled={disabled}
                  aria-label={`Undo ${gift.name}`}
                  onClick={() => onChange(gift.mine - 1)}
                >
                  Undo
                </button>
              ) : (
                spare
              )}
            </div>
          )}
          {gift.priceCents !== null && <p className="meta price">{price(gift.priceCents)}</p>}
        </div>
      )}
    </article>
  )
}
