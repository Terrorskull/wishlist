import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { adminRoutes } from './AdminLayout'
import { fromCents, toCents } from './money'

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

const people = [
  { id: 1, name: 'Sam', isOwner: true },
  { id: 2, name: 'Grandma', isOwner: false },
]

const ownerGift = (over: object = {}) => ({
  id: 10,
  personId: 1,
  personName: 'Sam',
  isOwnerWish: true,
  name: 'Headphones',
  quantity: 1,
  priority: 3,
  url: 'https://example.com/headphones',
  priceCents: 1999,
  imageUrl: null,
  notes: null,
  removed: false,
  tags: [] as string[],
  ...over,
})

const otherGift = (over: object = {}) => ({
  id: 11,
  personId: 2,
  personName: 'Grandma',
  isOwnerWish: false,
  name: 'Wool socks',
  quantity: 3,
  priority: 3,
  url: null,
  priceCents: null,
  imageUrl: null,
  notes: null,
  removed: false,
  tags: [] as string[],
  bought: 2,
  boughtByList: [{ listId: 5, title: 'For Dad', quantity: 2 }],
  ...over,
})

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
  on('GET /admin/gifts', json([ownerGift(), otherGift()]))
  on(
    'GET /admin/lists',
    json([
      { id: 4, title: 'Last year', theme: 'lights', public: false, personId: 2, personName: 'Grandma', token: null, archived: true },
      { id: 5, title: 'For Dad', theme: 'lights', public: false, personId: 2, personName: 'Grandma', token: null, archived: false },
    ]),
  )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const show = (at = '/admin') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>{adminRoutes}</Routes>
    </MemoryRouter>,
  )

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const card = (name: string) => within(screen.getByRole('article', { name }))

async function showGifts() {
  const view = show('/admin/gifts')
  await screen.findByRole('article', { name: 'Headphones' })
  return view
}

async function openAdd() {
  await showGifts()
  fireEvent.click(button('Add a gift'))
}

async function openEdit(name: string) {
  await showGifts()
  fireEvent.click(card(name).getByRole('button', { name: `Edit ${name}` }))
}

test('toCents reads dollar amounts and refuses anything else', () => {
  expect(toCents('19.99')).toBe(1999)
  expect(toCents(' $1,299 ')).toBe(129900)
  expect(toCents('0.5')).toBe(50)
  expect(toCents('.07')).toBe(7)
  expect(toCents('0')).toBe(0)
  for (const bad of ['', '  ', 'abc', '-1', '1.234', '1,99', '$', '.']) expect(toCents(bad)).toBeNull()
})

test('fromCents writes what toCents reads', () => {
  expect(fromCents(1999)).toBe('19.99')
  expect(fromCents(1400)).toBe('14.00')
  expect(fromCents(5)).toBe('0.05')
  expect(fromCents(null)).toBe('')
})

test('without a session shows the login form, and logging in shows the gifts', async () => {
  on('GET /admin/session', json({ admin: false }))
  on('POST /admin/login', json({ error: 'Wrong password' }, 401), json({ admin: true }))
  show()

  await screen.findByLabelText('Password')
  expect(screen.getByText('Wishlist')).toBeTruthy()

  type('Password', 'nope')
  fireEvent.click(button('Log in'))
  expect((await screen.findByRole('alert')).textContent).toBe('Wrong password')
  expect(field('Password').value).toBe('nope')

  type('Password', 'right')
  fireEvent.click(button('Log in'))
  await screen.findByRole('article', { name: 'Headphones' })
  expect(posts('/admin/login')[1].body).toEqual({ password: 'right' })
})

test('a locked login shows the server message', async () => {
  on('GET /admin/session', json({ admin: false }))
  on('POST /admin/login', json({ error: 'Too many failed logins. Try again in 15 minutes.' }, 429))
  show()
  await screen.findByLabelText('Password')
  type('Password', 'x')
  fireEvent.click(button('Log in'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/Try again in 15 minutes/)
})

test('a 401 shows the login form, and logging in loads the screen', async () => {
  on('GET /admin/gifts', json({ error: 'Login required' }, 401), json([ownerGift()]))
  on('POST /admin/login', json({ admin: true }))
  show('/admin/gifts')

  await screen.findByLabelText('Password')
  type('Password', 'right')
  fireEvent.click(button('Log in'))
  expect(await screen.findByRole('article', { name: 'Headphones' })).toBeTruthy()
})

test('a session that ends while saving keeps the typed values', async () => {
  on('POST /admin/gifts', json({ error: 'Login required' }, 401))
  on('POST /admin/login', json({ admin: true }))
  await openAdd()
  type('Name', 'Kite')
  fireEvent.click(button('Save'))

  await screen.findByLabelText('Password')
  type('Password', 'right')
  fireEvent.click(button('Log in'))

  await waitFor(() => expect(screen.queryByLabelText('Password')).toBeNull())
  expect(field('Name').value).toBe('Kite')
})

test('logging out goes back to the login form', async () => {
  on('POST /admin/logout', json({ admin: false }))
  await showGifts()
  fireEvent.click(button('Log out'))
  await screen.findByLabelText('Password')
  expect(screen.queryByText('Headphones')).toBeNull()
  expect(posts('/admin/logout')[0].body).toEqual({})
})

test('a failed session check can be retried', async () => {
  on('GET /admin/session', new Response('<html>', { status: 500 }), json({ admin: true }))
  show('/admin/gifts')
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('article', { name: 'Headphones' })).toBeTruthy()
})

