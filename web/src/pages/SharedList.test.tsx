import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import SharedList from './SharedList'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  // jsdom has the dialog element but cannot open or close it.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const gift = (over: object = {}) => ({
  id: 7,
  name: 'Wool socks',
  wishedBy: 'Grandma',
  priority: 3,
  url: 'https://example.com/socks',
  priceCents: 1400,
  imageUrl: null,
  notes: null,
  removed: false,
  wanted: 3,
  left: 2,
  mine: 0,
  ...over,
})

const removedGift = (over: object = {}) => ({
  id: 9,
  name: 'Board game',
  wishedBy: 'Grandma',
  priority: 5,
  url: null,
  priceCents: null,
  imageUrl: null,
  notes: null,
  removed: true,
  mine: 1,
  ...over,
})

const list = (gifts: object[] = [gift()], over: object = {}) => ({
  title: 'Christmas 2027, for Grandma',
  archived: false,
  gifts,
  ...over,
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const show = ({ strict = false } = {}) =>
  render(
    <MemoryRouter initialEntries={['/l/abc123']}>
      <Routes>
        <Route path="/l/:token" element={<SharedList />} />
      </Routes>
    </MemoryRouter>,
    { reactStrictMode: strict },
  )

/** Renders the page with these gifts and waits for it to load. */
async function showList(gifts?: object[], over?: object) {
  fetchMock.mockResolvedValueOnce(json(list(gifts, over)))
  const view = show()
  await screen.findByRole('heading', { level: 1, name: 'Christmas 2027, for Grandma' })
  return view
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })

test('loads the list and shows gift details and counts', async () => {
  await showList([gift({ notes: 'Size 10, please' })])

  expect(fetchMock.mock.calls[0][0]).toBe('/api/list/abc123')
  expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined()
  expect(screen.getByRole('heading', { name: 'Wool socks' })).toBeTruthy()
  expect(screen.getByText('$14')).toBeTruthy()
  expect(screen.getByText('Size 10, please')).toBeTruthy()
  expect(screen.getByText('3 wanted, 2 left')).toBeTruthy()
  expect(button('Bought Wool socks')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
})

test('shows cents only when there are some', async () => {
  await showList([gift({ priceCents: 1999 })])
  expect(screen.getByText('$19.99')).toBeTruthy()
})

test('store links open in a new tab and images send no referrer', async () => {
  const { container } = await showList([gift({ imageUrl: 'https://img.example.com/a.jpg' })])

  const link = screen.getByRole('link', { name: 'View at example.com' })
  expect(link.getAttribute('href')).toBe('https://example.com/socks')
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')

  const image = container.querySelector('img')!
  expect(image.getAttribute('src')).toBe('https://img.example.com/a.jpg')
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')

  fireEvent.error(image)
  expect(container.querySelector('img')).toBeNull()
})

test('a gift without a link or picture shows neither', async () => {
  const { container } = await showList([gift({ url: null, priceCents: null })])
  expect(screen.queryByRole('link', { name: /^View at/ })).toBeNull()
  expect(container.querySelector('img')).toBeNull()
})

test('draws one bar per wanted item and fills the taken ones', async () => {
  const { container } = await showList()
  expect(container.querySelectorAll('.pip')).toHaveLength(3)
  expect(container.querySelectorAll('.pip.on')).toHaveLength(1)
})

test('above 10 wanted shows the text only', async () => {
  const { container } = await showList([gift({ wanted: 11, left: 4 })])
  expect(screen.getByText('11 wanted, 4 left')).toBeTruthy()
  expect(container.querySelectorAll('.pip')).toHaveLength(0)
})

test('shows "all bought" with no buy button when none are left', async () => {
  await showList([gift({ left: 0 })])
  expect(screen.getByText('all bought')).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
})

test('shows what you bought and offers undo', async () => {
  await showList([gift({ mine: 1 })])
  expect(screen.getByText('You bought 1')).toBeTruthy()
  expect(button('Undo Wool socks')).toBeTruthy()
})

test('a removed gift shows "you bought this" and only undo', async () => {
  const { container } = await showList([removedGift()])
  expect(screen.getByText('you bought this')).toBeTruthy()
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Undo'])
  expect(container.querySelectorAll('.pip')).toHaveLength(0)
})

test('an archived list says it is closed and has no buttons', async () => {
  await showList([gift({ mine: 1 }), removedGift()], { archived: true })
  expect(screen.getByText('This list is closed')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^(Bought|Undo)/ })).toBeNull()
})

