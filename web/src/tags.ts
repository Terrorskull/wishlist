/** Every tag on these gifts, once each, in name order. */
export const tagsOf = (gifts: { tags?: string[] }[]) =>
  [...new Set(gifts.flatMap((gift) => gift.tags ?? []))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }),
  )