test('"bought" appears only when the response has bought', async () => {
  await showGifts()
  expect(card('Wool socks').getByText('2 of 3 bought')).toBeTruthy()
  expect(card('Wool socks').getByText('For Dad: 2')).toBeTruthy()
  expect(screen.getByRole('article', { name: 'Headphones' }).textContent).not.toMatch(/bought/i)
})

test('adding sends the price in cents and null for empty fields', async () => {
  on('POST /admin/gifts', json(ownerGift({ id: 12 }), 201))
  await openAdd()

  fireEvent.change(field('Whose wish'), { target: { value: '2' } })
  type('Name', 'Kite')
  type('How many', '2')
  type('Price', '19.99')
  fireEvent.click(button('Save'))

  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts')[0].body).toEqual({
    personId: 2,
    name: 'Kite',
    quantity: 2,
    tags: [],
    priority: 3,
    url: '',
    secondUrl: '',
    priceCents: 1999,
    imageUrl: '',
    notes: '',
  })
})

test('an empty price is sent as null', async () => {
  on('POST /admin/gifts', json(ownerGift({ id: 12 }), 201))
  await openAdd()
  type('Name', 'Kite')
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts')[0].body).toMatchObject({ personId: 1, quantity: 1, priceCents: null })
})

test('a price that cannot be read is not sent', async () => {
  await openAdd()
  type('Name', 'Kite')
  type('Price', 'about 20')
  fireEvent.click(button('Save'))
  expect((await screen.findByRole('alert')).textContent).toBe('Enter the price like 19.99')
  expect(posts('/admin/gifts')).toHaveLength(0)
})

test('a server 422 message is shown and typed values are kept', async () => {
  on('POST /admin/gifts', json({ error: 'url must be an http or https address' }, 422))
  await openAdd()
  type('Name', 'Kite')
  type('Store link', 'kites')
  type('Notes', 'red one')
  fireEvent.click(button('Save'))

  expect((await screen.findByRole('alert')).textContent).toBe('url must be an http or https address')
  expect(field('Name').value).toBe('Kite')
  expect(field('Store link').value).toBe('kites')
  expect(field('Notes').value).toBe('red one')
  expect(button('Save').disabled).toBe(false)
})

test('a save with no answer warns that it may have saved', async () => {
  await openAdd()
  type('Name', 'Kite')
  fireEvent.click(button('Save'))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'That may not have saved. Check the list before trying again.',
  )
})

test('save cannot be tapped twice', async () => {
  let reply!: (response: Response) => void
  on('POST /admin/gifts', new Promise<Response>((resolve) => (reply = resolve)))
  await openAdd()
  type('Name', 'Kite')
  fireEvent.click(button('Save'))
  expect(button('Save').disabled).toBe(true)
  fireEvent.click(button('Save'))
  expect(posts('/admin/gifts')).toHaveLength(1)
  reply(json(ownerGift(), 201))
  await screen.findByRole('button', { name: 'Add a gift' })
})

test('editing shows whose wish as fixed text and sends no personId', async () => {
  on('POST /admin/gifts/10', json(ownerGift()))
  await openEdit('Headphones')

  expect(screen.queryByRole('combobox', { name: 'Whose wish' })).toBeNull()
  expect(screen.getByText('Whose wish: Sam')).toBeTruthy()
  expect(field('Name').value).toBe('Headphones')
  expect(field('Price').value).toBe('19.99')
  fireEvent.click(button('Save'))

  await screen.findByRole('button', { name: 'Add a gift' })
  const { body } = posts('/admin/gifts/10')[0]
  expect(body).not.toHaveProperty('personId')
  expect(body).toMatchObject({ name: 'Headphones', priceCents: 1999 })
})

test('editing your own wish gives no purchase hint', async () => {
  const { container } = await showGifts()
  fireEvent.click(button('Edit Headphones'))
  expect(container.textContent).not.toMatch(/bought|purchase/i)
})

test('cancel closes the form without saving', async () => {
  await openAdd()
  fireEvent.click(button('Cancel'))
  expect(button('Add a gift')).toBeTruthy()
  expect(posts('/admin/gifts')).toHaveLength(0)
})

