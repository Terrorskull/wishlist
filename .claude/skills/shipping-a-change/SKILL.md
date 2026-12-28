---
name: shipping-a-change
description: Use when asked to merge, push to main, ship, deploy or release work in this repo, or to check whether a deploy or a version has reached the live site.
---

# Shipping a change

A push to `main` deploys the live site. Push only when the user has asked for it. Deploy details are in `docs/deploy.md`.

## Before merging

1. **Database.** With `git status` clean and the branch checked out, run `git fetch && git diff origin/main...HEAD -- db/schema.sql`. If it changed, the user must first run the matching `ALTER` statement in phpMyAdmin (see `changing-the-database-schema`). Ask, and wait for their yes. Deploys never change the database.
2. **Checks.** `npm --prefix web test -- --run`, then `npm --prefix web run build`. If `api/` or `db/` changed, also run the API tests from `CLAUDE.md`.
3. **Commit prefixes.** Only `feat:`, `fix:` and `perf:` (or a breaking change) raise the version. Merge commits are ignored, so the commits on the branch need the prefix.

## Merge and push

```bash
git switch main && git pull --ff-only   # release merges happen on GitHub
git merge --no-ff -m "Merge <what>" <branch>
git push origin main
gh run list --commit "$(git rev-parse HEAD)"   # Deploy to Bluehost and Release Please; wait a few seconds if empty
gh run watch <id> --exit-status
```

## If the deploy fails

- **SSH connection reset or closed:** the host does this from time to time. `gh run rerun <id> --failed`, only if that run is for the newest commit on `main`, because a rerun deploys its own commit.
- **Anything else:** read `gh run view <id> --log-failed` and report it. Do not rerun blindly.

## Verify the live site

A green run is not proof. From the repo root:

```bash
bash .claude/skills/shipping-a-change/scripts/verify-live.sh '<text>'
```

It checks `/api/health` and searches the live `.js` and `.css` files. Give it text the change added that survives minifying (on-screen wording, a CSS declaration such as `margin-top:auto`), or the version number after a release. A change with nothing visible in those files (API or docs only) needs its own check: say which you did.

## Report

Say what deployed and what you checked. Then run `gh pr list`: an open `chore(main): release X.Y.Z` pull request is the user's to merge. The footer shows the new number only after that merge deploys.
