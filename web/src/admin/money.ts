/** Dollars as typed ("19.99", "$1,299") to cents, or null when empty or not an amount. */
export function toCents(input: string): number | null {
  const match = /^\$?(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{1,2}))?$/.exec(input.trim())
  if (!match) return null
  const [, dollars, cents = ''] = match
  if (!dollars && !cents) return null
  return Number(dollars.replace(/,/g, '')) * 100 + Number(cents.padEnd(2, '0'))
}

export function fromCents(cents: number | null): string {
  return cents === null ? '' : (cents / 100).toFixed(2)
}
