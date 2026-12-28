# Wishlist

A site for holiday wish lists. One admin (the site owner) creates all gifts and lists. Recipients open a private link, see their list and mark what they bought. No recipient accounts.

The behavior spec is `docs/superpowers/specs/2026-12-26-wishlist-design.md`. Read it before changing behavior, and update it when behavior changes.

## Stack

- Front end: React (Vite, TypeScript), built to static files.
- Back end: plain PHP 8.5 JSON API with PDO and MySQL, no large framework.
- Local development: `docker compose` for PHP with Apache and the database, with versions matched to Bluehost. Vite runs on the host and forwards `/api` to PHP. Containers are not used in production.

## Hosting limits

Bluehost shared hosting. Only static files, PHP and MySQL are available at runtime: no Go, no Node, no long-running processes.

The database is Percona Server 5.7.44. Do not use window functions, common table expressions or `CHECK` constraints (5.7 ignores them).

## Privacy rule

For gifts that are the admin's own wishes, the admin area and its API responses must never reveal purchase information: no counts, no remaining quantity, and no hints through warnings or errors when editing or deleting.

## Secrets

Database credentials and the admin password hash live in `api/config.php`, which is not committed.

## Commands

First-time setup (`api/config.php` is local only and never committed):

```bash
cp api/config.example.php api/config.php
npm --prefix web ci
npm --prefix web run build
docker compose up -d --build --wait
docker compose exec -w /srv/app web-test composer install
```

| Task | Command |
|---|---|
| Run the site locally | `docker compose up -d --wait`, then `npm --prefix web run dev` (http://localhost:5173/admin) |
| API tests | `docker compose exec -w /srv/app web-test vendor/bin/phpunit` (build the front end first) |
| Front-end tests | `npm --prefix web test -- --run` |
| Production build | `npm --prefix web run build` |

In Git Bash, prefix `docker compose exec -w` commands with `MSYS_NO_PATHCONV=1`. Deploy steps are in `docs/deploy.md`.

A push to `main` deploys automatically (`.github/workflows/deploy.yml`) once the server has its config file. See `docs/deploy.md`.

## Versioning and commit style

release-please manages the version (`.github/workflows/release-please.yml`). Do not edit `version.txt`, `.release-please-manifest.json` or `CHANGELOG.md` by hand. Each push to `main` updates one release pull request. Merging it tags `vX.Y.Z`, and that merge deploys like any other push, so the footer shows the new number from then on.

Commit messages and PR titles use Conventional Commits, `type: summary`:

- `feat:` raises the minor number. `fix:` and `perf:` raise the patch number. `feat!:` or a `BREAKING CHANGE:` footer raises the major number.
- `chore:`, `docs:`, `ci:`, `test:`, `refactor:` and `style:` release nothing.
- A commit without a prefix, including a merge commit, is ignored.
