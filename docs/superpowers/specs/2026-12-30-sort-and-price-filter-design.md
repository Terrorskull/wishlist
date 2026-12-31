# Sort and price filter on list pages, plus a link home

## Context

Visitors want to shop to a budget, but list pages only show gifts in priority order, with no way to narrow by price. Private list pages also have no way back to the front page. This is a small change, done entirely in the front end: no database or API change.

## Design

**Where:** private list pages (`/l/:token`, including the owner's hidden view) and public list pages (`/lists/:id`). The admin area is unchanged.

```
[All] [Under $100] [Under $500]
Sort: [Priority v]
(gift cards)
            All lists          <- private pages, bottom
```

**Price buttons**
- "Under $100" and "Under $500" mean a price for one item strictly below the limit.
- A limit hides gifts that have no price.
- A button appears only if it would hide at least one gift and keep at least one. With no such button, the whole row (including "All") is left out.
- If a refresh removes the chosen button, the page falls back to "All".

**Sort menu**
- Priority (default: today's order, including custom ordering), Name, Price: low to high, Price: high to low.
- Gifts without a price go last in both price orders. Ties keep the priority order.
- Shown when the list has two or more gifts.

**Behavior**
- Gifts no longer offered (seen only by whoever bought them) stay at the end. The price limit applies to them too.
- Buying still moves nothing. The choice is not saved: a reload starts at All and Priority.
- The banner's gift count stays the total for the list.

**Home link:** "All lists" at the bottom of a loaded private list, so it doesn't pull people away before they have marked purchases. The front page is view only, so it reveals nothing about purchases.

## Approaches

| Approach | Trade-off |
|---|---|
| **Price buttons and a sort menu (chosen)** | Budgets visible, one tap. About two rows on a phone. |
| Two dropdowns | One row, but budgets are hidden until tapped. |
| Sorting and filtering in the API | No benefit at this size, and more code in PHP. |

## Not in this change

Categories or tags (likely one category per gift, later: needs a database change run by hand on Bluehost and a gift form field).

