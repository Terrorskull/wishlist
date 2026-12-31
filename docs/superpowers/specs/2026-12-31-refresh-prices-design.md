# Refreshing prices from store links

## Why

Saved prices go out of date. The owner wants to bring them up to date without opening each gift.

## Design

- "Check prices" on the Gifts page goes through every gift that is not removed and has a store link, one request per gift, showing progress. It can be stopped.
- `POST /admin/gifts/{id}/price` reads the first link as "Fill in from link" does and saves a different price straight away. A price that cannot be read, or a link changed meanwhile, leaves the gift as it was.
- Afterwards the page lists each change with the old and new price, how many are the same, and which could not be checked.
- Many stores refuse automated requests (Amazon among them), so their gifts are never updated.
- No database change.

## Approaches

| Approach | Trade-off |
|---|---|
| Owner ticks which changes to apply | A wrong reading never slips in unseen, at the cost of another step. |
| **Save them all, then list them (chosen)** | One click. A wrong price is saved before it is seen; the list gives the old one to type back. |