test('"Remove" confirms with the same wording for every gift', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  await showGifts()

  fireEvent.click(button('Remove Headphones'))
  fireEvent.click(button('Remove Wool socks'))

  expect(confirm.mock.calls).toEqual([
    ['Remove this gift? It will no longer appear on lists.'],
    ['Remove this gift? It will no longer appear on lists.'],
  ])
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
})

test('confirming removes the gift and reloads', async () => {
  vi.stubGlobal('confirm', () => true)
  on('GET /admin/gifts', json([ownerGift(), otherGift()]), json([otherGift()]))
  on('POST /admin/gifts/10/remove', json(ownerGift({ removed: true })))
  await showGifts()

  fireEvent.click(button('Remove Headphones'))

  await waitFor(() => expect(screen.queryByRole('article', { name: 'Headphones' })).toBeNull())
  expect(posts('/admin/gifts/10/remove')[0].body).toEqual({})
})

test('duplicate posts and shows the copy', async () => {
  on('GET /admin/gifts', json([ownerGift()]), json([ownerGift(), ownerGift({ id: 12, name: 'Copy' })]))
  on('POST /admin/gifts/10/duplicate', json(ownerGift({ id: 12 }), 201))
  await showGifts()
  fireEvent.click(button('Duplicate Headphones'))
  expect(await screen.findByRole('article', { name: 'Copy' })).toBeTruthy()
  expect(posts('/admin/gifts/10/duplicate')[0].body).toEqual({})
})

test('a failed action says so', async () => {
  await showGifts()
  fireEvent.click(button('Duplicate Headphones'))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'That may not have saved. Check the list before trying again.',
  )
})

test('"show removed" includes removed gifts, which cannot be removed again', async () => {
  on('GET /admin/gifts?removed=1', json([ownerGift(), otherGift({ removed: true })]))
  on('GET /admin/gifts', json([ownerGift()]))
  await showGifts()
  expect(screen.queryByText('Wool socks')).toBeNull()

  fireEvent.click(field('Show removed'))

  await screen.findByRole('article', { name: 'Wool socks' })
  expect(card('Wool socks').getByText('Removed')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Remove Wool socks' })).toBeNull()
  expect(button('Duplicate Wool socks')).toBeTruthy()
})

const NO_DETAILS = 'Could not read the link. Fill in the boxes yourself.'
const found = { name: 'Kite', priceCents: 1250, imageUrl: 'https://img.example.com/k.jpg' }

async function fill(reply: Response | Promise<Response>) {
  on('POST /admin/details', reply)
  await openAdd()
  type('Store link', 'https://example.com/kite')
  fireEvent.click(button('Fill in from link'))
}

test('"Fill in from link" fills the name, price and picture', async () => {
  await fill(json(found))

  const preview = await screen.findByRole('img', { name: 'Picture preview' })
  expect(preview.getAttribute('src')).toBe(found.imageUrl)
  expect(preview.getAttribute('referrerpolicy')).toBe('no-referrer')
  expect(field('Name').value).toBe('Kite')
  expect(field('Price').value).toBe('12.50')
  expect(screen.getByText('Check these before saving.')).toBeTruthy()
  expect(posts('/admin/details')[0].body).toEqual({ url: 'https://example.com/kite' })
})

test('filling in never replaces what was typed, and says what is still empty', async () => {
  const reply = deferred()
  await fill(reply.promise)
  expect(button('Save').disabled).toBe(true)
  type('Name', 'My kite')
  reply.resolve(json({ name: 'Kite', priceCents: null, imageUrl: null }))

  expect(await screen.findByText('Still empty: price, picture. Check the rest before saving.')).toBeTruthy()
  expect(field('Name').value).toBe('My kite')
  expect(button('Save').disabled).toBe(false)
})

test.each([
  ['a server error page', () => new Response('<html>', { status: 500 })],
  ['a non-JSON reply', () => new Response('<html>', { status: 200 })],
])('filling in on %s says it could not', async (_, reply) => {
  await fill(reply())

  expect(await screen.findByText(NO_DETAILS)).toBeTruthy()
  expect(button('Save').disabled).toBe(false)
})

test('a slow lookup is dropped when the store link changes', async () => {
  const reply = deferred()
  await fill(reply.promise)
  type('Store link', 'https://example.com/other')
  expect(button('Save').disabled).toBe(false)

  reply.resolve(json(found))
  await settle()

  expect(field('Name').value).toBe('')
  expect(field('Picture address').value).toBe('')
})

test('a preview that does not load says so', async () => {
  await openAdd()
  type('Picture address', 'https://img.example.com/blocked.jpg')
  fireEvent.error(screen.getByRole('img', { name: 'Picture preview' }))
  expect(screen.getByText('That picture does not load. Copy the image and paste it below.')).toBeTruthy()
})

const PASTE = 'If there is no picture yet, copy the image and paste it here.'

const clipboard = (file: File | null) => ({
  clipboardData: {
    items: file
      ? [{ kind: 'file', type: file.type, getAsFile: () => file }]
      : [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
  },
})

const image = () => new File(['hello'], 'x.png', { type: 'image/png' })

test('a pasted image is uploaded and fills the image address', async () => {
  on('POST /admin/picture/upload', json({ imageUrl: '/api/uploads/abc.jpg' }))
  await openAdd()
  const area = screen.getByRole('textbox', { name: PASTE })
  expect(area.getAttribute('contenteditable')).toBe('true')

  fireEvent.paste(area, clipboard(image()))

  await waitFor(() => expect(field('Picture address').value).toBe('/api/uploads/abc.jpg'))
  expect(posts('/admin/picture/upload')[0].body).toEqual({ data: 'aGVsbG8=' })
  expect(screen.getByRole('img', { name: 'Picture preview' }).getAttribute('src')).toBe('/api/uploads/abc.jpg')
})

test('a paste without an image does nothing to the address', async () => {
  await openAdd()
  type('Picture address', 'https://img.example.com/old.jpg')
  fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(null))

  expect(field('Picture address').value).toBe('https://img.example.com/old.jpg')
  expect(posts('/admin/picture/upload')).toHaveLength(0)
})

test('a refused upload shows the server message and keeps the address', async () => {
  on('POST /admin/picture/upload', json({ error: 'data must be a picture' }, 422))
  await openAdd()
  type('Picture address', 'https://img.example.com/old.jpg')
  fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(image()))

  expect(await screen.findByText('data must be a picture')).toBeTruthy()
  expect(field('Picture address').value).toBe('https://img.example.com/old.jpg')
})

