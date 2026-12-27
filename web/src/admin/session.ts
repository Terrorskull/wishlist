import { createContext } from 'react'
import { ApiError } from '../api'

export const NOT_SAVED = 'That may not have saved. Check the list before trying again.'

type Session = {
  /** The login ran out: the screens stay as they are, hidden, until the admin logs in again. */
  expired: boolean
  /** True when the error means the login ran out, and the login form is now showing. */
  loggedOut: (error: unknown) => boolean
}

export const SessionContext = createContext<Session>({ expired: false, loggedOut: () => false })

/** What to say after a save failed. Only a refusal (422, 404) is sure to have changed nothing. */
export function saveError(error: unknown): string {
  if (error instanceof ApiError && (error.status === 422 || error.status === 404)) return error.message
  return NOT_SAVED
}
