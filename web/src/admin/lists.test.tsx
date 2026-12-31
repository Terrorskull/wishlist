import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { adminRoutes } from './AdminLayout'

type Call = { method: string; path: string; body: any }
type Reply = Response | Promise<Response>

const fetchMock = vi.fn<typeof fetch>()
let calls: Call[] = []
let replies: Record<string, Reply[]> = {}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Queues replies for "METHOD /path". The last one queued repeats. */
const on = (route: string, ...queued: Reply[]) => (replies[route] = queued)

const posts = (path: string) => calls.filter((c) => c.method === 'POST' && c.path === path)
const allPosts = () => calls.filter((c) => c.method === 'POST')

const people = [
  { id: 1, name: 'Sam', isOwner: true },
  { id: 2, name: 'Grandma', isOwner: false },
]

const base = { quantity: 1, priority: 3, url: null, priceCents: null, imageUrl: null, notes: null, removed: false, tags: [] as string[] }

/** The owner's wish: the server sends no purchase fields. */
const headphones = { ...base, id: 10, personId: 1, personName: 'Sam', isOwnerWish: true, name: 'Headphones' }
const socks = {
  ...base,
  id: 11,
  personId: 2,
  personName: 'Grandma',
  isOwnerWish: false,
  name: 'Wool socks',
  quantity: 3,
  bought: 2,
  boughtByList: [{ listId: 5, title: 'For Dad', quantity: 2 }],
}
const kite = { ...socks, id: 12, name: 'Kite', quantity: 1, bought: 0, boughtByList: [] }

const list = (over: object = {}) => ({
  id: 5,
  title: 'For Dad',
  personId: 2,
  personName: 'Grandma',
  theme: 'lights',
  public: false,
  token: 'abc123',
  archived: false,
  date: null,
  ...over,
})

const detail = (over: object = {}) => ({ ...list(), gifts: [headphones, socks], ...over })

beforeEach(() => {
  calls = []
  replies = {}
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (input, init) => {
    const call = {
      method: init?.method ?? 'GET',
      path: String(input).replace(/^\/api/, ''),
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    }
    calls.push(call)
    const queued = replies[`${call.method} ${call.path}`]
    if (!queued) throw new TypeError(`no reply for ${call.method} ${call.path}`)
    const reply = queued.length > 1 ? queued.shift()! : queued[0]
    return (await reply).clone()
  })
  vi.stubGlobal('fetch', fetchMock)
  on('GET /admin/session', json({ admin: true }))
  on('GET /admin/people', json(people))
  on('GET /admin/tags', json([]))
  on('GET /admin/gifts', json([headphones, socks, kite]))
  on('GET /admin/lists', json([list()]))
  on('GET /admin/lists/5', json(detail()))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = (at: string) =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>{adminRoutes}</Routes>
    </MemoryRouter>,
  )

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const card = (name: string) => within(screen.getByRole('article', { name }))
const region = (name: string) => screen.getByRole('region', { name })
const chosen = () =>
  within(region('On this list'))
    .queryAllByRole('article')
    .map((a) => a.getAttribute('aria-label'))

function stubClipboard(writeText = vi.fn(async () => {})) {
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  return writeText
}

async function showList() {
  const view = show('/admin/lists/5')
  await screen.findByRole('heading', { name: 'For Dad' })
  return view
}

const noShareAnchors = (container: HTMLElement) =>
  expect([...container.querySelectorAll('a:not(.open)')].filter((a) => a.getAttribute('href')?.includes('/l/'))).toEqual([])

test('the menu leads to the lists, and a list leads to its page', async () => {
  show('/admin/gifts')
  fireEvent.click(await screen.findByRole('link', { name: 'Lists' }))
  fireEvent.click(await screen.findByRole('link', { name: 'For Dad' }))
  expect(await screen.findByRole('region', { name: 'On this list' })).toBeTruthy()
})

test.each(['/admin/lists', '/admin/lists/5'])('"Copy link" on %s copies the address', async (at) => {
  const writeText = stubClipboard()
  const { container } = show(at)
  fireEvent.click(await screen.findByRole('button', { name: 'Copy link for For Dad' }))

  expect(await screen.findByText('Link copied.')).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(`${location.origin}/l/abc123`)
  noShareAnchors(container)
})