test('an image over 5 MB is not uploaded', async () => {
  await openAdd()
  const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
  fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(big))
  expect(await screen.findByText('That picture is too large. The limit is 5 MB.')).toBeTruthy()
  expect(posts('/admin/picture/upload')).toHaveLength(0)
})

test('save waits for an upload to finish', async () => {
  on('POST /admin/picture/upload', new Promise<Response>(() => {}))
  await openAdd()
  fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(image()))
  expect(button('Save').disabled).toBe(true)
})

test('people can be added and renamed', async () => {
  on(
    'GET /admin/people',
    json(people),
    json([...people, { id: 3, name: 'Dad', isOwner: false }]),
    json([...people, { id: 3, name: 'Father', isOwner: false }]),
  )
  on('POST /admin/people', json({ id: 3, name: 'Dad', isOwner: false }, 201))
  on('POST /admin/people/3', json({ id: 3, name: 'Father', isOwner: false }))
  show('/admin/people')
  await screen.findByText('Grandma')

  type('New person', 'Dad')
  expect(field('New person').maxLength).toBe(100)
  fireEvent.click(button('Add person'))
  await screen.findByText('Dad')
  expect(field('New person').value).toBe('')
  expect(posts('/admin/people')[0].body).toEqual({ name: 'Dad' })

  fireEvent.click(button('Rename Dad'))
  type('Name for Dad', 'Father')
  fireEvent.click(button('Save'))
  await screen.findByText('Father')
  expect(posts('/admin/people/3')[0].body).toEqual({ name: 'Father' })
})

test('a refused person keeps the typed name', async () => {
  on('POST /admin/people', json({ error: 'name is required' }, 422))
  show('/admin/people')
  await screen.findByText('Grandma')
  type('New person', '   ')
  fireEvent.click(button('Add person'))
  expect((await screen.findByRole('alert')).textContent).toBe('name is required')
  expect(field('New person').value).toBe('   ')
})

function deferred() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((r) => (resolve = r))
  return { promise, resolve }
}

