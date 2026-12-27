import { useState } from 'react'

/** Copies or opens a list's private link. Opening it shows what has been bought. */
type Props = {
  token: string
  title: string
  /** While a change is on its way, or the page may be out of date, the link could be a dead one. */
  disabled: boolean
}

export default function CopyLink({ token, title, disabled }: Props) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)
  const address = `${location.origin}/l/${token}`

  async function copy() {
    setResult(null)
    try {
      await navigator.clipboard.writeText(address)
      setResult('copied')
    } catch {
      setResult('failed')
    }
  }

  return (
    <div className="copy">
      {/* No address while the page may be out of date, so a dead link is not followed. */}
      <a
        className="open"
        href={disabled ? undefined : `/l/${token}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${title}`}
      >
        Open
      </a>
      <button
        type="button"
        className="undo"
        aria-label={`Copy link for ${title}`}
        disabled={disabled}
        onClick={() => void copy()}
      >
        Copy link
      </button>
      {!disabled && result === 'copied' && (
        <p className="meta" role="status">
          Link copied.
        </p>
      )}
      {!disabled && result === 'failed' && <p role="alert">Could not copy. Copy this address by hand: {address}</p>}
    </div>
  )
}
