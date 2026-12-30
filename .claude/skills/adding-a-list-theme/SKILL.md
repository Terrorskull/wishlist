---
name: adding-a-list-theme
description: Use when adding, renaming or removing a list theme in this repo (the banner picture, colors and link preview a list can have).
---

# Adding a list theme

A theme changes the banner picture and colors of a list page, never its layout. Its id is at most 20 characters (`lists.theme`), so no database change is needed.

Ask the user what the theme should feel like, and show them the banner and colors before finishing.

## Every place to change

| File | Change |
|---|---|
| `api/src/bootstrap.php` | Add the id to `LIST_THEMES` |
| `web/src/themes.ts` | Add `{ id, label }` to `THEMES` |
| `web/src/pages/Banner.tsx` | Draw the art with `Art` and add it to `ART` |
| `web/src/theme.css` | Add `[data-theme='<id>']` colors |
| `web/public/og-<id>.png` | New 1200x630 link preview picture |
| `docker-compose.yml` | Mount `og-<id>.png` under `web-test` |
| `tests/api/PreviewTest.php` | Add the pair to `themes()` |
| `web/src/admin/lists.test.tsx` | Add the label to the theme options test |
| `docs/superpowers/specs/2026-12-26-wishlist-design.md` | Name it under Look and feel |

## Details that are easy to miss

- **Art is our own.** Draw it as SVG. Use `scatter()` for placement so it is the same on every load.
- **Cropping.** Wide boxes (a desktop banner, the 96px front page card) cut off the bottom of an `Art`. Anything on the ground goes in its own `<Art bottom>` layer, as `Pixel` does. Check the banner and the card at 390, 1920 and 2560 wide.
- **Colors.** Copy the whole variable list from an existing theme. A light theme also needs `color-scheme: light`, `--focus`, `--title-shadow` and darker `--priority-*` colors, as `snow` has. Check that text and priority labels are readable on the cards.
- **Preview picture.** Match the others: the theme's banner art across the top, the gift box and "Wishlist" below. Open `web/public/og-birthday.png` to compare.
- **Removing a theme.** Lists saved with it fall back to `lights` in previews, but saving such a list sends the old id and is refused. Give the user SQL to move those lists first.

## Verify

Build, run the front-end and API tests (commands in `CLAUDE.md`), then pick the theme on a list in the admin area and look at the page at phone and desktop width. Commit a new theme as `feat:`.
