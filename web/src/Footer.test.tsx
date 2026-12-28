import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import Footer from './Footer'

afterEach(cleanup)

test('shows the version', () => {
  render(<Footer />)
  expect(screen.getByText(/^v/).textContent).toMatch(/^v\d+\.\d+\.\d+$/)
})

test('links to the source in a new tab', () => {
  render(<Footer />)
  const link = screen.getByRole('link', { name: 'Source on GitHub' })
  expect(link.getAttribute('href')).toBe('https://github.com/Terrorskull/wishlist')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
})
