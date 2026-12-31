import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { adminRoutes } from './AdminLayout'

type Call = { path: string; body: any }

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

const gift = (id: number, name: string, tags: string[]) => ({
  id, personId: 1, personName: 'Sam', isOwnerWish: true, name, quantity: 1, priority: 3,
  url: null, priceCents: null, imageUrl: null, notes: null, removed: false, tags,
})

let posts: Call[] = []
let tags: { id: number; name: string; gifts: number }[] = []
let gifts: ReturnType<typeof gift>[] = []

beforeEach(() => {
  posts = []
  tags = [{ id: 1, name: 'Bass', gifts: 1 }, { id: 2, name: 'Books', gifts: 1 }, { id: 3, name: 'Book', gifts: 0 }]
  gifts = [gift(10, 'Strap', ['Bass']), gift(11, 'Novel', ['Books'])]
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^\/api/, '')
    if (init?.method === 'POST') {
      const body = JSON.parse(init.body as string)
      posts.push({ path, body })
      if (path === '/admin/tags/2' && !body.merge && body.name === 'Book') return json({ error: 'taken' }, 409)
      return json({})
    }
    const replies: Record<string, unknown> = {
      '/admin/session': { admin: true },
      '/admin/people': [{ id: 1, name: 'Sam', isOwner: true }],
      '/admin/lists': [],
      '/admin/gifts': gifts,
      '/admin/tags': tags,
    }
    return json(replies[path])
  }))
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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const pressed = (name: string) => button(name).getAttribute('aria-pressed')
const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
const enter = (name: string) => fireEvent.keyDown(screen.getByLabelText(name), { key: 'Enter' })

async function show() {
  render(
    <MemoryRouter initialEntries={['/admin/gifts']}>
      <Routes>{adminRoutes}</Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('article', { name: 'Strap' })
}

async function edit(name: string) {
  await show()
  fireEvent.click(button(`Edit ${name}`))
  await screen.findByRole('button', { name: 'Books' })
}

const saved = async () => {
  fireEvent.click(button('Save'))
  await waitFor(() => expect(posts.some((post) => post.path === '/admin/gifts/10')).toBe(true))
  return posts.find((post) => post.path === '/admin/gifts/10')!.body.tags
}

test('saves tags tapped on and off, added with Enter, and typed but not added', async () => {
  await edit('Strap')
  expect(pressed('Bass')).toBe('true')
  fireEvent.click(button('Bass'))
  fireEvent.click(button('Books'))
  type('New tag', 'Music')
  enter('New tag')
  expect(posts).toEqual([])
  expect(pressed('Music')).toBe('true')
  type('New tag', 'gear')
  expect(await saved()).toEqual(['Books', 'Music', 'gear'])
})

test('typing an existing tag in other capitals picks that tag', async () => {
  await edit('Strap')
  type('New tag', 'books')
  fireEvent.click(button('Add'))
  expect(pressed('Books')).toBe('true')
  expect(await saved()).toEqual(['Bass', 'Books'])
})

const openEditor = async () => {
  await edit('Strap')
  fireEvent.click(button('Edit tags'))
  return within(screen.getByRole('dialog', { name: 'Edit tags' }))
}

test('renaming a tag moves the open gift\'s choice with it', async () => {
  const editor = await openEditor()
  fireEvent.click(editor.getByRole('button', { name: 'Rename Bass' }))
  type('New name for Bass', 'Music')
  tags = [{ id: 1, name: 'Music', gifts: 1 }, ...tags.slice(1)]
  enter('New name for Bass')
  await editor.findByRole('button', { name: 'Rename Music' })
  expect(posts).toEqual([{ path: '/admin/tags/1', body: { name: 'Music' } }])
  expect(pressed('Music')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Bass' })).toBeNull()
})

test('merges into an existing tag only after asking', async () => {
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const editor = await openEditor()
  fireEvent.click(editor.getByRole('button', { name: 'Rename Books' }))
  type('New name for Books', 'Book')
  fireEvent.click(editor.getByRole('button', { name: 'Save name' }))
  await editor.findByRole('button', { name: 'Rename Books' })
  expect(posts).toHaveLength(1)

  ask.mockReturnValue(true)
  fireEvent.click(editor.getByRole('button', { name: 'Rename Books' }))
  type('New name for Books', 'Book')
  fireEvent.click(editor.getByRole('button', { name: 'Save name' }))
  await waitFor(() => expect(posts.at(-1)?.body).toEqual({ name: 'Book', merge: true }))
})

test('removes a tag only after asking', async () => {
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const editor = await openEditor()
  fireEvent.click(editor.getByRole('button', { name: 'Remove tag Bass' }))
  expect(ask).toHaveBeenCalledWith('Remove the tag "Bass" from 1 gift? The gifts stay.')
  expect(posts).toEqual([])

  ask.mockReturnValue(true)
  tags = tags.slice(1)
  fireEvent.click(editor.getByRole('button', { name: 'Remove tag Bass' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Bass' })).toBeNull())
  expect(posts).toEqual([{ path: '/admin/tags/1/remove', body: {} }])
})

test('gift cards show tags and the filter narrows by one', async () => {
  await show()
  expect(within(screen.getByRole('article', { name: 'Strap' })).getByText('Tags: Bass')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'Books' } })
  expect(screen.queryByRole('article', { name: 'Strap' })).toBeNull()
  expect(screen.getByRole('article', { name: 'Novel' })).toBeTruthy()
})

test('the filter lets go of a tag that was renamed away', async () => {
  await show()
  fireEvent.change(screen.getByLabelText('Tag'), { target: { value: 'Books' } })
  fireEvent.click(button('Edit Novel'))
  gifts = [gifts[0], gift(11, 'Novel', ['Reading'])]
  fireEvent.click(button('Cancel'))
  expect(await screen.findByRole('article', { name: 'Strap' })).toBeTruthy()
  expect(await screen.findByText('Tags: Reading')).toBeTruthy()
})