test('a copy that fails shows the address as text', async () => {
  stubClipboard(vi.fn(async () => Promise.reject(new Error('denied'))))
  const { container } = await showList()
  fireEvent.click(button('Copy link for For Dad'))

  expect((await screen.findByRole('alert')).textContent).toContain(`${location.origin}/l/abc123`)
  noShareAnchors(container)
})

test('archived lists are grouped separately', async () => {
  on('GET /admin/lists', json([list({ id: 4, title: 'Last year', archived: true }), list()]))
  show('/admin/lists')
  await screen.findByRole('article', { name: 'For Dad' })

  const archived = within(region('Archived'))
  expect(archived.getByRole('article', { name: 'Last year' })).toBeTruthy()
  expect(archived.queryByRole('article', { name: 'For Dad' })).toBeNull()
  expect(card('For Dad').getByText('For Grandma')).toBeTruthy()
})

test('a list with its link off says so and offers no copy', async () => {
  on('GET /admin/lists', json([list({ token: null })]))
  show('/admin/lists')
  await screen.findByRole('article', { name: 'For Dad' })
  expect(card('For Dad').getByText('Link is off')).toBeTruthy()
  expect(queryButton('Copy link for For Dad')).toBeNull()
})

test('a new list is sent with its title and person, and shows up', async () => {
  on('GET /admin/lists', json([]), json([list({ title: 'Birthday' })]))
  on('POST /admin/lists', json(list({ title: 'Birthday' }), 201))
  show('/admin/lists')
  await screen.findByText('No lists yet.')
  expect(field('Title').maxLength).toBe(200)

  type('Title', 'Birthday')
  fireEvent.click(button('Add list'))

  await screen.findByRole('article', { name: 'Birthday' })
  expect(posts('/admin/lists')[0].body).toEqual({ title: 'Birthday', personId: 2 })
  expect(field('Title').value).toBe('')
})

test('a refused list keeps what was typed and says why where it can be seen', async () => {
  on('POST /admin/lists', json({ error: 'title is required' }, 422))
  show('/admin/lists')
  await screen.findByRole('article', { name: 'For Dad' })
  type('Title', '  ')
  fireEvent.click(button('Add list'))

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('title is required')
  expect(alert.closest('.toast')).toBeTruthy()
  expect(field('Title').value).toBe('  ')
})

test('the title and person can be changed', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ title: 'New', personId: 1, personName: 'Sam' })))
  on('POST /admin/lists/5', json(list({ title: 'New', personId: 1 })))
  await showList()
  expect(field('Title').value).toBe('For Dad')
  expect(field('Title').maxLength).toBe(200)

  type('Title', 'New')
  fireEvent.change(field('Who it is for'), { target: { value: '1' } })
  fireEvent.click(button('Save details'))

  await screen.findByRole('heading', { name: 'New' })
  expect(posts('/admin/lists/5')[0].body).toEqual({ title: 'New', personId: 1, theme: 'lights', public: false, date: null })
})

test('each gift change is saved at once, in the shown order', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ gifts: [headphones, socks, kite] })))
  on('POST /admin/lists/5/gifts', json(detail({ gifts: [headphones, socks, kite] })))
  await showList()
  expect(chosen()).toEqual(['Headphones', 'Wool socks'])
  expect(queryButton('Save gifts')).toBeNull()
  expect(button('Move Headphones up').disabled).toBe(true)
  expect(button('Move Wool socks down').disabled).toBe(true)

  fireEvent.click(button('Add Kite'))
  expect(queryButton('Save gifts')).toBeNull()

  await waitFor(() => expect(chosen()).toEqual(['Headphones', 'Wool socks', 'Kite']))
  expect(allPosts()).toHaveLength(1)
  expect(posts('/admin/lists/5/gifts')[0].body).toEqual({ giftIds: [10, 11, 12] })
  expect(queryButton('Save gifts')).toBeNull()
})

test('moving down saves the new order', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ gifts: [socks, headphones] })))
  on('POST /admin/lists/5/gifts', json(detail({ gifts: [socks, headphones] })))
  await showList()
  fireEvent.click(button('Move Headphones down'))

  await waitFor(() => expect(chosen()).toEqual(['Wool socks', 'Headphones']))
  expect(posts('/admin/lists/5/gifts')[0].body).toEqual({ giftIds: [11, 10] })
})

