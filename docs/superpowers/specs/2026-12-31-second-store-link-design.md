# A second store link per gift

## Why

A buyer has another choice if one store is sold out or they would rather not use it.

## Design

- The gift form has an optional "Second store link" under "Store link".
- The private list page and the front page view show both as "View at" and the store's domain, the first one first.
- One price per gift, as before, for display, sorting and the price limits.
- "Fill in from link" and the picture tools read the first link only.
- "Duplicate" and "Copy list" carry both links.
- Database: `gifts.second_url VARCHAR(2000) NULL`, added by hand before the code is deployed.

## Approaches

| Approach | Trade-off |
|---|---|
| **A second link, no second price (chosen)** | Nothing extra to keep current. A buyer opens the second store to see its price. |
| A price for each link | Shows which is cheaper, but is a second price to keep current and to refresh. |
