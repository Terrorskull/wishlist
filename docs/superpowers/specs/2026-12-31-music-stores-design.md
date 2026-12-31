# Filling in from music stores

## Why

The owner adds gear from Guitar Center, Musician's Friend, Reverb and Sweetwater, and zZounds was added. The general link reader got little from them.

## Design

The readers are in `api/src/stores.php`.

- Guitar Center and Musician's Friend: the price comes from the page's own data, and the larger picture is used. On a sale the usual price is taken, as for Steam. Guitar Center's name loses its "| Guitar Center" ending.
- zZounds: the price is the one marked up for the color the page shows first, which may be a sale price, as the page states no other.
- Reverb refuses page requests, so its public data feed is asked. A listing (`/item/`) gives its asking price. A product page (`/p/`), which covers many sellers, gives the lowest new price, never a used one, and no price when nothing new is for sale. Only US dollar prices are taken.
- Sweetwater blocks automated requests. Only the name is filled, from the link, without the item code at its start.

## Limits

- The page readers depend on how those sites build their pages today. When that changes, the box is left empty, as for any other store.
- Tried from a development machine. A store may treat the web host differently.

## Approaches

| Approach | Trade-off |
|---|---|
| **A small reader per store (chosen)** | Accurate, but can break when a store redesigns. |
| Guessing prices from page text | Needs no upkeep, but picks up shipping, finance and related-item prices. |
| Disguising requests as a browser | Might get past Sweetwater, but works around a block the store put there on purpose. |