test('buying posts the new and old counts and shows the result', async () => {
  await showList([gift({ mine: 1 })])
  fetchMock.mockResolvedValueOnce(json(list([gift({ mine: 2, left: 1 })])))

  fireEvent.click(button('Bought Wool socks'))

  await screen.findByText('You bought 2')
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/list/abc123/gifts/7')
  expect(init?.method).toBe('POST')
  expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
  expect(JSON.parse(init?.body as string)).toEqual({ mine: 2, was: 1 })
})

test('undo posts one fewer', async () => {
  await showList([removedGift()])
  fetchMock.mockResolvedValueOnce(json(list([])))

  fireEvent.click(button('Undo Board game'))

  await waitFor(() => expect(screen.queryByText('Board game')).toBeNull())
  expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({ mine: 0, was: 1 })
})

test('buttons are disabled while a change is pending', async () => {
  await showList([gift({ mine: 1 }), gift({ id: 8, name: 'Mug' })])
  let reply!: (response: Response) => void
  fetchMock.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
  const socks = within(screen.getByRole('article', { name: 'Wool socks' }))
  const buy = socks.getByRole<HTMLButtonElement>('button', { name: 'Bought Wool socks' })

  fireEvent.click(buy)
  fireEvent.click(buy)

  // Every button waits, so replies cannot arrive out of order and undo each other.
  expect(screen.getAllByRole<HTMLButtonElement>('button').every((b) => b.disabled)).toBe(true)
  expect(fetchMock).toHaveBeenCalledTimes(2)

  reply(json(list([gift({ mine: 2, left: 1 })])))
  await screen.findByText('You bought 2')
  expect(button('Bought Wool socks').disabled).toBe(false)
})

test('a 409 reloads the list and says someone else updated it', async () => {
  await showList()
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Stale' }, 409))
    .mockResolvedValueOnce(json(list([gift({ left: 0 })])))

  fireEvent.click(button('Bought Wool socks'))

  await screen.findByText('all bought')
  expect(screen.getByRole('status').textContent).toBe('Someone else just updated this. Here is the latest.')
  expect(fetchMock.mock.calls[2][0]).toBe('/api/list/abc123')
})

test('a 409 because the list was archived shows that it is closed', async () => {
  await showList()
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Closed' }, 409))
    .mockResolvedValueOnce(json(list([gift()], { archived: true })))

  fireEvent.click(button('Bought Wool socks'))

  await screen.findByText('This list is closed')
  expect(screen.queryByText(/Someone else/)).toBeNull()
})

test('an unknown link shows the not-available message', async () => {
  fetchMock.mockResolvedValueOnce(json({ error: 'Not found' }, 404))
  show()
  expect(await screen.findByText('This link is not available')).toBeTruthy()
})

test('a link turned off while buying shows the not-available message', async () => {
  await showList()
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Not found' }, 404))
    .mockResolvedValueOnce(json({ error: 'Not found' }, 404))

  fireEvent.click(button('Bought Wool socks'))

  expect(await screen.findByText('This link is not available')).toBeTruthy()
})

test('a failed load can be retried', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('offline'))
  show()
  expect((await screen.findByRole('alert')).textContent).toContain('Could not load this list.')

  fetchMock.mockResolvedValueOnce(json(list()))
  fireEvent.click(button('Try again'))

  expect(await screen.findByRole('heading', { name: 'Wool socks' })).toBeTruthy()
})

test('a failed change keeps the list and says it was not saved', async () => {
  await showList()
  fetchMock
    .mockResolvedValueOnce(new Response('<html>Server error</html>', { status: 500 }))
    .mockResolvedValueOnce(json(list([gift({ left: 1 })])))

  fireEvent.click(button('Bought Wool socks'))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'That may not have saved. Check the list before trying again.',
  )
  expect(screen.getByText('3 wanted, 1 left')).toBeTruthy()
  expect(fetchMock.mock.calls[2][0]).toBe('/api/list/abc123')
  expect(button('Bought Wool socks').disabled).toBe(false)
})

test('markup in names and notes renders as text', async () => {
  const { container } = await showList([gift({ name: "Nana's <b>mug</b> 🎄", notes: '<i>blue</i>' })])
  expect(screen.getByRole('heading', { name: "Nana's <b>mug</b> 🎄" })).toBeTruthy()
  expect(screen.getByText('<i>blue</i>')).toBeTruthy()
  expect(container.querySelector('b, i')).toBeNull()
})