test('a refused gift change shows why and what the server has', async () => {
  on('GET /admin/gifts', json([headphones, socks, kite]), json([headphones, kite]))
  on('GET /admin/lists/5', json(detail()), json(detail({ gifts: [headphones] })))
  on('POST /admin/lists/5/gifts', json({ error: 'Unknown or removed gift' }, 422))
  await showList()
  fireEvent.click(button('Add Kite'))

  expect((await screen.findByRole('alert')).textContent).toBe('Unknown or removed gift')
  await waitFor(() => expect(chosen()).toEqual(['Headphones']))
})

test('a change made after the login ran out is not kept', async () => {
  on('POST /admin/lists/5/gifts', json({ error: 'Login required' }, 401))
  on('POST /admin/login', json({ admin: true }))
  await showList()
  fireEvent.click(button('Add Kite'))

  await screen.findByLabelText('Password')
  type('Password', 'right')
  fireEvent.click(button('Log in'))

  await waitFor(() => expect(screen.queryByLabelText('Password')).toBeNull())
  expect(chosen()).toEqual(['Headphones', 'Wool socks'])
})

test('after logging in again, gift buttons stay off until the reload returns', async () => {
  const reload = deferred()
  const expired = json({ error: 'Login required' }, 401)
  on('GET /admin/lists/5', json(detail()), expired, reload.promise)
  on('POST /admin/lists/5/gifts', expired)
  on('POST /admin/login', json({ admin: true }))
  await showList()
  fireEvent.click(button('Add Kite'))

  await screen.findByLabelText('Password')
  type('Password', 'right')
  fireEvent.click(button('Log in'))
  await waitFor(() => expect(screen.queryByLabelText('Password')).toBeNull())

  const names = ['Add Kite', 'Take Headphones off', 'Move Headphones down', 'Move Wool socks up']
  // The reload starts just after the page first draws, so the buttons are waited for.
  await waitFor(() => {
    for (const name of names) expect([name, button(name).disabled]).toEqual([name, true])
  })

  reload.resolve(json(detail()))
  await waitFor(() => expect(button('Add Kite').disabled).toBe(false))
  for (const name of names) expect([name, button(name).disabled]).toEqual([name, false])
})

test('gifts of your own show no counts, others do', async () => {
  await showList()
  expect(card('Wool socks').getByText('2 of 3 bought')).toBeTruthy()
  expect(card('Wool socks').getByText('For Dad: 2')).toBeTruthy()
  expect(screen.getByRole('article', { name: 'Headphones' }).textContent).not.toMatch(/bought|purchase/i)
})

test.each([
  ['Replace link', 'Replace the link? The old link will stop working.', 'replace'],
  ['Turn off link', 'Turn off the link? It will stop working.', 'off'],
])('"%s" asks first', async (name, question, action) => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  on('POST /admin/lists/5/link', json(list()))
  await showList()

  fireEvent.click(button(name))
  expect(confirm).toHaveBeenCalledWith(question)
  expect(allPosts()).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(button(name))
  await waitFor(() => expect(posts('/admin/lists/5/link')).toHaveLength(1))
  expect(posts('/admin/lists/5/link')[0].body).toEqual({ action })
})

test('a turned-off list offers "Create link"', async () => {
  on('GET /admin/lists/5', json(detail({ token: null })), json(detail()))
  on('POST /admin/lists/5/link', json(list()))
  await showList()
  expect(queryButton('Copy link for For Dad')).toBeNull()
  expect(queryButton('Replace link')).toBeNull()
  expect(queryButton('Turn off link')).toBeNull()

  fireEvent.click(button('Create link'))

  await screen.findByRole('button', { name: 'Copy link for For Dad' })
  expect(posts('/admin/lists/5/link')[0].body).toEqual({ action: 'replace' })
})

test.each([
  [false, 'Archive list'],
  [true, 'Bring back from archive'],
])('a list with archived %s can be switched', async (archived, name) => {
  on('GET /admin/lists/5', json(detail({ archived })), json(detail({ archived: !archived })))
  on('POST /admin/lists/5/archive', json(list({ archived: !archived })))
  await showList()
  fireEvent.click(button(name))
  await screen.findByRole('button', { name: archived ? 'Archive list' : 'Bring back from archive' })
  expect(posts('/admin/lists/5/archive')[0].body).toEqual({ archived: !archived })
})

