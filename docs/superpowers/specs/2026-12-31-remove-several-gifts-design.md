# Removing several gifts at once

## Why

After a holiday, the owner clears the gifts that arrived. Removing them one at a time, confirming each, is slow.

## Design

- The Gifts page has "Select gifts". In that mode each gift that is not removed has a checkbox, the per-gift buttons and "Add a gift" are hidden, and a bar at the bottom of the screen holds "Cancel" and "Remove N gifts".
- Search and filters still work. Changing one unticks whatever it hides, so only gifts on screen are removed.
- One confirmation, worded from the number selected alone, never from purchases.
- `POST /admin/gifts/remove` with `giftIds` removes them all, or none if any id is unknown. Removing behaves as for one gift.

## Not in scope

Selecting on a list's page, "select all", and doing anything other than removing.

## Approaches

| Approach | Trade-off |
|---|---|
| **Select mode on the Gifts page (chosen)** | Reaches every gift, using the filters already there. |
| Checkboxes on a list's page | Misses gifts that are not on the list, and sits beside "Take off", which is easy to confuse with removing. |
| "Select all shown" and "Remove all" | Quickest, but one slip removes far more than meant. |
