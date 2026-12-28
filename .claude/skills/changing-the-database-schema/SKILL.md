---
name: changing-the-database-schema
description: Use when a change in this repo adds, alters or removes a database table, column or index, or edits db/schema.sql.
---

# Changing the database schema

`db/schema.sql` only builds new databases. Deploys never touch the live one, so code that needs a new column breaks the site until the user has run the SQL by hand.

## Rules

- The server is Percona 5.7.44: no window functions, no common table expressions, and `CHECK` constraints are ignored.
- The live database user has only SELECT, INSERT, UPDATE and DELETE. The app cannot migrate itself.
- The SQL must be safe to run **while the old code is still live**: add columns with a `DEFAULT` or as `NULL`. A rename or removal takes two releases (add and switch first, drop later).

## Steps

1. Edit `db/schema.sql`. For a new table, also add it to the list of tables that `tests/api/support/ApiTestCase.php` empties between tests, children before the tables they refer to.
2. Add the matching `ALTER` statement under **Updating an existing database** in `docs/deploy.md`, saying which feature needs it and that it runs before the code is deployed.
3. Update your local development database, which keeps its data between restarts:
   ```bash
   docker compose up -d --wait db
   docker compose exec -T db mysql -uwishlist -pwishlist wishlist -e "ALTER TABLE ..."
   ```
4. Rebuild the test database from the new schema, then run the API tests (build the front end first):
   ```bash
   docker compose up -d --force-recreate --wait db-test
   docker compose up -d --wait web-test
   MSYS_NO_PATHCONV=1 docker compose exec -w /srv/app web-test vendor/bin/phpunit
   ```
5. Update the spec in `docs/superpowers/specs/` if behavior changed.
6. Commit. Before pushing to `main` (see `shipping-a-change`), give the user the exact SQL and wait until they say they have run it in phpMyAdmin. Remind them to export a backup first if it drops or rewrites data.
