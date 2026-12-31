# Wishlist improvements in four stages

## Context

The site is live and its security basics are sound (CSP, HTTPS, SSRF checks, row locking, login lockout, `npm audit` clean). The gaps are in daily admin use, resilience and polish. You chose all four groups. Each stage is its own branch and pull request, in this order. No stage changes the database schema.


## Stage 1: admin ease (`feat:`)

- **Gift changes save at once.** In `web/src/admin/ListDetail.tsx`, Add, Take off, Up and Down call the existing `act('/gifts', ...)`. Remove the `giftIds` state and the "Save gifts" bar. Title, person, theme and front page keep "Save details".
- **Copy list.** A button on the list page, `POST /admin/lists/{id}/copy` in `api/src/lists.php`. In one transaction it makes a list with the same person and theme, a new link, not on the front page, titled "Copy of ...", holding fresh duplicates of every gift on it that isn't removed, in the same order. Reuse the column list in `duplicate_gift()` (`api/src/gifts.php`). It copies bought and unbought alike, so it reveals nothing. The originals stay until you remove them.
- **Search and person filter** on the Gifts page and under "Add gifts". Front end only.
- **Add to lists from the gift form.** For new gifts only: checkboxes of lists that aren't archived. `create_gift()` accepts `listIds` and appends the gift to each.

## Stage 2: look and polish (`feat:`)

- Favicon and home screen icon in `web/public/`, drawn from the gift box in `pages/Picture.tsx`, linked in `web/index.html`.
- Front page cards show each list's theme colors and art. Reuse the art in `pages/Banner.tsx`, and widen the `:root[data-theme=...]` selectors in `theme.css` so a single card can carry a theme.
- "This link is not available" says to ask the sender for a new link and links to the front page (`pages/NotFound.tsx`).
- The recipient page reloads when the tab comes back into view (`pages/SharedList.tsx`). It must not reload during a purchase, and a late reply must not overwrite a newer one.

## Stage 3: safety net

- **Backups.** A command-line-only `api/backup.php`, run daily by cPanel cron: database dump plus pasted pictures into a folder outside every web root, keeping the last 14. Nothing in the admin area can download it, as it contains purchases. It sits on the same server, so `docs/deploy.md` will say to copy one off now and then. (Changed when built: the dump is written by PHP, not `mysqldump`, so it needs no other program and the tests can restore it.)
- **Own copies of store pictures.** Saving a gift with an outside picture address fetches it through `fetch_page()` and `save_picture()`. If that fails, the address is kept. A cut-off download must be rejected, and the size limit matched to uploads (5 MB). A one-off command converts existing gifts. The CSP stays as it is, since the gift form previews outside addresses.
- **Pinned server key.** `deploy.yml` uses a new `SSH_KNOWN_HOSTS` secret with strict checking. **You add the secret before this merges**, or the deploy fails.
- **Dependabot** for npm, Composer and GitHub Actions.

## Stage 4: deleting (`feat:`)

- "Delete forever" appears only on archived lists and removed gifts. It deletes the record with its purchases and list links, in one transaction.
- People can be deleted once they have no gifts (removed ones included) and no lists. Never the owner.
- The rules and warnings never depend on purchases.
- **Consequence:** if a gift on a deleted list is also on a live list, what was bought through the deleted list counts as unbought again, so someone could buy it twice. The same warning says so every time. Deleting a gift also removes the buyer's "You bought this".

## Verification

For each stage:

- `npm --prefix web test -- --run` and `npm --prefix web run build`.
- `MSYS_NO_PATHCONV=1 docker compose exec -w /srv/app web-test vendor/bin/phpunit`.
- Run the site (`docker compose up -d --wait`, `npm --prefix web run dev`) and try the change at phone and desktop widths.
- Tests for the privacy rule on Copy list and every delete: responses and warnings are identical whether or not the owner's gifts were bought.

## Approaches

| Question | Chosen | Not chosen |
|---|---|---|
| Losing unsaved gift changes | Save each change at once | Keep the save button and warn on leaving, which needs a different router setup |
| What can be deleted | Archived lists, removed gifts and unused people | Only never-used things (old lists stay forever); anything at any time (one slip loses purchases) |
