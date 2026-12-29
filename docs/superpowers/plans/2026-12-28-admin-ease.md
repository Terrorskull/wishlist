# Admin Ease Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the admin area easier to use: gift changes save at once, a list can be copied, gifts can be searched, and a new gift can go straight onto lists.

**Architecture:** Two small API additions (copy a list, `listIds` on a new gift) and front-end changes in `web/src/admin/`. No database changes.

**Tech Stack:** React (Vite, TypeScript), Vitest with Testing Library; plain PHP 8.5 with PDO, PHPUnit; MySQL 5.7.

**Spec:** `docs/superpowers/specs/2026-12-28-improvements-design.md` (stage 1)

## Global Constraints

- Branch `feat/admin-ease`. Conventional Commits, no attribution lines. No em dashes in new text.
- Do not edit `version.txt`, `.release-please-manifest.json` or `CHANGELOG.md`.
- SQL must work on Percona 5.7: no window functions, CTEs or `CHECK`.
- Privacy rule: for the owner's own wishes, admin responses, warnings and errors never reveal or depend on purchases. None of the new code reads `purchases`.
- Each task also updates `docs/superpowers/specs/2026-12-26-wishlist-design.md` for the behavior it changes, in the same commit.
- Front-end tests: `npm --prefix web test -- --run`. Build: `npm --prefix web run build`.
- API tests (build first): `docker compose up -d --wait`, then `MSYS_NO_PATHCONV=1 docker compose exec -w /srv/app web-test vendor/bin/phpunit`.
- Run all of these once before Task 1. They must pass.

## Review Focus

1. A save works or fails but the reload after it fails: another tap would send an outdated set of gifts. The gift buttons stay off until the page reloads (Task 1).
2. After "Copy list", the old list must not show under the new list's address, where its buttons would act on the copy (Task 2).
3. Copying a list with a 200-character title still works, with the title cut to 200 (Task 2).
4. A gift added while a search or person filter is on must not seem to vanish: the filter clears (Task 4).
5. A list archived while the gift form is open: the save is refused, no gift is created and what was typed stays (Task 4).

---

### Task 1: Gift changes save at once

**Files:**
- Modify: `web/src/admin/ListDetail.tsx`, `web/src/theme.css` (drop the `.savebar` rules)
- Test: `web/src/admin/lists.test.tsx`

**Interfaces:**
- Consumes: the existing `act(path: string, body: object): Promise<boolean>`.
- Produces: `saveGifts(ids: number[]): void`, called by Add, Take off, Up and Down. The `giftIds` state, `unsaved` and the "Save gifts" bar are gone. The four gift buttons are disabled when `busy || failed`.

- [ ] **Step 1: Rewrite the tests that use "Save gifts"**

| Test now | Becomes |
|---|---|
| `choosing gifts posts ids in the shown order` | `each gift change is saved at once, in the shown order`: after `Add Kite`, one POST with `{ giftIds: [10, 11, 12] }`; no button named `Save gifts` ever |
| `moving down reorders...` | `moving down saves the new order`: POST body `{ giftIds: [11, 10] }` |
| `a refused gift choice drops...` | `a refused gift change shows why and what the server has`: alert `Unknown or removed gift`, `chosen()` equals `['Headphones']` |
| `the gift choice survives logging in again` | `a change made after the login ran out is not kept`: after logging in, `chosen()` equals the server's `['Headphones', 'Wool socks']` |
| `unsaved gift and title changes survive another action` | `an unsaved title survives another action` |
| `nothing else can be changed while a save is on its way` | same names without `Save gifts`; the POST starts on `Add Kite` |
| `an added gift joins its priority group...` | POST on `Add Kite` with `{ giftIds: [12, 10, 11] }`, then `chosen()` equals `['Kite', 'Headphones', 'Wool socks']` |

Add:

```tsx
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
```

- [ ] **Step 2: Run the front-end tests.** Expected: the rewritten and new tests FAIL.
- [ ] **Step 3: Make the change in `ListDetail.tsx`.** `chosen` comes from `list.gifts` alone.
- [ ] **Step 4: Run tests and build.** Expected: PASS.
- [ ] **Step 5: Spec and commit:** `feat: save a list's gift changes at once`

---

