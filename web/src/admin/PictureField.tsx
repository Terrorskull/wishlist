import { type ClipboardEvent, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { ApiError, api } from '../api'
import { SessionContext } from './session'

const NO_PICTURE = 'Could not get a picture. Copy the image address from the store page and paste it here.'
const PASTE_LABEL = 'If the link does not show the picture, copy the image and paste it here.'
const BROKEN = 'That picture does not load. Copy the image and paste it below.'
const TOO_LARGE = 'That picture is too large. The limit is 5 MB.'
const UPLOAD_FAILED = 'Could not upload the picture. Please try again.'
const MAX_BYTES = 5 * 1024 * 1024
/** A phone on a slow connection needs longer than usual to send a picture. */
const UPLOAD_TIMEOUT_MS = 60_000
const MAX_SIDE = 800
const JPEG_QUALITY = 0.85

/**
 * Redraws a picture upright, no larger than needed, as a JPEG over white.
 * Gives the original back when the browser cannot do that.
 */
async function redraw(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    try {
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) return file
      // JPEG has no transparency, which would otherwise come out black.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY))
      return jpeg ?? file
    } finally {
      bitmap.close()
    }
  } catch {
    return file
  }
}

const toBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).replace(/^[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

type Props = {
  storeLink: string
  value: string
  onChange: (imageUrl: string) => void
  busy: boolean
  onBusy: (busy: boolean) => void
}

export default function PictureField({ storeLink, value, onChange, busy, onBusy }: Props) {
  const { loggedOut } = useContext(SessionContext)
  const pasteId = useId()
  const [error, setError] = useState('')
  const [broken, setBroken] = useState<string | null>(null)

  /** The request whose reply is still wanted. */
  const latest = useRef(0)

  /** Newer input wins: any reply still on its way is ignored, and nothing waits for it. */
  const supersede = useCallback(() => {
    latest.current++
    setError('')
    onBusy(false)
  }, [onBusy])

  useEffect(supersede, [storeLink, supersede])

  async function fetchPicture(request: () => Promise<{ imageUrl?: unknown }>, explain: (failure: unknown) => string) {
    const sent = ++latest.current
    onBusy(true)
    setError('')
    try {
      const { imageUrl } = await request()
      if (sent !== latest.current) return
      if (typeof imageUrl !== 'string' || !imageUrl) throw new Error('no picture')
      setBroken(null)
      onChange(imageUrl)
    } catch (failure) {
      // A login that ran out matters even when the picture no longer does.
      if (!loggedOut(failure) && sent === latest.current) setError(explain(failure))
      if (sent !== latest.current) return
    }
    onBusy(false)
  }

  const getPicture = () =>
    fetchPicture(
      () => api('/admin/picture', { url: storeLink.trim() }),
      () => NO_PICTURE,
    )

  function paste(event: ClipboardEvent) {
    // Nothing is ever typed or inserted into the paste area itself.
    event.preventDefault()
    const item = Array.from(event.clipboardData.items).find((i) => i.kind === 'file' && i.type.startsWith('image/'))
    const file = item?.getAsFile()
    if (!file || busy) return
    void fetchPicture(
      async () => {
        const picture = await redraw(file)
        // The limit is on what is sent, so a large photo that shrinks is fine.
        if (picture.size > MAX_BYTES) throw new ApiError(422, TOO_LARGE)
        return api('/admin/picture/upload', { data: await toBase64(picture) }, UPLOAD_TIMEOUT_MS)
      },
      (failure) => (failure instanceof ApiError && failure.status === 422 ? failure.message : UPLOAD_FAILED),
    )
  }

  return (
    <>
      <button type="button" className="undo" disabled={busy || !storeLink.trim()} onClick={() => void getPicture()}>
        Get picture
      </button>
      <label>
        Picture address
        {/* Not type="url": an uploaded picture's address starts with /api/. */}
        <input
          inputMode="url"
          value={value}
          onChange={(event) => {
            supersede()
            onChange(event.target.value)
          }}
        />
      </label>
      <p id={pasteId}>{PASTE_LABEL}</p>
      {/* Editable so that phones offer Paste on a long press. */}
      <div
        className="paste"
        role="textbox"
        aria-labelledby={pasteId}
        contentEditable
        suppressContentEditableWarning
        inputMode="none"
        onPaste={paste}
        onBeforeInput={(event) => event.preventDefault()}
        onDrop={(event) => event.preventDefault()}
        onInput={(event) => (event.currentTarget.textContent = '')}
      />
      {busy && <p role="status">Getting the picture...</p>}
      {error && <p role="alert">{error}</p>}
      {value &&
        (value === broken ? (
          <p role="alert">{BROKEN}</p>
        ) : (
          <img
            className="preview"
            src={value}
            alt="Picture preview"
            referrerPolicy="no-referrer"
            onError={() => setBroken(value)}
          />
        ))}
    </>
  )
}