/** Lets a reply that has arrived be handled, including reading its body. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

const paste = () => fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(image()))

async function startUpload() {
  const reply = deferred()
  on('POST /admin/picture/upload', reply.promise)
  await openAdd()
  type('Store link', 'https://example.com/kite')
  paste()
  await waitFor(() => expect(posts('/admin/picture/upload')).toHaveLength(1))
  return reply
}

const late = {
  success: () => json({ imageUrl: 'https://img.example.com/late.jpg' }),
  failure: () => json({ error: 'late failure' }, 422),
}

test.each(['success', 'failure'] as const)('a slow upload %s does not overwrite a newly typed address', async (outcome) => {
  const reply = await startUpload()
  type('Picture address', 'https://img.example.com/typed.jpg')
  expect(button('Save').disabled).toBe(false)

  reply.resolve(late[outcome]())
  await settle()

  expect(field('Picture address').value).toBe('https://img.example.com/typed.jpg')
  expect(screen.queryByText('late failure')).toBeNull()
})

test('a slow upload is dropped when the store link changes', async () => {
  const reply = await startUpload()
  type('Store link', 'https://example.com/other')
  expect(button('Save').disabled).toBe(false)

  reply.resolve(late.success())
  await settle()

  expect(field('Picture address').value).toBe('')
})

test('an older upload neither wins nor ends the wait for a newer one', async () => {
  const older = await startUpload()
  type('Picture address', '')
  type('Store link', 'https://example.com/other')
  const newer = deferred()
  on('POST /admin/picture/upload', newer.promise)
  paste()
  await waitFor(() => expect(posts('/admin/picture/upload')).toHaveLength(2))

  older.resolve(late.success())
  await settle()
  expect(field('Picture address').value).toBe('')
  expect(button('Save').disabled).toBe(true)

  newer.resolve(json({ imageUrl: 'https://img.example.com/new.jpg' }))
  await waitFor(() => expect(field('Picture address').value).toBe('https://img.example.com/new.jpg'))
  expect(button('Save').disabled).toBe(false)
})

test.each(['success', 'failure'] as const)('Save waits for an upload, and works again after %s', async (outcome) => {
  const reply = await startUpload()
  expect(button('Save').disabled).toBe(true)

  reply.resolve(late[outcome]())

  await waitFor(() => expect(button('Save').disabled).toBe(false))
})

test('editing the address clears the picture error', async () => {
  on('POST /admin/picture/upload', json({ error: 'data must be a picture' }, 422))
  await openAdd()
  paste()
  await screen.findByText('data must be a picture')
  type('Picture address', 'h')
  expect(screen.queryByText('data must be a picture')).toBeNull()
})

/** The message must be in the bar that sticks to the bottom of the screen, after the content. */
function expectToast(alert: HTMLElement, before: Element) {
  expect(alert.closest('.toast')).toBeTruthy()
  expect(before.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
}

test.each(['Duplicate', 'Remove'])('a failed %s is reported where it can be seen', async (action) => {
  vi.stubGlobal('confirm', () => true)
  await showGifts()
  fireEvent.click(button(`${action} Headphones`))
  expectToast(await screen.findByRole('alert'), screen.getByRole('article', { name: 'Wool socks' }))
})

test('a failed add of a person is reported where it can be seen', async () => {
  show('/admin/people')
  await screen.findByText('Grandma')
  type('New person', 'Dad')
  fireEvent.click(button('Add person'))
  expectToast(await screen.findByRole('alert'), button('Add person'))
})

test('"Show removed" cannot be changed while an action is in flight', async () => {
  const reply = deferred()
  on('POST /admin/gifts/10/duplicate', reply.promise)
  await showGifts()
  fireEvent.click(button('Duplicate Headphones'))
  expect(field('Show removed').disabled).toBe(true)
  reply.resolve(json(ownerGift({ id: 12 }), 201))
  await waitFor(() => expect(field('Show removed').disabled).toBe(false))
})

/** jsdom has no canvas, so these stand in for the parts used to redraw a picture. */
function stubCanvas(size: { width: number; height: number }, output: Blob | null = new Blob(['small'])) {
  const bitmap = { ...size, close: vi.fn() }
  const createBitmap = vi.fn(async () => bitmap)
  vi.stubGlobal('createImageBitmap', createBitmap)
  const drawn: unknown[][] = []
  const context = {
    fillStyle: '',
    fillRect: (...args: number[]) => drawn.push(['fillRect', context.fillStyle, ...args]),
    drawImage: (...args: unknown[]) => drawn.push(['drawImage', ...args]),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
  const exported: unknown[] = []
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    done,
    type,
    quality,
  ) {
    exported.push([this.width, this.height, type, quality])
    done(output)
  })
  return { bitmap, createBitmap, drawn, exported }
}

async function pasteAndWait(file: File = image()) {
  on('POST /admin/picture/upload', json({ imageUrl: '/api/uploads/abc.jpg' }))
  await openAdd()
  fireEvent.paste(screen.getByRole('textbox', { name: PASTE }), clipboard(file))
  await waitFor(() => expect(field('Picture address').value).toBe('/api/uploads/abc.jpg'))
}

test('a pasted picture is turned upright, shrunk to 800 px and sent as a JPEG on white', async () => {
  const canvas = stubCanvas({ width: 3000, height: 4000 })
  const file = image()
  await pasteAndWait(file)

  expect(canvas.createBitmap).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' })
  expect(canvas.drawn).toEqual([
    ['fillRect', '#fff', 0, 0, 600, 800],
    ['drawImage', canvas.bitmap, 0, 0, 600, 800],
  ])
  expect(canvas.exported).toEqual([[600, 800, 'image/jpeg', 0.85]])
  expect(posts('/admin/picture/upload')[0].body).toEqual({ data: btoa('small') })
  expect(canvas.bitmap.close).toHaveBeenCalled()
})

