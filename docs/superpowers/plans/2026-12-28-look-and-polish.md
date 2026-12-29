# Look and Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tab and home screen icon, themed cards on the front page, a friendlier dead-link page, and recipient pages that refresh when you come back to them.

**Architecture:** Front end only. Static icons in `web/public/`, the banner art reused on front page cards, and a `visibilitychange` listener on the private list page.

**Tech Stack:** React (Vite, TypeScript), Vitest with Testing Library; PHPUnit for the built site.

**Spec:** `docs/superpowers/specs/2026-12-28-improvements-design.md` (stage 2)

## Global Constraints

- Branch `feat/look-and-polish`. Conventional Commits, no attribution lines. No em dashes in new text.
- Do not edit `version.txt`, `.release-please-manifest.json` or `CHANGELOG.md`.
- Art is our own. Pages load only what the site serves (CSP): no outside fonts or images, no inlined `data:` assets.
- Design for phones first.
- Each task updates `docs/superpowers/specs/2026-12-26-wishlist-design.md` for the behavior it changes, in the same commit.
- Front-end tests: `npm --prefix web test -- --run`. Build: `npm --prefix web run build`.
- API tests (build first): `docker compose up -d --wait`, then `MSYS_NO_PATHCONV=1 docker compose exec -w /srv/app web-test vendor/bin/phpunit`.

## Review Focus

1. A refresh that fails (phone waking with no signal) leaves the list as it was, with no error and the buttons still working (Task 3).
2. A slow refresh that started before "Bought" was tapped must not put the old count back (Task 3).
3. A snowy (light) card on the dark front page stays readable, and its keyboard focus outline is visible (Task 2).
4. A very long list title on a phone wraps inside its card (Task 2).
5. The icon is visible on both light and dark tab bars (Task 1).

---

### Task 1: Icons and the dead-link page

**Files:**
- Create: `web/public/favicon.svg`, `web/public/apple-touch-icon.png`
- Modify: `web/index.html`, `web/src/pages/NotFound.tsx`, `docker-compose.yml`
- Test: `tests/api/ProductionTest.php`, `web/src/pages/PublicList.test.tsx`

`favicon.svg` is the gift box from `web/src/pages/Picture.tsx` (same shapes and colors), cropped square with little margin, transparent. `apple-touch-icon.png` is 180x180: the same box, with margin, on `#2a1f33`, no transparency. Render it with headless Chrome or Edge.

Dead-link wording, under the existing title: `Ask whoever sent it for a new one.` then a link `See the public lists` to `/`.

- [ ] **Step 1: Write failing tests**
  - `ProductionTest::testIconsAreServedAsImages` (data: `/favicon.svg` with `image/svg+xml`, `/apple-touch-icon.png` with `image/png`): status 200, that content type, and `index.html` names the path. For the PNG, `getimagesizefromstring` gives 180 by 180.
  - `PublicList.test.tsx`, extend `a list that is not public is not available`: the text `Ask whoever sent it for a new one.` shows, and link `See the public lists` has href `/`.
- [ ] **Step 2: Run both suites.** Expected: the new assertions FAIL.
- [ ] **Step 3: Implement.** Add the two `<link>` tags (`rel="icon"` with `type="image/svg+xml"`, and `rel="apple-touch-icon"`). Mount both files under `web-test` as the `og-*.png` files are. The link uses the existing `store` class inside a `main.page` with `p.notice`.
- [ ] **Step 4: Build, `docker compose up -d --wait --force-recreate web-test`, run both suites.** Expected: PASS.
- [ ] **Step 5: Spec and commit:** `feat: add a site icon and help on the dead-link page`

---

### Task 2: Themed cards on the front page

**Files:**
- Modify: `web/src/pages/Banner.tsx`, `web/src/pages/Home.tsx`, `web/src/theme.css`
- Test: `web/src/pages/PublicList.test.tsx`

**Interfaces:**
- Produces: `export function ThemeArt({ theme }: { theme?: Theme })` in `Banner.tsx`, used by `Banner` too. Unknown themes fall back to `lights`.

Each card is the link itself, with `data-theme={list.theme}`, a strip of art (96px high on a phone, 120px from 700px) above the title and "Wishes of" line. In `theme.css` the four `:root[data-theme='...']` selectors become `[data-theme='...']`, so a card can carry a theme. There is no `lights` block: a lights card takes the page's colors. The focus outline sits on the page, not the card, so `.public-list:focus-visible` uses `outline-color: #fff`.

- [ ] **Step 1: Write failing test** `each front page card carries its list's theme and art`: two summaries (`snow`, `lights`); each link has `dataset.theme` equal to its theme and contains an `svg`; `document.documentElement.dataset.theme` stays undefined.
- [ ] **Step 2: In the same file, make the older theme assertion wait**: `await waitFor(() => expect(document.documentElement.dataset.theme).toBe('birthday'))`. It failed once under load because the theme is set just after the page draws.
- [ ] **Step 3: Run tests.** Expected: the new test FAILS.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run tests and build.** Expected: PASS.
- [ ] **Step 6: Look at it.** Screenshot the front page with one public list of each theme at 375px and 1000px (headless Chrome against static markup and the built CSS is fine). Do not add data to the development database. Check Review Focus 3 and 4.
- [ ] **Step 7: Spec and commit:** `feat: show each list's theme on the front page`

---

### Task 3: Refresh when the page comes back into view

**Files:**
- Modify: `web/src/pages/SharedList.tsx`
- Test: `web/src/pages/SharedList.test.tsx`

On `visibilitychange`, when `document.visibilityState === 'visible'`, the list has loaded and no purchase is in flight, fetch the list again quietly:

- success replaces the list and clears a failed-load state;
- a 404 shows the not-available page;
- any other failure changes nothing on screen.

Every list fetch and purchase takes a sequence number, and a reply that is no longer the latest is ignored.

- [ ] **Step 1: Write failing tests**, using `fireEvent(document, new Event('visibilitychange'))` and `vi.spyOn(document, 'visibilityState', 'get')` for the hidden case:
  - `coming back to the page shows the latest counts`: second reply has `left: 0`, so `all bought` shows.
  - `a hidden page does not refresh`: one fetch only.
  - `a refresh that fails changes nothing`: rejected fetch; no alert, `Bought Wool socks` still enabled.
  - `no refresh while a purchase is in flight`: hold the POST; the event adds no fetch.
  - `a slow refresh does not undo a purchase`: hold the refresh, tap Bought, resolve the purchase, then resolve the refresh with the old counts: `You bought 1` still shows.
  - `a link turned off meanwhile shows as not available`.
- [ ] **Step 2: Run tests.** Expected: FAIL (the hidden and in-flight ones may already pass).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all tests and build.** Expected: PASS.
- [ ] **Step 5: Spec and commit:** `feat: refresh a list when its page is shown again`

---

## After the tasks

Run the site and check each change at phone and desktop widths. Merging deploys, so that is the owner's call (`shipping-a-change` skill).