test('a failed reload after a 409 claims nothing and keeps buttons off until a retry works', async () => {
  await showList([gift({ mine: 1 })])
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Stale' }, 409))
    .mockRejectedValueOnce(new TypeError('offline'))

  fireEvent.click(button('Bought Wool socks'))

  expect((await screen.findByRole('alert')).textContent).toContain('Could not load this list.')
  expect(screen.queryByText(/Here is the latest/)).toBeNull()
  expect(button('Bought Wool socks').disabled).toBe(true)
  expect(button('Undo Wool socks').disabled).toBe(true)

  let reply!: (response: Response) => void
  fetchMock.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
  fireEvent.click(button('Try again'))
  expect(button('Bought Wool socks').disabled).toBe(true)

  reply(json(list([gift({ mine: 1, left: 1 })])))
  await screen.findByText('3 wanted, 1 left')
  expect(button('Bought Wool socks').disabled).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('messages come after the gifts, so they never cover the last one', async () => {
  const { container } = await showList()
  const last = container.querySelector('article')!
  const toast = container.querySelector('.toast')!
  expect(last.compareDocumentPosition(toast) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('the status region is there before it has anything to say', async () => {
  await showList()
  const status = screen.getByRole('status')
  expect(status.textContent).toBe('')
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Stale' }, 409))
    .mockResolvedValueOnce(json(list()))

  fireEvent.click(button('Bought Wool socks'))

  await waitFor(() => expect(status.textContent).toMatch(/Here is the latest/))
  expect(screen.getByRole('status')).toBe(status)
})

test('requests give up after 15 seconds', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  await showList()
  fetchMock.mockResolvedValueOnce(json(list()))
  fireEvent.click(button('Bought Wool socks'))
  await waitFor(() => expect(button('Bought Wool socks').disabled).toBe(false))

  expect(timeout.mock.calls).toEqual([[15000], [15000]])
  expect(fetchMock.mock.calls.map(([, init]) => init?.signal)).toEqual(timeout.mock.results.map((r) => r.value))
  timeout.mockRestore()
})

test('"Try again" shows that it is loading and cannot be tapped twice', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('offline'))
  show()
  await screen.findByRole('alert')
  let reply!: (response: Response) => void
  fetchMock.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))

  fireEvent.click(button('Try again'))
  expect(button('Loading...').disabled).toBe(true)
  fireEvent.click(button('Loading...'))
  expect(fetchMock).toHaveBeenCalledTimes(2)

  reply(json({ error: 'Down' }, 500))
  await screen.findByRole('button', { name: 'Try again' })
  expect(button('Try again').disabled).toBe(false)
})

test('each gift says its priority, except one that was removed', async () => {
  await showList([gift({ priority: 5 }), removedGift()])

  expect(screen.getByText('Highest priority')).toBeTruthy()
  expect(screen.getByRole('article', { name: 'Board game' }).textContent).not.toMatch(/priority/i)
})

test('does not say whose wish it is when every gift is for one person', async () => {
  await showList([gift(), removedGift()])

  expect(screen.queryByText(/Wished by/)).toBeNull()
})

test('says whose wish each gift is when they differ', async () => {
  await showList([gift(), gift({ id: 8, name: 'Mug', wishedBy: 'Grandpa' })])

  expect(screen.getByText('Wished by Grandma')).toBeTruthy()
  expect(screen.getByText('Wished by Grandpa')).toBeTruthy()
})

test('a removed gift for someone else counts too', async () => {
  await showList([gift(), removedGift({ wishedBy: 'Grandpa' })])

  expect(screen.getByText('Wished by Grandma')).toBeTruthy()
  expect(screen.getByText('Wished by Grandpa')).toBeTruthy()
})

test('priority sits above the buttons and the price below them', async () => {
  await showList([gift({ mine: 1 })])

  const column = screen.getByText('Medium priority').parentElement!
  expect([...column.children].map((c) => c.textContent)).toEqual(['Medium priority', 'BoughtUndo', '$14'])
})

test('a row with no button still shows priority and price', async () => {
  await showList([gift({ left: 0 })])

  const column = screen.getByText('Medium priority').parentElement!
  expect([...column.children].map((c) => c.textContent)).toEqual(['Medium priority', '$14'])
})

const picture = 'https://img.example.com/a.jpg'
const thumbnail = () => button('View larger picture of Wool socks')

