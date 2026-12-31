import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import Home from './Home'
import PublicList from './PublicList'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const summary = { id: 3, title: 'All year', theme: 'birthday', wishers: ['Tim', 'Sam'] }
const gift = {
  id: 1, name: 'Kite', wishedBy: 'Tim', url: 'https://shop.example/kite', priceCents: 1250,
  imageUrl: null, notes: 'Red', priority: 3, wanted: 2,
}

function show(path: string, reply: object, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(reply), { status })))
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/lists/:id" element={<PublicList />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('the front page links to each public list and says whose wishes it holds', async () => {
  show('/', [summary])
  const link = await screen.findByRole('link', { name: /All year/ })
  expect(link.getAttribute('href')).toBe('/lists/3')
  expect(link.textContent).toContain('Wishes of Tim and Sam')
})

test('each front page card carries its list\'s theme and art', async () => {
  show('/', [
    { ...summary, id: 4, title: 'Winter', theme: 'snow' },
    { ...summary, id: 5, title: 'Evening', theme: 'lights' },
  ])
  for (const [name, theme] of [['Winter', 'snow'], ['Evening', 'lights']]) {
    const link = await screen.findByRole('link', { name: new RegExp(name) })
    expect(link.dataset.theme).toBe(theme)
    expect(link.querySelector('svg')).toBeTruthy()
  }
  expect(document.documentElement.dataset.theme).toBeUndefined()
})

test('the front page says when there is nothing to show', async () => {
  show('/', [])
  expect(await screen.findByText('No public lists right now.')).toBeTruthy()
})

test('a public list shows its gifts with nothing to buy or undo', async () => {
  show('/lists/3', { ...summary, gifts: [gift] })
  await screen.findByRole('article', { name: 'Kite' })
  expect(screen.getByText('2 wanted')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Bought|Undo/ })).toBeNull()
  expect(screen.queryByText(/left|bought [0-9]/)).toBeNull()
  expect(screen.getByRole('link', { name: 'View at shop.example' })).toBeTruthy()
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('birthday'))
})

test('a list that is not public is not available', async () => {
  show('/lists/9', { error: 'Not found' }, 404)
  expect(await screen.findByText('This link is not available')).toBeTruthy()
  expect(screen.getByText('Ask whoever sent it for a new one.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'See the public lists' }).getAttribute('href')).toBe('/')
})

test('a public list can be sorted and narrowed by price', async () => {
  show('/lists/3', { ...summary, gifts: [{ ...gift, id: 2, name: 'Telescope', priceCents: 30000 }, gift] })
  await screen.findByRole('article', { name: 'Kite' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), { target: { value: 'name' } })
  const names = screen.getAllByRole('article').map((card) => card.querySelector('h2')?.textContent)
  expect(names).toEqual(['Kite', 'Telescope'])
  fireEvent.click(screen.getByRole('button', { name: 'Under $100' }))
  expect(screen.queryByRole('article', { name: 'Telescope' })).toBeNull()
})

test('a public card shows its tags', async () => {
  show('/lists/3', { ...summary, gifts: [{ ...gift, tags: ['Bass'] }] })
  const card = await screen.findByRole('article', { name: 'Kite' })
  expect(card.querySelector('[aria-label="Tags"]')?.textContent).toBe('Bass')
})

test('a public list counts down to its date', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 11, 13, 12))
  show('/lists/3', { ...summary, date: '2027-12-25', gifts: [gift] })
  expect(await screen.findByText('12 days to go')).toBeTruthy()
  vi.useRealTimers()
})