test('a failed action is reported in the bar at the bottom', async () => {
  await showList()
  fireEvent.click(button('Archive list'))
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('That may not have saved. Check the list before trying again.')
  expect(alert.closest('.toast')).toBeTruthy()
})

test('a list that cannot be loaded can be retried, with a way back', async () => {
  on('GET /admin/lists/5', json({ error: 'Not found' }, 404), json(detail()))
  show('/admin/lists/5')
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('heading', { name: 'For Dad' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'All lists' }).getAttribute('href')).toBe('/admin/lists')
})

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((r) => (resolve = r))
  return { promise, resolve }
}

test('an unsaved title survives another action', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ archived: true })))
  on('POST /admin/lists/5/archive', json(list({ archived: true })))
  await showList()
  type('Title', 'Typed')

  fireEvent.click(button('Archive list'))
  await screen.findByRole('button', { name: 'Bring back from archive' })
  await waitFor(() => expect(button('Bring back from archive').disabled).toBe(false))

  expect(field('Title').value).toBe('Typed')
})

test('nothing else can be changed while a save is on its way', async () => {
  const reply = deferred()
  on('POST /admin/lists/5/gifts', reply.promise)
  await showList()
  const names = [
    'Add Kite',
    'Move Headphones down',
    'Move Wool socks up',
    'Take Headphones off',
    'Archive list',
    'Copy list',
    'Replace link',
    'Turn off link',
    'Save details',
    'Copy link for For Dad',
  ]
  for (const name of names) expect([name, button(name).disabled]).toEqual([name, false])

  fireEvent.click(button('Add Kite'))

  for (const name of names) expect([name, button(name).disabled]).toEqual([name, true])
  reply.resolve(json(detail()))
  await waitFor(() => expect(button('Archive list').disabled).toBe(false))
})

test('after a reload fails, gift buttons stay off until it works', async () => {
  on('GET /admin/lists/5', json(detail()), json({ error: 'down' }, 500), json(detail()))
  on('POST /admin/lists/5/gifts', json(detail()))
  await showList()
  fireEvent.click(button('Add Kite'))
  await screen.findByRole('button', { name: 'Try again' })
  for (const name of ['Add Kite', 'Take Headphones off', 'Move Headphones down']) {
    expect([name, button(name).disabled]).toEqual([name, true])
  }
  fireEvent.click(button('Try again'))
  await waitFor(() => expect(button('Add Kite').disabled).toBe(false))
})

test.each([
  ['Title', 'Typed', 'For Dad'],
  ['Who it is for', '1', '2'],
])('a changed "%s" is marked as not saved', async (name, changed, original) => {
  await showList()
  const hint = () => screen.queryByText('Details are not saved.')
  expect(hint()).toBeNull()
  fireEvent.change(field(name), { target: { value: changed } })
  expect(hint()).toBeTruthy()
  fireEvent.change(field(name), { target: { value: original } })
  expect(hint()).toBeNull()
})

test.each([
  ['/admin/lists/5', '/admin/lists/5', 'Turn off link', '/admin/lists/5/link'],
  ['/admin/lists', '/admin/lists', 'Add list', '/admin/lists'],
])('on %s a link cannot be copied while busy or after a failed reload', async (at, loads, action, posted) => {
  vi.stubGlobal('confirm', () => true)
  const writeText = stubClipboard()
  const good = json(at === loads && at.endsWith('5') ? detail() : [list()])
  on(`GET ${loads}`, good, json({ error: 'down' }, 500), good)
  const reply = deferred()
  on(`POST ${posted}`, reply.promise)
  show(at)
  const copy = () => button('Copy link for For Dad')
  fireEvent.click(await screen.findByRole('button', { name: 'Copy link for For Dad' }))
  await screen.findByText('Link copied.')

  fireEvent.click(button(action))
  expect(copy().disabled).toBe(true)
  expect(screen.queryByText('Link copied.')).toBeNull()

  reply.resolve(json(list()))
  await screen.findByRole('button', { name: 'Try again' })
  await waitFor(() => expect(button(action).disabled).toBe(false))
  expect(copy().disabled).toBe(true)
  fireEvent.click(copy())
  expect(writeText).toHaveBeenCalledTimes(1)

  fireEvent.click(button('Try again'))
  await waitFor(() => expect(copy().disabled).toBe(false))
})