test('a small picture is not enlarged', async () => {
  const canvas = stubCanvas({ width: 320, height: 200 })
  await pasteAndWait()
  expect(canvas.exported).toEqual([[320, 200, 'image/jpeg', 0.85]])
})

test.each([
  ['it cannot be read', () => vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('bad')))],
  ['there is no canvas', () => vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)],
  ['nothing is exported', () => stubCanvas({ width: 10, height: 10 }, null)],
])('a picture is sent as it is when %s', async (_, spoil) => {
  stubCanvas({ width: 10, height: 10 })
  spoil()
  await pasteAndWait()
  expect(posts('/admin/picture/upload')[0].body).toEqual({ data: 'aGVsbG8=' })
})

test('a large photo that shrinks enough is sent', async () => {
  stubCanvas({ width: 4000, height: 3000 })
  await pasteAndWait(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }))
  expect(posts('/admin/picture/upload')[0].body).toEqual({ data: btoa('small') })
})

test('the gift list shows each priority', async () => {
  on('GET /admin/gifts', json([ownerGift({ priority: 5 }), otherGift({ priority: 1 })]))
  await showGifts()
  expect(card('Headphones').getByText('Highest priority')).toBeTruthy()
  expect(card('Wool socks').getByText('Lowest priority')).toBeTruthy()
})

test('a new gift starts at Medium priority, and another can be chosen', async () => {
  on('POST /admin/gifts', json(ownerGift({ id: 12 }), 201))
  await openAdd()
  expect(field('Priority').value).toBe('3')
  expect([...field('Priority').querySelectorAll('option')].map((o) => o.textContent)).toEqual([
    'Highest',
    'High',
    'Medium',
    'Low',
    'Lowest',
  ])
  type('Name', 'Kite')
  type('Priority', '4')
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts')[0].body).toMatchObject({ priority: 4 })
})

test('editing starts from the priority the gift has', async () => {
  on('GET /admin/gifts', json([ownerGift({ priority: 2 })]))
  on('POST /admin/gifts/10', json(ownerGift({ priority: 2 })))
  await openEdit('Headphones')
  expect(field('Priority').value).toBe('2')
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts/10')[0].body).toMatchObject({ priority: 2 })
})

test('each gift in the list carries its priority for coloring', async () => {
  on('GET /admin/gifts', json([ownerGift({ priority: 5 }), otherGift({ priority: 1 })]))
  await showGifts()
  expect(screen.getByRole('article', { name: 'Headphones' }).dataset.priority).toBe('5')
  expect(screen.getByRole('article', { name: 'Wool socks' }).dataset.priority).toBe('1')
})

const articles = () => screen.queryAllByRole('article').map((a) => a.getAttribute('aria-label'))

test('gifts can be found by name or person', async () => {
  await showGifts()
  type('Search gifts', ' SOCK ')
  expect(articles()).toEqual(['Wool socks'])
  type('Search gifts', '')
  type('Wished by', '1')
  expect(articles()).toEqual(['Headphones'])
  type('Search gifts', 'sock')
  expect(articles()).toEqual([])
  expect(screen.getByText('No gifts match.')).toBeTruthy()
})

test('the filter is kept after editing a gift', async () => {
  await showGifts()
  type('Search gifts', 'sock')
  fireEvent.click(button('Edit Wool socks'))
  fireEvent.click(button('Cancel'))
  expect(field('Search gifts').value).toBe('sock')
  expect(articles()).toEqual(['Wool socks'])
})

test('a new gift can be put on lists', async () => {
  on('POST /admin/gifts', json(ownerGift({ id: 12 }), 201))
  await openAdd()
  expect(screen.getByRole('group', { name: 'Add to lists' })).toBeTruthy()
  expect(screen.queryByRole('checkbox', { name: 'Last year' })).toBeNull()

  type('Name', 'Kite')
  fireEvent.click(screen.getByRole('checkbox', { name: 'For Dad' }))
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts')[0].body.listIds).toEqual([5])

  fireEvent.click(button('Add a gift'))
  type('Name', 'Ball')
  fireEvent.click(screen.getByRole('checkbox', { name: 'For Dad' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'For Dad' }))
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts')[1].body).not.toHaveProperty('listIds')
})

test('editing offers no lists', async () => {
  await openEdit('Headphones')
  expect(screen.queryByRole('checkbox', { name: 'For Dad' })).toBeNull()
})

