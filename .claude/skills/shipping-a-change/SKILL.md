---
name: shipping-a-change
description: Use when asked to merge, push, ship, deploy or release work in this repo, or to check whether a deploy or a version has reached the live site.
---

# Shipping a change

A push to `main` deploys the live site. Push only when the user has asked for it. Deploy details are in `docs/deploy.md`.

## Before merging

1. **Database.** Run `git diff origin/main -- db/schema.sql`. If it changed, the user must first run the matching `ALTER` statement in phpMyAdmin (see `changing-the-database-schema`). Ask, and wait for their yes. Deploys never change the database.
2. **Checks.** `npm --prefix web test -- --run`, then `npm --prefix web run build`. If `api/` or `db/` changed, also run the API tests from `CLAUDE.md`.
3. **Commit prefixes.** Only `feat:`, `fix:` and `perf:` (or a breaking change) raise the version. Merge commits are ignored, so the commits on the branch need the prefix.

## Merge and push

```bash
git switch main && git pull --ff-only   # release merges happen on GitHub
git merge --no-ff -m "Merge <what>" <branch>
git push origin main
gh run list --limit 3                    # Deploy to Bluehost, and Release Please
gh run watch <id> --exit-status
```

## If the deploy fails

- **SSH connection reset or closed:** the host does this from time to time. `gh run rerun <id> --failed`, only if that run is for the newest commit on `main`, because a rerun deploys its own commit.
- **Anything else:** read `gh run view <id> --log-failed` and report it. Do not rerun blindly.

## Verify the live site

```bash
curl -s https://wishlist.terrorskull.com/api/health   # {"ok":true,...}
curl -s https://wishlist.terrorskull.com/ | grep -o '/assets/index-[^"]*'
```

A green run is not proof. Fetch the listed `.js` or `.css` file and look for something the change added. For a release, look for the version number.

## Report

Say what deployed and what you checked. Then run `gh pr list`: an open `chore(main): release X.Y.Z` pull request is the user's to merge. The footer shows the new number only after that merge deploys.