### Task 2: Copy a list

**Files:**
- Modify: `api/index.php`, `api/src/lists.php`, `api/src/gifts.php`, `web/src/admin/ListDetail.tsx`
- Test: `tests/api/ListsTest.php`, `web/src/admin/lists.test.tsx`

**Interfaces:**
- Produces: `copy_gift(array $gift): string` in `gifts.php` (takes a `gifts` row, returns the new id; `duplicate_gift` uses it too).
- Produces: `POST /admin/lists/{id}/copy` → `copy_list(string $id): never`, 201 with `present_list()` of the new list.

- [ ] **Step 1: Write the failing API tests.** Add `['POST', '/admin/lists/1/copy']` to `routes()`, a 404 line in `testUnknownListIsNotFound`, and:

```php
public function testCopyMakesANewListWithFreshGifts(): void
{
    $this->login();
    $person = $this->addPerson();
    $gifts = [$this->addGift(2, 'Kite', $person, 3), $this->addGift(1, 'Mug', $person, 5), $this->addGift(1, 'Gone', $person)];
    $source = $this->addList($gifts, 'Christmas');
    $this->setMine($source, $gifts[0], 2);
    $this->request('POST', "/admin/gifts/{$gifts[2]}/remove");
    $this->db()->exec("UPDATE lists SET theme = 'snow', is_public = 1, archived_at = UTC_TIMESTAMP()");

    $response = $this->request('POST', "/admin/lists/{$source['id']}/copy");

    self::assertSame(201, $response['status']);
    $copy = $response['body'];
    self::assertSame(['Copy of Christmas', 'snow', false, false], [$copy['title'], $copy['theme'], $copy['public'], $copy['archived']]);
    self::assertNotSame($source['token'], $copy['token']);
    $copied = $this->request('GET', "/admin/lists/{$copy['id']}")['body']['gifts'];
    self::assertSame(['Mug', 'Kite'], array_column($copied, 'name'));
    self::assertSame([], array_intersect($gifts, array_column($copied, 'id')));
    self::assertSame([0, 0], array_column($copied, 'bought'));
    self::assertSame('2', (string) $this->db()->query('SELECT SUM(quantity) FROM purchases')->fetchColumn());
}
```

Also:
- `testCopyShowsNothingAboutPurchasesOfYourOwnWishes`: two lists, each with one owner gift of quantity 2, one gift bought. Copy both. Drop `id` and `token` from each reply and from each copy's detail (list and gift level): the two are identical.
- `testCopyCutsALongTitle`: title `str_repeat('é', 200)` gives a title with `mb_strlen` 200 that starts `Copy of é`.

- [ ] **Step 2: Run phpunit.** Expected: the new tests FAIL with 404.
- [ ] **Step 3: Implement `copy_gift` and `copy_list`, and register the route.** One transaction. Title: `mb_substr("Copy of $title", 0, 200)`. Same `person_id` and `theme`, `new_token()`. Gifts: those on the list with `removed_at IS NULL`, ordered `g.priority DESC, lg.position, g.id`, positions 0, 1, 2.
- [ ] **Step 4: Run phpunit.** Expected: PASS.
- [ ] **Step 5: Write the failing front-end test**

```tsx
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
```

- [ ] **Step 6: Run it.** Expected: FAIL, no button `Copy list`.
- [ ] **Step 7: Implement.** A `button.undo` "Copy list" in the toolbar, disabled when busy. On success `navigate(`/admin/lists/${copy.id}`)`; on failure the usual `loggedOut` / `saveError` handling. Make the default export a wrapper that renders the page with `key={id}`, as `pages/SharedList.tsx` does, so no state carries over.
- [ ] **Step 8: Run tests and build.** Expected: PASS.
- [ ] **Step 9: Spec and commit:** `feat: copy a list with fresh gifts`

---

### Task 3: Search and person filter

**Files:**
- Create: `web/src/admin/GiftFilter.tsx`
- Modify: `web/src/admin/Gifts.tsx`, `web/src/admin/ListDetail.tsx`
- Test: `web/src/admin/admin.test.tsx`, `web/src/admin/lists.test.tsx`

