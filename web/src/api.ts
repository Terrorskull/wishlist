export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const TIMEOUT_MS = 15_000

/** For a save that failed without saying whether anything changed. */
export const NOT_SAVED = 'That may not have saved. Check the list before trying again.'

/**
 * Calls the API under /api: GET without a body, POST with one (pass {} when there
 * is nothing to send). Any failure throws ApiError; status 0 means no answer.
 */
export async function api<T>(path: string, body?: object, timeoutMs = TIMEOUT_MS): Promise<T> {
  const init: RequestInit = {
    signal: AbortSignal.timeout(timeoutMs),
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }

  let response: Response
  try {
    response = await fetch(`/api${path}`, init)
  } catch {
    throw new ApiError(0, 'Could not reach the server')
  }

  const data: unknown = await response.json().catch(() => undefined)
  if (!response.ok || data === undefined) {
    const error = (data as { error?: unknown } | undefined)?.error
    throw new ApiError(response.status, typeof error === 'string' ? error : 'Request failed')
  }

  return data as T
}
