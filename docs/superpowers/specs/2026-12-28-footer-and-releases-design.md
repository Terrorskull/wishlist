# Footer and releases design

## Intent

Show which version of the site is live, and link to the public source code.

## Goals

- A small footer on every page, including private lists and the admin area: the version (`v1.0.0`) and the GitHub mark linking to `https://github.com/Terrorskull/wishlist`.
- Versions follow major.minor.patch and are set automatically from commit messages.

## Non-goals

- Commit ID or date in the footer.
- A version in the API.

## Anti-goals

- The footer loads anything from another site.
- Releasing changes what gets deployed or lets a release skip the tests.

## Approaches

| Approach | Trade-off |
|---|---|
| **release-please (chosen)** | Same routine as the terrorskull.com repo. A change is live before the release pull request is merged, so the footer shows the old number until then. |
| semantic-release | Releases on every push with no lag, but is a second routine to learn. |
| Own script | No new tool, but ours to maintain. |

## Design

- A release-please workflow runs on pushes to `main`, release type `simple`, tags without a component name. The first release is `1.0.0`.
- `version.txt` holds the version. release-please owns it and `CHANGELOG.md`.
- The front-end build reads `version.txt`, so the deploy needs no change.
- The footer is muted small text in the page's theme colors. The mark is inline SVG, opens in a new tab, has the label "Source on GitHub" and a touch area of at least 44px.
- `CLAUDE.md` gets the Conventional Commits rules.

## Left to the builder

Component layout and tests.