async function openPicture(over: object = {}) {
  await showList([gift({ imageUrl: picture, ...over })])
  thumbnail().focus()
  fireEvent.click(thumbnail())
  return screen.getByRole<HTMLDialogElement>('dialog', { name: 'Picture of Wool socks' })
}

test('the thumbnail opens the full picture in a modal', async () => {
  const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
  const dialog = await openPicture()

  expect(showModal).toHaveBeenCalledOnce()
  const image = dialog.querySelector('img')!
  expect(image.getAttribute('src')).toBe(picture)
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')
  expect(within(dialog).getByRole('button', { name: 'Close' })).toBeTruthy()
})

test.each([
  ['the Close button', (d: HTMLDialogElement) => fireEvent.click(within(d).getByRole('button', { name: 'Close' }))],
  ['a tap outside the picture', (d: HTMLDialogElement) => fireEvent.click(d)],
  // What the browser does on Escape.
  ['Escape', (d: HTMLDialogElement) => act(() => d.close())],
])('%s closes the picture and returns to the thumbnail', async (_, dismiss) => {
  const dialog = await openPicture()
  ;(document.activeElement as HTMLElement).blur()

  dismiss(dialog)

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(thumbnail())
})

test('a tap on the picture itself keeps it open', async () => {
  const dialog = await openPicture()
  fireEvent.click(dialog.querySelector('img')!)
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('the page behind does not scroll while the picture is open', async () => {
  const dialog = await openPicture()
  expect(document.documentElement.style.overflow).toBe('hidden')

  fireEvent.click(dialog)
  expect(document.documentElement.style.overflow).toBe('')
})

test('the picture is outside the row, so a finished row does not dim it', async () => {
  const dialog = await openPicture({ left: 0 })
  expect(dialog.closest('article')).toBeNull()
})

test('a broken picture leaves nothing to tap', async () => {
  const { container } = await showList([gift({ imageUrl: picture })])
  fireEvent.error(container.querySelector('img')!)
  expect(screen.queryByRole('button', { name: /larger picture/ })).toBeNull()
})

test('a picture that fails when enlarged closes the modal', async () => {
  const dialog = await openPicture()

  fireEvent.error(dialog.querySelector('img')!)

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: /larger picture/ })).toBeNull()
  expect(document.documentElement.style.overflow).toBe('')
})

test('each card carries its priority for coloring, except a removed gift', async () => {
  await showList([gift({ priority: 5 }), removedGift()])

  expect(screen.getByRole('article', { name: 'Wool socks' }).dataset.priority).toBe('5')
  expect(screen.getByText('Highest priority').className).toBe('priority')
  const removed = screen.getByRole('article', { name: 'Board game' })
  expect(removed.classList.contains('gift')).toBe(true)
  expect(removed.dataset.priority).toBeUndefined()
})

test('the store link names the site it goes to', async () => {
  await showList([
    gift({ url: 'https://www.amazon.com/dp/B000?ref=x' }),
    gift({ id: 8, url: 'https://store.steampowered.com/app/1' }),
    gift({ id: 9, url: 'not an address' }),
  ])
  expect(screen.getAllByRole('link', { name: /^View at/ }).map((link) => link.textContent)).toEqual([
    'View at amazon.com',
    'View at store.steampowered.com',
    'View at store',
  ])
})

/** The buttons, stand-ins for them and the "You bought" line that a card holds. */
const room = (container: HTMLElement) => [
  container.querySelectorAll('.side button, .side .slot').length,
  container.querySelectorAll('.mine').length,
]

test.each([
  ['one wanted, not bought', { wanted: 1, left: 1, mine: 0 }, 1],
  ['one wanted, bought by you', { wanted: 1, left: 0, mine: 1 }, 1],
  ['several wanted, none bought', { wanted: 3, left: 3, mine: 0 }, 2],
  ['several wanted, some bought by you', { wanted: 3, left: 2, mine: 1 }, 2],
  ['several wanted, all bought by you', { wanted: 3, left: 0, mine: 3 }, 2],
])('a card keeps room for what buying changes: %s', async (_, counts, buttons) => {
  const { container } = await showList([gift(counts)])
  expect(room(container)).toEqual([buttons, 1])
})

test.each([
  ['all bought by others', { wanted: 3, left: 0, mine: 0 }, undefined],
  ['a closed list', {}, { archived: true }],
])('a card that cannot change keeps no room: %s', async (_, counts, over) => {
  const { container } = await showList([gift(counts)], over)
  expect(room(container)).toEqual([0, 0])
})