**Interfaces:**
- Produces: `type Filter = { search: string; personId: number | null }`, `NO_FILTER: Filter`, `matches(gift: Gift, filter: Filter): boolean`, and default `GiftFilter({ people, value, onChange })`.

Search is a case-insensitive substring of the name, trimmed. Labels: `Search gifts` and `Wished by`, whose first option is `Everyone`. No match: `No gifts match.` On the list page the filter covers "Add gifts" only, never "On this list".

- [ ] **Step 1: Write failing tests**
  - `admin.test.tsx`, `gifts can be found by name or person`: `type('Search gifts', ' SOCK ')` leaves only the article `Wool socks`; clearing it and choosing person `1` leaves only `Headphones`; adding search `sock` shows `No gifts match.`
  - `admin.test.tsx`, `the filter is kept after editing a gift`: search `sock`, Edit, Cancel: the box still holds `sock`.
  - `lists.test.tsx`, `"Add gifts" can be searched`: search `zzz` removes `Add Kite`, shows `No gifts match.`, and `chosen()` is unchanged.
- [ ] **Step 2: Run.** Expected: FAIL, no field `Search gifts`.
- [ ] **Step 3: Implement.** Filter state lives in `Gifts` and in the list page. Show the controls only when there is something to filter. Use the existing `form in-line` classes.
- [ ] **Step 4: Run tests and build.** Expected: PASS.
- [ ] **Step 5: Spec and commit:** `feat: search gifts by name and person`

---

### Task 4: Put a new gift on lists from its form

**Files:**
- Modify: `api/src/gifts.php`, `web/src/admin/Gifts.tsx`, `web/src/admin/GiftForm.tsx`, `web/src/theme.css` (fieldset)
- Test: `tests/api/GiftsTest.php`, `web/src/admin/admin.test.tsx`

**Interfaces:**
- Consumes: `NO_FILTER` (Task 3), the `List` type from `Lists.tsx`.
- Produces: `create_gift` accepts optional `listIds: number[]`, different ids of lists that are not archived, else 422 `listIds must be lists that are not archived`. `GiftForm` gets a `lists: List[]` prop.

- [ ] **Step 1: Write failing API tests**
  - `testANewGiftCanGoOnLists`: two lists, one with a gift at position 0. Create with both ids: it is last on that list and first on the empty one.
  - `testBadListIdsCreateNothing` (data provider: unknown `[999999]`, archived, repeated, text `["1"]`, not a list `{"a":1}`): status 422 and `SELECT COUNT(*) FROM gifts` is 0.
  - `testEditingIgnoresListIds`: update with `listIds` leaves `list_gifts` empty.
- [ ] **Step 2: Run phpunit.** Expected: the first two FAIL.
- [ ] **Step 3: Implement.** Check all ids before writing, then insert the gift and its `list_gifts` rows in one transaction, each at `COALESCE(MAX(position), -1) + 1` for that list.
- [ ] **Step 4: Run phpunit.** Expected: PASS.
- [ ] **Step 5: Write failing front-end tests.** Add `on('GET /admin/lists', json([...]))` to `beforeEach`, with `For Dad` (id 5) and an archived `Last year` (id 4).
  - `a new gift can be put on lists`: checkbox `For Dad` exists, `Last year` does not; ticking it sends `listIds: [5]`. With nothing ticked the body has no `listIds`.
  - `editing offers no lists`: no checkbox `For Dad`.
  - `a refused list keeps what was typed`: POST replies 422 with the message above: alert shows it, `Name` keeps its value, `For Dad` stays ticked.
  - `adding a gift clears the filter`: search `sock`, add a gift, save: `Search gifts` is empty.
- [ ] **Step 6: Run.** Expected: FAIL.
- [ ] **Step 7: Implement.** `Gifts` also fetches `/admin/lists`. In `GiftForm`, for a new gift with at least one active list, a `fieldset` with legend `Add to lists` and one `label.check` per list. `Gifts` resets the filter to `NO_FILTER` when a new gift is saved.
- [ ] **Step 8: Run all tests and build.** Expected: PASS.
- [ ] **Step 9: Spec and commit:** `feat: add a new gift to lists from its form`

---

## After the tasks

Run the site and try each change at phone and desktop widths. Then open a pull request (use the `shipping-a-change` skill). Merging deploys, so that is your call.
