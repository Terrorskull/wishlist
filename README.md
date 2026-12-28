# Wishlist

A site for holiday wish lists. One admin creates all the gifts and lists. Each recipient opens a private link, sees their list and marks what they bought, with no account needed.

- A gift on several lists stays in sync, so two people cannot buy the last one.
- The admin never sees what was bought from their own wishes.
- Lists can be shown on a view-only front page.

Behavior is described in the [design spec](docs/superpowers/specs/2026-12-26-wishlist-design.md).

## Stack

- Front end: React, TypeScript and Vite, built to static files.
- Back end: a plain PHP 8.5 JSON API using PDO.
- Database: MySQL (Percona Server 5.7.44).

It is built to run on shared hosting, where only static files, PHP and MySQL are available.

## Running it locally

You need Docker and Node 22.22 or newer. PHP and the database run in containers, and Vite runs on your computer.

First-time setup:

```bash
cp api/config.example.php api/config.php
npm --prefix web ci
npm --prefix web run build
docker compose up -d --build --wait
docker compose exec -w /srv/app web-test composer install
```

After that:

```bash
docker compose up -d --wait
npm --prefix web run dev
```

Open http://localhost:5173/admin and log in with the development password, `devpassword` (set in `docker-compose.yml`, for local use only).

## Tests and build

| Task | Command |
|---|---|
| API tests (build the front end first) | `docker compose exec -w /srv/app web-test vendor/bin/phpunit` |
| Front-end tests | `npm --prefix web test -- --run` |
| Production build | `npm --prefix web run build` |

In Git Bash, put `MSYS_NO_PATHCONV=1` before `docker compose exec -w` commands.

## Deploying

See [docs/deploy.md](docs/deploy.md). A push to `main` runs the tests and then deploys.

This is a personal project. To run your own copy, replace `wishlist.terrorskull.com` (the preview image address in `web/index.html`, among other places) with your domain, and set up your own server and deploy secrets.

## License

[MIT](LICENSE)