test('gifts on a list show their priority and move only within it', async () => {
  const high = { ...kite, priority: 5 }
  on('GET /admin/gifts', json([high, headphones, socks]))
  on('GET /admin/lists/5', json(detail({ gifts: [high, headphones, socks] })))
  await showList()

  expect(card('Kite').getByText('Highest priority')).toBeTruthy()
  expect(card('Headphones').getByText('Medium priority')).toBeTruthy()
  expect(button('Move Kite up').disabled).toBe(true)
  expect(button('Move Kite down').disabled).toBe(true)
  expect(button('Move Headphones up').disabled).toBe(true)
  expect(button('Move Headphones down').disabled).toBe(false)
  expect(button('Move Wool socks up').disabled).toBe(false)
  expect(button('Move Wool socks down').disabled).toBe(true)
})

test('an added gift joins its priority group, and is saved there', async () => {
  const high = { ...kite, priority: 4 }
  const low = { ...socks, priority: 2 }
  on('GET /admin/gifts', json([high, headphones, low]))
  on('GET /admin/lists/5', json(detail({ gifts: [headphones, low] })), json(detail({ gifts: [high, headphones, low] })))
  on('POST /admin/lists/5/gifts', json(detail({ gifts: [high, headphones, low] })))
  await showList()

  fireEvent.click(button('Add Kite'))

  await waitFor(() => expect(chosen()).toEqual(['Kite', 'Headphones', 'Wool socks']))
  expect(posts('/admin/lists/5/gifts')[0].body).toEqual({ giftIds: [12, 10, 11] })
})

test('gifts on a list and gifts to add carry their priority for coloring', async () => {
  on('GET /admin/gifts', json([headphones, socks, { ...kite, priority: 4 }]))
  await showList()

  expect(screen.getByRole('article', { name: 'Headphones' }).dataset.priority).toBe('3')
  const addable = screen.getByRole('heading', { name: 'Kite' }).closest<HTMLElement>('.gift')
  expect(addable?.dataset.priority).toBe('4')
})

test.each(['/admin/lists', '/admin/lists/5'])('"Open" on %s shows the list in a new tab', async (at) => {
  show(at)
  const link = await screen.findByRole('link', { name: 'Open For Dad' })
  expect(link.getAttribute('href')).toBe('/l/' + list().token)
  expect(link.getAttribute('target')).toBe('_blank')
  expect(link.getAttribute('rel')).toBe('noopener noreferrer')
})

test('a list with its link off offers no way to open it', async () => {
  on('GET /admin/lists', json([list({ token: null })]))
  show('/admin/lists')
  await screen.findByText('Link is off')
  expect(screen.queryByRole('link', { name: 'Open For Dad' })).toBeNull()
})

test('a theme is chosen on the list page and saved with its details', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ theme: 'birthday' })))
  on('POST /admin/lists/5', json(list({ theme: 'birthday' })))
  show('/admin/lists/5')
  const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Theme' })
  expect([...select.options].map((option) => option.text)).toEqual([
    'String lights', 'Gift wrap', 'Snowy day', 'Birthday', 'Anniversary', 'Spring', 'Summer', 'Fall', 'Video games', 'Bass guitar', 'Photography',
  ])

  fireEvent.change(select, { target: { value: 'birthday' } })
  expect(screen.getByText('Details are not saved.')).toBeTruthy()
  fireEvent.click(button('Save details'))

  await waitFor(() => expect(screen.queryByText('Details are not saved.')).toBeNull())
  expect(posts('/admin/lists/5')[0].body).toEqual({ title: 'For Dad', personId: 2, theme: 'birthday', public: false, date: null })
})

test('a list is put on the front page from its own page', async () => {
  on('GET /admin/lists/5', json(detail()), json(detail({ public: true })))
  on('POST /admin/lists/5', json(list({ public: true })))
  show('/admin/lists/5')
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Show on front page' }))
  expect(screen.getByText('Details are not saved.')).toBeTruthy()
  fireEvent.click(button('Save details'))

  await waitFor(() => expect(screen.queryByText('Details are not saved.')).toBeNull())
  expect(posts('/admin/lists/5')[0].body).toMatchObject({ public: true })
})

