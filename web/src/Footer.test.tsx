import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test } from 'vitest'
import Footer from './Footer'

afterEach(cleanup)

const show = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Footer />
    </MemoryRouter>,
  )

test('shows the version', () => {
  show()
  expect(screen.getByText(/^v/).textContent).toMatch(/^v\d+\.\d+\.\d+$/)
})

test('links to the source in a new tab', () => {
  show()
  const link = screen.getByRole('link', { name: 'Source on GitHub' })
  expect(link.getAttribute('href')).toBe('https://github.com/Terrorskull/wishlist')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
})

test.each(['/', '/lists/1', '/l/abc123', '/nowhere'])('links to the admin area from %s', (path) => {
  show(path)
  expect(screen.getByRole('link', { name: 'Admin' }).getAttribute('href')).toBe('/admin')
})

test.each(['/admin', '/admin/gifts', '/admin/lists/3'])('has no admin link on %s', (path) => {
  show(path)
  expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull()
})
