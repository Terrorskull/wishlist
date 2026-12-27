/** Highest first, as they are offered and listed. */
export const PRIORITIES = [
  { value: 5, name: 'Highest' },
  { value: 4, name: 'High' },
  { value: 3, name: 'Medium' },
  { value: 2, name: 'Low' },
  { value: 1, name: 'Lowest' },
]

export const DEFAULT_PRIORITY = 3

export const priorityLabel = (priority: number) =>
  `${PRIORITIES.find((p) => p.value === priority)?.name} priority`