test.each([
  ['one', [gift()], {}, '1 gift idea. Mark what you buy so nobody doubles up.'],
  ['several', [gift(), gift({ id: 8 }), removedGift()], {}, '2 gift ideas. Mark what you buy so nobody doubles up.'],
  ['a closed list', [gift()], { archived: true }, '1 gift idea.'],
])('the banner says how many gift ideas there are: %s', async (_, gifts, over, text) => {
  await showList(gifts, over)
  expect(screen.getByText(text)).toBeTruthy()
})

test('a gift without a picture, or with a broken one, gets the default picture', async () => {
  const { container } = await showList([
    gift(),
    gift({ id: 8, imageUrl: 'https://img.example.com/a.jpg' }),
  ])
  expect(container.querySelectorAll('.pic svg')).toHaveLength(1)

  fireEvent.error(container.querySelector('img')!)

  expect(container.querySelectorAll('.pic svg')).toHaveLength(2)
})

test('the page takes the theme of its list, and gives it back on leaving', async () => {
  const view = await showList([gift()], { theme: 'birthday' })
  expect(document.documentElement.dataset.theme).toBe('birthday')

  view.unmount()
  expect(document.documentElement.dataset.theme).toBeUndefined()
})

const comeBack = () => fireEvent(document, new Event('visibilitychange'))

/** A reply that arrives when the test says so. */
function held() {
  let resolve!: (response: Response) => void
  fetchMock.mockReturnValueOnce(new Promise<Response>((done) => (resolve = done)))
  // Read without a stream, so that everything it leads to has happened when act returns.
  return (body: unknown, status = 200) =>
    act(async () =>
      resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response),
    )
}

/** A loaded list whose purchase failed, and whose reload after that failed too. */
async function showStuckList() {
  await showList([gift({ mine: 1 })])
  fetchMock
    .mockResolvedValueOnce(json({ error: 'Stale' }, 409))
    .mockRejectedValueOnce(new TypeError('offline'))
  fireEvent.click(button('Bought Wool socks'))
  await screen.findByRole('alert')
}

test('coming back to the page shows the latest counts', async () => {
  await showList()
  fetchMock.mockResolvedValueOnce(json(list([gift({ left: 0 })])))

  comeBack()

  expect(await screen.findByText('all bought')).toBeTruthy()
  expect(fetchMock.mock.calls[1][0]).toBe('/api/list/abc123')
  expect(fetchMock.mock.calls[1][1]?.method).toBeUndefined()
})

test('a hidden page does not refresh', async () => {
  await showList()
  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

  comeBack()

  expect(fetchMock).toHaveBeenCalledTimes(1)
  hidden.mockRestore()
})

test('a refresh that fails changes nothing', async () => {
  await showList()
  fetchMock.mockRejectedValueOnce(new TypeError('offline'))

  comeBack()
  await act(() => new Promise((done) => setTimeout(done)))

  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('3 wanted, 2 left')).toBeTruthy()
  expect(button('Bought Wool socks').disabled).toBe(false)
})

test('no refresh while a purchase is in flight', async () => {
  await showList()
  const bought = held()
  fireEvent.click(button('Bought Wool socks'))

  comeBack()

  expect(fetchMock).toHaveBeenCalledTimes(2)
  await bought(list([gift({ mine: 1, left: 1 })]))

  // And again once it is done.
  fetchMock.mockResolvedValueOnce(json(list([gift({ mine: 1, left: 0 })])))
  comeBack()
  expect(await screen.findByText('all bought')).toBeTruthy()
})

test('a slow refresh does not undo a purchase', async () => {
  await showList()
  const refreshed = held()
  comeBack()

  fetchMock.mockResolvedValueOnce(json(list([gift({ mine: 1, left: 1 })])))
  fireEvent.click(button('Bought Wool socks'))
  await screen.findByText('You bought 1')
  await refreshed(list())

  expect(screen.getByText('You bought 1')).toBeTruthy()
})

test('a slow refresh cannot say a link is gone after a newer reply', async () => {
  await showList()
  const first = held()
  comeBack()
  fetchMock.mockResolvedValueOnce(json(list([gift({ left: 1 })])))
  comeBack()
  await screen.findByText('3 wanted, 1 left')

  await first({ error: 'Not found' }, 404)

  expect(screen.getByRole('heading', { name: 'Wool socks' })).toBeTruthy()
})