test('"Copy list" asks first, then opens the copy', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  const copy = list({ id: 6, title: 'Copy of For Dad', token: 'def456' })
  on('POST /admin/lists/5/copy', json(copy, 201))
  const reply = deferred()
  on('GET /admin/lists/6', reply.promise)
  await showList()

  fireEvent.click(button('Copy list'))
  expect(confirm).toHaveBeenCalledWith('Copy this list? Its gifts are copied too, with nothing marked as bought.')
  expect(allPosts()).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(button('Copy list'))
  // Nothing of the old list shows while the copy loads.
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'For Dad' })).toBeNull())
  reply.resolve(json({ ...copy, gifts: [] }))
  expect(await screen.findByRole('heading', { name: 'Copy of For Dad' })).toBeTruthy()
})

test('a copy that may not have saved says so and stays on the list', async () => {
  vi.stubGlobal('confirm', () => true)
  await showList()
  fireEvent.click(button('Copy list'))

  expect((await screen.findByRole('alert')).textContent).toBe('That may not have saved. Check the list before trying again.')
  expect(screen.getByRole('heading', { name: 'For Dad' })).toBeTruthy()
  expect(button('Copy list').disabled).toBe(false)
})

test('"Add gifts" can be searched', async () => {
  await showList()
  expect(button('Add Kite')).toBeTruthy()
  type('Search gifts', 'zzz')
  expect(queryButton('Add Kite')).toBeNull()
  expect(within(region('Add gifts')).getByText('No gifts match.')).toBeTruthy()
  expect(chosen()).toEqual(['Headphones', 'Wool socks'])
})

const CONFIRM_DELETE =
  'Delete this list forever? This cannot be undone. Its link stops working, and anything marked bought through it counts as not bought, so a gift that is also on another list could be bought twice.'

test('a list that is not archived cannot be deleted', async () => {
  await showList()
  expect(queryButton('Delete forever')).toBeNull()
})

test('deleting an archived list asks first, then goes back to the lists', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  on('GET /admin/lists/5', json(detail({ archived: true })))
  on('GET /admin/lists', json([]))
  on('POST /admin/lists/5/delete', json({ deleted: true }))
  await showList()

  fireEvent.click(button('Delete forever'))
  expect(confirm).toHaveBeenCalledWith(CONFIRM_DELETE)
  expect(allPosts()).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(button('Delete forever'))
  expect(await screen.findByText('No lists yet.')).toBeTruthy()
  expect(posts('/admin/lists/5/delete')[0].body).toEqual({})
  // The deleted list is not asked for again.
  expect(calls.filter((c) => c.path === '/admin/lists/5')).toHaveLength(1)
})

test('a delete that fails is reported and the list stays', async () => {
  vi.stubGlobal('confirm', () => true)
  on('GET /admin/lists/5', json(detail({ archived: true })))
  await showList()

  fireEvent.click(button('Delete forever'))

  expect((await screen.findByRole('alert')).textContent).toBe('That may not have saved. Check the list before trying again.')
  expect(button('Delete forever').disabled).toBe(false)
})

test('lists whose date has passed are marked, unless archived', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 11, 26, 0, 30))
  on(
    'GET /admin/lists',
    json([
      list({ id: 1, title: 'Over', date: '2027-12-25' }),
      list({ id: 2, title: 'On the day', date: '2027-12-26' }),
      list({ id: 3, title: 'Undated' }),
      list({ id: 4, title: 'Put away', date: '2027-12-25', archived: true }),
    ]),
  )
  show('/admin/lists')
  await screen.findByRole('article', { name: 'Over' })
  expect(card('Over').getByText('Date passed')).toBeTruthy()
  for (const name of ['On the day', 'Undated', 'Put away']) expect(card(name).queryByText('Date passed')).toBeNull()
  vi.useRealTimers()
})

test.each([
  [null, '2027-12-25', '2027-12-25'],
  ['2027-12-25', '', null],
])('the occasion date %s can be changed to "%s"', async (before, typed, sent) => {
  on('GET /admin/lists/5', json(detail({ date: before })), json(detail({ date: sent })))
  on('POST /admin/lists/5', json(list({ date: sent })))
  await showList()
  expect(field('Occasion date').value).toBe(before ?? '')
  expect(field('Occasion date').type).toBe('date')

  type('Occasion date', typed)
  expect(screen.getByText('Details are not saved.')).toBeTruthy()
  fireEvent.click(button('Save details'))

  await waitFor(() => expect(screen.queryByText('Details are not saved.')).toBeNull())
  expect(posts('/admin/lists/5')[0].body.date).toBe(sent)
})
