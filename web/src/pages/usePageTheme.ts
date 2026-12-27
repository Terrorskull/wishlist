import { useEffect } from 'react'
import type { Theme } from '../themes'

/** The colors are put on the page itself, so they reach the space around a list. */
export default function usePageTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return
    document.documentElement.dataset.theme = theme
    return () => {
      delete document.documentElement.dataset.theme
    }
  }, [theme])
}