test('a refused list keeps what was typed', async () => {
  on('POST /admin/gifts', json({ error: 'listIds must be lists that are not archived' }, 422))
  await openAdd()
  type('Name', 'Kite')
  fireEvent.click(screen.getByRole('checkbox', { name: 'For Dad' }))
  fireEvent.click(button('Save'))

  expect((await screen.findByRole('alert')).textContent).toBe('listIds must be lists that are not archived')
  expect(field('Name').value).toBe('Kite')
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'For Dad' }).checked).toBe(true)
})

test('adding a gift clears the filter', async () => {
  on('POST /admin/gifts', json(ownerGift({ id: 12 }), 201))
  await showGifts()
  type('Search gifts', 'sock')
  fireEvent.click(button('Add a gift'))
  type('Name', 'Kite')
  fireEvent.click(button('Save'))
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(field('Search gifts').value).toBe('')
})

test('only a removed gift can be deleted forever, after the same question for every gift', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  on('GET /admin/gifts?removed=1', json([ownerGift({ removed: true }), otherGift({ removed: true }), ownerGift({ id: 12, name: 'Kite' })]))
  await showGifts()
  expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull()
  fireEvent.click(field('Show removed'))
  await screen.findByRole('article', { name: 'Kite' })
  expect(screen.queryByRole('button', { name: 'Delete Kite forever' })).toBeNull()

  fireEvent.click(button('Delete Headphones forever'))
  fireEvent.click(button('Delete Wool socks forever'))

  const question = 'Delete this gift forever? This cannot be undone. Anyone who bought it will no longer see it.'
  expect(confirm.mock.calls).toEqual([[question], [question]])
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
})

test('confirming deletes the removed gift and reloads', async () => {
  vi.stubGlobal('confirm', () => true)
  on('GET /admin/gifts?removed=1', json([ownerGift({ removed: true }), otherGift()]), json([otherGift()]))
  on('POST /admin/gifts/10/delete', json({ deleted: true }))
  await showGifts()
  fireEvent.click(field('Show removed'))

  fireEvent.click(await screen.findByRole('button', { name: 'Delete Headphones forever' }))

  await waitFor(() => expect(screen.queryByRole('article', { name: 'Headphones' })).toBeNull())
  expect(posts('/admin/gifts/10/delete')[0].body).toEqual({})
})

