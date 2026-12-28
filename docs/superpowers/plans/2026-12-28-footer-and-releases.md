# Footer and releases implementation plan

**Goal:** Show the version and a GitHub link on every page, with release-please setting the version.

**Spec:** `docs/superpowers/specs/2026-12-28-footer-and-releases-design.md`

**Constraints:** first release `1.0.0`; link `https://github.com/Terrorskull/wishlist`; label "Source on GitHub"; touch area at least 44px; nothing loaded from another site; no deploy workflow changes.

**Review focus:** trailing newline or CRLF in `version.txt`; readability in the light Snowy day theme; narrow phones; commits without a prefix release nothing.

## Task 1: Footer
- Test `web/src/Footer.test.tsx`: the text is exactly `vX.Y.Z`; the link "Source on GitHub" has the repo address and opens in a new tab.
- `version.txt` starts at `0.0.0`. `web/vite.config.ts` reads it, trimmed, into `__APP_VERSION__` (needs `@types/node`).
- `web/src/Footer.tsx`, rendered in `web/src/main.tsx` after the routes; `.footer` styles in `web/src/theme.css`.
- Add one sentence to the main spec under Look and feel.

## Task 2: Releases
- `.github/workflows/release-please.yml` (`googleapis/release-please-action@v5`, branch `main`).
- `release-please-config.json` (`simple`, `initial-version` 1.0.0, no component in tag, `bootstrap-sha` the current `main`) and `.release-please-manifest.json` (`{}`).
- Commit rules in `CLAUDE.md`.
