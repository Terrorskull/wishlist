import { useState } from 'react'

/** A button rather than a link, so the admin does not open a list, and see purchases, by accident. */
export default function CopyLink({ token, title }: { token: string; title: string }) {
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
      <button type="button" className="undo" aria-label={`Copy link for ${title}`} onClick={() => void copy()}>
        Copy link
      </button>
      {result === 'copied' && (
        <p className="meta" role="status">
          Link copied.
        </p>
      )}
      {result === 'failed' && <p role="alert">Could not copy. Copy this address by hand: {address}</p>}
    </div>
  )
}
