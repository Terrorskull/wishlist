/** Whole days from the visitor's own today to a YYYY-MM-DD date. Negative once it has passed. */
function daysUntil(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  const now = new Date()
  // Both as UTC midnights, so a clock change never makes a day 23 or 25 hours.
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return (Date.UTC(year, month - 1, day) - today) / 86_400_000
}

/** What a list page says about its date, or null with no date or once it has passed. */
export function countdown(date?: string | null) {
  if (!date) return null
  const days = daysUntil(date)
  if (days < 0) return null
  if (days === 0) return 'Today'
  return `${days} day${days === 1 ? '' : 's'} to go`
}

export const datePassed = (date: string | null) => date !== null && daysUntil(date) < 0
