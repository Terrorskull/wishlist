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

No build or test commands exist yet. Add them here when the project is scaffolded.
