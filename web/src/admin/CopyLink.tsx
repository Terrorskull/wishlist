import { useState } from 'react'

/** A button rather than a link, so the admin does not open a list, and see purchases, by accident. */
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
