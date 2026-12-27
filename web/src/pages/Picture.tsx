import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/** A gift's thumbnail, which opens the whole picture over the page. */
export default function Picture({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const thumbnail = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const usable = src !== null && src !== broken
  const showing = open && usable

  useEffect(() => {
    if (!showing) return
    dialog.current?.showModal()
    // A modal dialog does not stop the page behind it from scrolling.
    const page = document.documentElement
    page.style.overflow = 'hidden'
    return () => {
      page.style.overflow = ''
    }
  }, [showing])

  if (!usable) {
    return (
      <div className="pic" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <rect x="24" y="46" width="52" height="34" rx="3" fill="#cc0000" />
          <rect x="20" y="36" width="60" height="13" rx="3" fill="#ff3b3b" />
          <rect x="45" y="36" width="10" height="44" fill="#fff" />
          <path
            d="M50 36C43 20 27 22 30 30c2 6 12 7 20 6zM50 36c7-16 23-14 20-6-2 6-12 7-20 6z"
            fill="none"
            stroke="#ff3b3b"
            strokeWidth="4"
          />
        </svg>
      </div>
    )
  }

  const close = () => dialog.current?.close()

  return (
    <>
      <button
        type="button"
        ref={thumbnail}
        className="pic thumb"
        aria-label={`View larger picture of ${name}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
      </button>
      {/* Outside the row, so that a finished row's dimming leaves the picture alone. */}
      {showing &&
        createPortal(
          <dialog
            ref={dialog}
            className="viewer"
            aria-label={`Picture of ${name}`}
            // The dialog fills the screen, so anywhere but the picture is outside it.
            onClick={(event) => {
              if (!(event.target instanceof HTMLImageElement)) close()
            }}
            // Escape closes the dialog without a click.
            onClose={() => {
              setOpen(false)
              thumbnail.current?.focus()
            }}
          >
            <button type="button" className="undo">
              Close
            </button>
            <img src={src} alt={name} referrerPolicy="no-referrer" onError={() => setBroken(src)} />
          </dialog>,
          document.body,
        )}
    </>
  )
}
