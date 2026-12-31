# Occasion date on a list

## Why

Buyers see how long they have, and the owner sees which lists are over and ready to archive.

## Design

- A list has an optional date, set with "Occasion date" on its page in the admin area and saved with "Save details". Clearing it removes the countdown.
- The private list page and the front page view of a list show "12 days to go" ("1 day to go", then "Today") in the banner. Nothing shows after the date, without a date, or on an archived list.
- The days are counted from the date on the visitor's own device.
- Once the date has passed, the admin's Lists page marks the list "Date passed", unless it is archived. Nothing else changes: buyers can still mark what they bought.
- "Copy list" leaves the date empty, as a copy is usually for another year.
- Database: `lists.occasion_date DATE NULL`, added by hand before the code is deployed.

## Approaches

| What happens after the date | Trade-off |
|---|---|
| **Only the owner is told (chosen)** | Late presents can still be marked. Archiving stays a manual step. |
| Buyers are told too | Adds a message that helps nobody buy. |
| The list closes itself | No upkeep, but a late shopper cannot mark a purchase, so it could be bought twice. |