test('a link turned off meanwhile shows as not available', async () => {
  await showList(undefined, { theme: 'snow' })
  expect(document.documentElement.dataset.theme).toBe('snow')
  fetchMock.mockResolvedValueOnce(json({ error: 'Not found' }, 404))

  comeBack()

  expect(await screen.findByText('This link is not available')).toBeTruthy()
  await waitFor(() => expect(document.documentElement.dataset.theme).toBeUndefined())
  comeBack()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('a dead link drops the colors the server put on the page', async () => {
  document.documentElement.dataset.theme = 'snow'
  fetchMock.mockResolvedValueOnce(json({ error: 'Not found' }, 404))
  show()

  expect(await screen.findByText('This link is not available')).toBeTruthy()
  await waitFor(() => expect(document.documentElement.dataset.theme).toBeUndefined())
})

test('nothing is refreshed before the list has loaded', async () => {
  const loaded = held()
  show()
  comeBack()
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await loaded({ error: 'Down' }, 500)
  comeBack()

  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(button('Try again').disabled).toBe(false)
})

test('a refresh that works clears a failed reload', async () => {
  await showStuckList()
  fetchMock.mockResolvedValueOnce(json(list([gift({ mine: 1, left: 1 })])))

  comeBack()

  await screen.findByText('3 wanted, 1 left')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(button('Bought Wool socks').disabled).toBe(false)
})

test('a retry overtakes a refresh that started before it', async () => {
  await showStuckList()
  const refreshed = held()
  comeBack()
  const retried = held()
  fireEvent.click(button('Try again'))

  await retried(list([gift({ mine: 1, left: 1 })]))
  await refreshed(list([gift({ mine: 1, left: 0 })]))

  expect(screen.getByText('3 wanted, 1 left')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('no refresh overtakes a retry, so its answer is not lost', async () => {
  await showStuckList()
  const retried = held()
  fireEvent.click(button('Try again'))

  comeBack()
  expect(fetchMock).toHaveBeenCalledTimes(4)
  await retried(list([gift({ mine: 1, left: 1 })]))

  expect(screen.getByText('3 wanted, 1 left')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()

  // Once the retry is over, coming back refreshes again.
  fetchMock.mockResolvedValueOnce(json(list([gift({ mine: 1, left: 0 })])))
  comeBack()
  expect(await screen.findByText('all bought')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(5)
})

test('under StrictMode only the second of the two first loads counts', async () => {
  const first = held()
  const second = held()
  const view = show({ strict: true })

  await second(list())
  await first({ error: 'Not found' }, 404)

  expect(screen.getByRole('heading', { name: 'Wool socks' })).toBeTruthy()

  fetchMock.mockResolvedValueOnce(json(list([gift({ left: 0 })])))
  comeBack()
  expect(await screen.findByText('all bought')).toBeTruthy()
  // One listener, not one for each time the effect ran.
  expect(fetchMock).toHaveBeenCalledTimes(3)

  view.unmount()
  comeBack()
  expect(fetchMock).toHaveBeenCalledTimes(3)
})

/** A gift as the server sends it to the admin who has not asked to see purchases. */
const hiddenGift = (over: object = {}) => {
  const { left: _left, mine: _mine, ...rest } = gift(over)
  return rest
}

const hiddenList = () => list([hiddenGift()], { hidden: true })

test('hidden purchases leave no counts or buttons', async () => {
  fetchMock.mockResolvedValueOnce(json(hiddenList()))
  const { container } = show()

  await screen.findByRole('heading', { name: 'Wool socks' })
  expect(screen.getByText('3 wanted')).toBeTruthy()
  expect(screen.getByText(/Purchases are hidden/)).toBeTruthy()
  expect(screen.getByText('1 gift idea.')).toBeTruthy()
  expect(container.querySelector('.pip')).toBeNull()
  expect(screen.queryByText(/You bought/)).toBeNull()
  expect(screen.queryByRole('button', { name: /^(Bought|Undo)/ })).toBeNull()
})

test('Show purchases asks for them, and buying keeps them showing', async () => {
  fetchMock.mockResolvedValueOnce(json(hiddenList())).mockResolvedValueOnce(json(list()))
  show()

  fireEvent.click(await screen.findByRole('button', { name: 'Show purchases' }))

  expect(await screen.findByText('3 wanted, 2 left')).toBeTruthy()
  expect(fetchMock.mock.calls[1][0]).toBe('/api/list/abc123?reveal=1')
  expect(screen.queryByRole('button', { name: 'Show purchases' })).toBeNull()

  fetchMock.mockResolvedValueOnce(json(list([gift({ left: 1, mine: 1 })])))
  fireEvent.click(button('Bought Wool socks'))

  expect(await screen.findByText('You bought 1')).toBeTruthy()
  expect(fetchMock.mock.calls[2][0]).toBe('/api/list/abc123/gifts/7?reveal=1')
})

test('opening the page again hides purchases again', async () => {
  fetchMock.mockResolvedValueOnce(json(hiddenList())).mockResolvedValueOnce(json(list()))
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Show purchases' }))
  await screen.findByText('3 wanted, 2 left')

  cleanup()
  fetchMock.mockResolvedValueOnce(json(hiddenList()))
  show()

  await screen.findByRole('button', { name: 'Show purchases' })
  expect(fetchMock.mock.calls[2][0]).toBe('/api/list/abc123')
})

const priced = () => [
  gift({ id: 1, name: 'kit 10', priority: 5, priceCents: 10000 }),
  gift({ id: 2, name: 'Amp', priority: 4, priceCents: 60000 }),
  gift({ id: 3, name: 'Kit 2', priority: 3, priceCents: null }),
  gift({ id: 4, name: 'apple', priority: 2, priceCents: 0 }),
  gift({ id: 5, name: 'Strap', priority: 1, priceCents: 9999 }),
]

const names = () => screen.queryAllByRole('article').map((card) => within(card).getByRole('heading').textContent)

const sortBy = (value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort' }), { target: { value } })

test.each([
  ['priority', ['kit 10', 'Amp', 'Kit 2', 'apple', 'Strap']],
  ['name', ['Amp', 'apple', 'Kit 2', 'kit 10', 'Strap']],
  ['cheapest', ['apple', 'Strap', 'kit 10', 'Amp', 'Kit 2']],
  ['dearest', ['Amp', 'kit 10', 'Strap', 'apple', 'Kit 2']],
])('sorts by %s', async (value, expected) => {
  await showList(priced())
  sortBy(value)
  expect(names()).toEqual(expected)
})

test('a price limit hides dearer and unpriced gifts, and "All" brings them back', async () => {
  await showList(priced())
  expect(button('Any price').getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(button('Under $100'))
  expect(names()).toEqual(['apple', 'Strap'])
  expect(button('Under $100').getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(button('Under $500'))
  expect(names()).toEqual(['kit 10', 'apple', 'Strap'])

  fireEvent.click(button('Any price'))
  expect(names()).toHaveLength(5)
})

test('"Under $50" keeps only gifts that cost less than that', async () => {
  await showList([
    gift({ id: 1, name: 'Below', priceCents: 4999 }),
    gift({ id: 2, name: 'Exactly', priceCents: 5000 }),
  ])
  fireEvent.click(button('Under $50'))
  expect(names()).toEqual(['Below'])
})

test('a removed gift stays last when sorting, and a limit applies to it', async () => {
  await showList([...priced().slice(0, 2), removedGift({ name: 'Zither', priceCents: 70000 }), priced()[4]])
  sortBy('dearest')
  expect(names()).toEqual(['Amp', 'kit 10', 'Strap', 'Zither'])
  fireEvent.click(button('Under $500'))
  expect(names()).toEqual(['kit 10', 'Strap'])
})

test('offers only the limits that hide some gifts and keep some', async () => {
  await showList([gift({ id: 1, priceCents: 1000 }), gift({ id: 2, priceCents: 20000 })])
  expect(button('Under $100')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Under $500' })).toBeNull()
})

test('a list with one cheap gift has no price buttons and no sort menu', async () => {
  await showList()
  expect(screen.queryByRole('group', { name: 'Price' })).toBeNull()
  expect(screen.queryByRole('combobox', { name: 'Sort' })).toBeNull()
})

test('goes back to all gifts when a refresh makes the chosen limit useless', async () => {
  await showList(priced())
  fireEvent.click(button('Under $100'))
  fetchMock.mockResolvedValueOnce(
    json(list([gift({ id: 1, priceCents: 20000 }), gift({ id: 2, priceCents: 30000 })])),
  )
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(names()).toHaveLength(2)
})

test('the hidden view sorts and filters without saying anything about purchases', async () => {
  const hidden = priced().map((one) => ({ ...one, left: undefined, mine: undefined }))
  await showList(hidden, { hidden: true })
  sortBy('cheapest')
  fireEvent.click(button('Under $100'))
  expect(names()).toEqual(['apple', 'Strap'])
  expect(screen.queryByText(/left|bought/i)).toBeNull()
})

test('a loaded list links to all lists', async () => {
  await showList()
  expect(screen.getByRole('link', { name: 'All lists' }).getAttribute('href')).toBe('/')
})

const tagged = () => [
  gift({ id: 1, name: 'Theory', priceCents: 3000, tags: ['Bass', 'Book'] }),
  gift({ id: 2, name: 'Amp', priceCents: 60000, tags: ['Bass'] }),
  gift({ id: 3, name: 'Novel', priceCents: 2000, tags: ['Book'] }),
]

test('one tag at a time narrows the list, and "All tags" brings it back', async () => {
  await showList(tagged())
  fireEvent.click(button('Bass'))
  expect(names()).toEqual(['Theory', 'Amp'])
  fireEvent.click(button('Book'))
  expect(names()).toEqual(['Theory', 'Novel'])
  expect(button('Bass').getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(button('All tags'))
  expect(names()).toHaveLength(3)
})

test('a tag combines with a price limit and the sort', async () => {
  await showList(tagged())
  fireEvent.click(button('Bass'))
  fireEvent.click(button('Under $100'))
  expect(names()).toEqual(['Theory'])
  fireEvent.click(button('Any price'))
  sortBy('dearest')
  expect(names()).toEqual(['Amp', 'Theory'])
})

test('says when a tag and a price limit match nothing', async () => {
  await showList([gift({ id: 1, priceCents: 60000, tags: ['Amps'] }), gift({ id: 2, priceCents: 1000 })])
  fireEvent.click(button('Amps'))
  fireEvent.click(button('Under $100'))
  expect(names()).toEqual([])
  expect(screen.getByText('No gifts match.')).toBeTruthy()
})

test('leaves out a tag that every gift has, and then the whole row', async () => {
  await showList([gift({ id: 1, tags: ['Bass'] }), gift({ id: 2, tags: ['Bass'] })])
  expect(screen.queryByRole('group', { name: 'Tag' })).toBeNull()
})

test('goes back to all tags when a refresh takes the chosen one away', async () => {
  await showList(tagged())
  fireEvent.click(button('Bass'))
  fetchMock.mockResolvedValueOnce(json(list([gift({ id: 1 }), gift({ id: 2 })])))
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(names()).toHaveLength(2)
})

test('each card shows its tags, and one without any has no tag row', async () => {
  await showList([
    gift({ id: 1, name: 'Theory', tags: ['Bass', 'Book'] }),
    gift({ id: 2, name: 'Mug', tags: [] }),
    removedGift({ name: 'Zither', tags: ['Music'] }),
  ])
  const tags = (name: string) => within(screen.getByRole('article', { name })).queryByRole('list', { name: 'Tags' })
  expect(within(tags('Theory')!).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Bass', 'Book'])
  expect(tags('Mug')).toBeNull()
  expect(tags('Zither')!.textContent).toBe('Music')
})

test.each([
  ['2027-12-25', '12 days to go'],
  ['2027-12-14', '1 day to go'],
  ['2027-12-13', 'Today'],
  ['2028-12-13', '366 days to go'],
])('counts down to %s', async (date, text) => {
  // Late at night, so counting hours instead of days would be one short.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 11, 13, 23, 30))
  await showList(undefined, { date })
  expect(screen.getByText(text)).toBeTruthy()
  vi.useRealTimers()
})

test.each([
  ['the date has passed', { date: '2027-12-12' }],
  ['there is no date', { date: null }],
  ['the list is archived', { date: '2027-12-25', archived: true }],
])('shows no countdown when %s', async (_, over) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 11, 13, 12))
  await showList(undefined, over)
  expect(screen.queryByText(/to go|^Today$|passed/)).toBeNull()
  vi.useRealTimers()
})

test('a second store link is offered under the first, named by its store', async () => {
  await showList([gift({ secondUrl: 'https://www.target.example/socks' })])
  const links = screen.getAllByRole('link', { name: /^View at/ })
  expect(links.map((link) => link.textContent)).toEqual(['View at example.com', 'View at target.example'])
  expect(links[1].getAttribute('href')).toBe('https://www.target.example/socks')
  expect(links[1].getAttribute('target')).toBe('_blank')
  expect(links[1].getAttribute('rel')).toBe('noopener noreferrer')
})

test('a second link is shown when it is the only one', async () => {
  await showList([gift({ url: null, secondUrl: 'https://target.example/socks' })])
  expect(screen.getByRole('link', { name: /^View at/ }).textContent).toBe('View at target.example')
})