test('a person who can be deleted is, after asking', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  const dad = { id: 3, name: 'Dad', isOwner: false, deletable: true }
  on('GET /admin/people', json([...people, dad]), json(people))
  on('POST /admin/people/3/delete', json({ deleted: true }))
  show('/admin/people')
  await screen.findByText('Dad')
  expect(screen.queryByRole('button', { name: 'Delete Sam forever' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Delete Grandma forever' })).toBeNull()

  fireEvent.click(button('Delete Dad forever'))
  expect(confirm).toHaveBeenCalledWith('Delete this person forever? This cannot be undone.')
  expect(posts('/admin/people/3/delete')).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(button('Delete Dad forever'))
  await waitFor(() => expect(screen.queryByText('Dad')).toBeNull())
  expect(posts('/admin/people/3/delete')[0].body).toEqual({})
})

const tick = (name: string) => fireEvent.click(field(`Select ${name}`))

test('selecting hides the other actions, and Cancel brings them back', async () => {
  await showGifts()
  fireEvent.click(button('Select gifts'))

  expect(screen.queryByRole('button', { name: /^(Edit|Duplicate|Remove Headphones|Add a gift)/ })).toBeNull()
  expect(button('Remove gifts').disabled).toBe(true)
  tick('Headphones')
  expect(button('Remove 1 gift').disabled).toBe(false)

  fireEvent.click(button('Cancel'))
  expect(screen.queryByLabelText('Select Headphones')).toBeNull()
  expect(button('Edit Headphones')).toBeTruthy()
  fireEvent.click(button('Select gifts'))
  expect(field('Select Headphones').checked).toBe(false)
})

test('the ticked gifts are removed together after one question', async () => {
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  on('GET /admin/gifts', json([ownerGift(), otherGift()]), json([]))
  on('POST /admin/gifts/remove', json({ removed: true }))
  await showGifts()
  fireEvent.click(button('Select gifts'))
  tick('Headphones')
  tick('Wool socks')

  fireEvent.click(button('Remove 2 gifts'))
  expect(confirm.mock.calls).toEqual([['Remove 2 gifts? They will no longer appear on lists.']])
  expect(posts('/admin/gifts/remove')).toHaveLength(0)

  confirm.mockReturnValue(true)
  fireEvent.click(button('Remove 2 gifts'))
  await screen.findByText('No gifts yet.')
  expect(posts('/admin/gifts/remove')[0].body).toEqual({ giftIds: [10, 11] })
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
})

test('a filter unticks what it hides', async () => {
  await showGifts()
  fireEvent.click(button('Select gifts'))
  tick('Headphones')
  tick('Wool socks')

  type('Search gifts', 'wool')
  expect(button('Remove 1 gift')).toBeTruthy()
  type('Search gifts', '')

  expect(field('Select Headphones').checked).toBe(false)
  expect(field('Select Wool socks').checked).toBe(true)
})

test('a removed gift cannot be ticked', async () => {
  on('GET /admin/gifts?removed=1', json([ownerGift(), otherGift({ removed: true })]))
  await showGifts()
  fireEvent.click(field('Show removed'))
  await screen.findByRole('article', { name: 'Wool socks' })
  fireEvent.click(button('Select gifts'))

  expect(screen.queryByLabelText('Select Wool socks')).toBeNull()
  expect(field('Select Headphones')).toBeTruthy()
})

test('a removal that fails is reported and the ticks stay', async () => {
  vi.stubGlobal('confirm', () => true)
  await showGifts()
  fireEvent.click(button('Select gifts'))
  tick('Headphones')

  fireEvent.click(button('Remove 1 gift'))

  expect((await screen.findByRole('alert')).textContent).toBe('That may not have saved. Check the list before trying again.')
  await waitFor(() => expect(button('Remove 1 gift').disabled).toBe(false))
  expect(field('Select Headphones').checked).toBe(true)
})

test('the second store link is shown when editing and sent when saved', async () => {
  on('GET /admin/gifts', json([ownerGift({ secondUrl: 'https://target.example/a' })]))
  on('POST /admin/gifts/10', json(ownerGift()))
  show('/admin/gifts')
  fireEvent.click(await screen.findByRole('button', { name: /^Edit/ }))
  expect(field('Second store link').value).toBe('https://target.example/a')
  expect(field('Second store link').maxLength).toBe(2000)

  type('Second store link', 'https://target.example/b')
  fireEvent.click(button('Save'))

  await screen.findByRole('button', { name: 'Add a gift' })
  expect(posts('/admin/gifts/10')[0].body.secondUrl).toBe('https://target.example/b')
})

const checked = (status: string, oldCents: number | null, priceCents: number | null) =>
  json({ status, oldCents, priceCents })

test('checking prices goes through the gifts with links and lists what changed', async () => {
  on(
    'GET /admin/gifts',
    json([
      ownerGift(),
      otherGift({ url: 'https://example.com/socks' }),
      otherGift({ id: 12, name: 'Kite', url: 'https://example.com/kite' }),
      otherGift({ id: 13, name: 'Mug', url: 'https://example.com/mug' }),
      otherGift({ id: 14, name: 'No link' }),
      otherGift({ id: 15, name: 'Gone', url: 'https://example.com/gone', removed: true }),
    ]),
  )
  on('POST /admin/gifts/10/price', checked('changed', 1999, 2499))
  on('POST /admin/gifts/11/price', checked('changed', null, 800))
  on('POST /admin/gifts/12/price', checked('same', 500, 500))
  on('POST /admin/gifts/13/price', json({ error: 'No' }, 500))
  show('/admin/gifts')
  fireEvent.click(await screen.findByRole('button', { name: 'Check prices' }))

  const report = within(await screen.findByRole('region', { name: 'Price check' }))
  await report.findByRole('button', { name: 'Close' })
  expect(report.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Headphones: $19.99 → $24.99',
    'Wool socks: no price → $8.00',
  ])
  expect(report.getByText('1 price is the same.')).toBeTruthy()
  expect(report.getByText('Could not check: Mug')).toBeTruthy()
  expect(calls.filter((call) => call.method === 'POST').map((call) => call.path)).toEqual(
    [10, 11, 12, 13].map((id) => `/admin/gifts/${id}/price`),
  )

  fireEvent.click(report.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('region', { name: 'Price check' })).toBeNull()
})

test('a price check shows progress, holds other changes and can be stopped', async () => {
  let answer = (_: Response) => {}
  on('GET /admin/gifts', json([ownerGift(), otherGift({ url: 'https://example.com/socks' })]))
  on('POST /admin/gifts/10/price', new Promise<Response>((resolve) => (answer = resolve)))
  show('/admin/gifts')
  fireEvent.click(await screen.findByRole('button', { name: 'Check prices' }))

  expect(await screen.findByText('Checking price 1 of 2...')).toBeTruthy()
  expect(button('Edit Headphones').disabled).toBe(true)
  expect(button('Check prices').disabled).toBe(true)

  fireEvent.click(button('Stop'))
  answer(checked('same', 1999, 1999))

  expect(await screen.findByText('Stopped after 1 of 2.')).toBeTruthy()
  expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1)
  expect(button('Edit Headphones').disabled).toBe(false)
})

test('there is no price check without a link to read', async () => {
  on('GET /admin/gifts', json([otherGift()]))
  show('/admin/gifts')
  await screen.findByRole('button', { name: 'Add a gift' })
  expect(screen.queryByRole('button', { name: 'Check prices' })).toBeNull()
})
