/** The looks a list can have, as LIST_THEMES in api/src/bootstrap.php. */
export const THEMES = [
  { id: 'lights', label: 'String lights' },
  { id: 'wrap', label: 'Gift wrap' },
  { id: 'snow', label: 'Snowy day' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'fall', label: 'Fall' },
  { id: 'pixel', label: 'Video games' },
  { id: 'bass', label: 'Bass guitar' },
  { id: 'photo', label: 'Photography' },
] as const

export type Theme = (typeof THEMES)[number]['id']
