# Wishlist site design

Status: first draft, open for refinement.

## Intent

A site for holiday wish lists, for the owner and for others. The owner creates and maintains every list. The people who receive a list view it and track what they have bought.

## Goals

- The owner manages people, gifts and lists from one admin area.
- Each recipient opens a private link, sees their list and marks what they bought.
- A shared gift stays in sync across lists, with quantities (want 3, several people can each buy some).
- The owner's own surprises stay hidden from them.

## Non-goals (first version)

- Accounts for recipients.
- Other people creating or maintaining lists.
- Payments.
- Emails.
- Filling in size, color and other details from a store link.
- Browser extensions or bookmark buttons.

## Anti-goals

The site has failed if any of these happen:

- The owner sees in the admin area what was bought for them.
- Two people buy the last one of something.
- A buyer has to sign up.

## Behavior

### Gifts

A gift has a name, whose wish it is (the owner or another person), a quantity wanted, a priority, and optionally a store link, a second store link, price, image link and notes.

Whose wish a gift is cannot be changed after it is created, as moving it from the owner to someone else would reveal purchases. Remove it and create it again instead.

The admin area's Gifts page, and "Add gifts" on a list's page, can be narrowed by part of a name (ignoring case), by whose wish it is and by tag. What is on a list is always shown in full. The choice is kept while editing a gift, and starts empty when the page is opened again. Adding a gift from the Gifts page empties it too, so that the new gift is not hidden.

The form for a new gift can also put it on any lists that are not archived. It goes last on each, though highest priority still comes first. If one of the chosen lists cannot take it (it has been archived since, for example), no gift is added and what was typed is kept. Editing a gift does not change which lists it is on.

### Priority

A gift's priority is Highest, High, Medium (the default), Low or Lowest, as on an Amazon wish list. It belongs to the gift, so it is the same on every list, and a duplicate keeps it.

Changing a gift's priority later does not change a list's saved order, so on a list saved before the change a raised gift moves to the bottom of its new group and a lowered one to the top.

Wherever gifts are listed, higher priority comes first unless the visitor picks another sort. Buying never changes the order. Recipients see each gift's priority, except on a gift that is no longer offered, which stays after the others.

"Check prices" on the Gifts page reads the price at the first store link of every gift that is not removed, one at a time, the same way "Fill in from link" does. A different price is saved at once, including over one the owner typed, and the page lists each change with the old price. It also says how many are the same and names those it could not check, which keep their price. The check can be stopped, and leaving the page stops it.

### Sorting and price

Private and public list pages let the visitor sort and narrow a list. The choice is not saved, so a reload starts again at "All" and "Priority". The admin area has neither.

"Any price", "Under $50", "Under $100" and "Under $500": the limits show gifts that cost less than that for one item, and hide gifts with no price. A button is offered only if it would hide at least one gift and keep at least one, and with none the whole row, "Any price" included, is left out. If the list changes so that the chosen button is no longer offered, everything is shown.

On a list with two or more gifts, "Sort" offers Priority (the default, the order described above), Name, "Price: low to high" and "Price: high to low". Gifts with no price go last in both price orders, and ties keep the priority order. Gifts no longer offered stay at the end.

### Tags

A gift can have up to 10 tags, managed from the gift form, and list pages can be narrowed to one tag at a time. The details are in `2026-12-30-gift-tags-design.md`.

### Pictures

The gift form has a "Fill in from link" button that reads the name, price and picture from the store link. It fills only empty boxes, and the owner checks them before saving. Steam links use Steam's data feed, with the usual price rather than a sale price. Other pages are read for the product details they publish for search engines and chat apps, and a price is taken only when the page states it as data in US dollars. Guitar Center, Musician's Friend, Reverb and zZounds have readers of their own (see `2026-12-31-music-stores-design.md`): a sale gives the usual price, and a Reverb product page gives the lowest new price. Many stores refuse automated requests (Amazon and Sweetwater among them): then only the name is filled, from the wording of the link, if it has any. A gift can have a second store link, so a buyer has another choice. The list page and the front page view show each as "View at" and the store's domain, the first one first. There is one price per gift, used for display, sorting and the price limits. "Fill in from link" and the picture tools read the first link only.

A direct picture address is the normal route. When a gift with an outside address is saved, the site fetches the picture and keeps its own copy (re-encoded and shrunk, under a hard-to-guess name), so it stays if the store removes it. An animated picture becomes still. If it cannot be fetched whole, is over 5 MB or is not a picture, the gift keeps the outside address. As a fallback, for when a store blocks this and direct linking, the owner can copy the picture itself and paste it into the gift form, which keeps a copy the same way. The browser turns a pasted picture upright and shrinks it before sending it. There is no file upload button. Saved copies are not deleted automatically.

### Lists

A list has a title (for example "Christmas 2027, for Grandma"), a recipient, a chosen set of gifts and a private link. A list can be archived, and its link can be replaced or turned off. Adding a gift to a list, taking one off and reordering are saved at once; the title, recipient, theme, occasion date and front page setting are saved with "Save details". The title is the only way holidays are organized: there is no grouping by occasion.

A list can have an occasion date. Its private page and its front page view then count down in the banner: "12 days to go", "1 day to go", then "Today", by the date on the visitor's device. Nothing shows after the date or on an archived list. The admin's Lists page marks a list whose date has passed "Date passed" until it is archived. The date changes nothing else.

"Copy list" on a list's page asks first, then makes a new list and opens it, for reuse another year. The copy is titled "Copy of" and the old title (cut to 200 characters), and keeps the recipient and theme. It has its own private link and no occasion date, is not on the front page and is not archived. Each gift that is not removed is duplicated, so the copy starts with nothing marked as bought, and the old list and its gifts are left as they were.

The chosen gifts can be reordered among those of the same priority, and the recipient sees them highest priority first, then in that order. Recipients see whose wish each gift is, unless every gift on their page (including a removed one they bought) is for the same person. The admin area offers "Open" (a new tab) and "Copy link" for each list. Opened in the owner's browser, a list hides what has been bought until asked (see "Owner's browser"); anywhere else it shows it. An archived list is read-only for its recipient: no buying or undoing. Taking a gift off one list behaves like removing it, for that list only.

### Front page

The owner can mark a list "Show on front page" (off by default). The front page lists those that are not archived, each with its title and whose wishes it holds, taken from its gifts. Anyone can open one and see its gifts, prices, store links and notes. It is view only: nothing about purchases is read or shown, so neither a stranger nor the person whose wishes they are can learn or change anything, and the private link is never sent. Marking something bought needs the private link, and the page says to ask for it. Someone buying without the link can therefore buy a duplicate. The pages stay hidden from search engines.

### Link previews

A shared private link shows a card in chat apps: the list's title, "Open to see the gift ideas" and the picture for its theme. Anyone who sees the message sees the title, and the chat service may keep a copy. The card never names a gift or says anything about purchases. A dead link and every other page get the same generic card, titled "Wishlist". Renaming a list may not change cards already sent.

A private list page ends with an "All lists" link to the front page.

### Dead links

A link that leads nowhere (replaced or turned off, or a list that is no longer public) says "This link is not available", asks the reader to get a new one from whoever sent it, and links to the public lists.

### Buying

A recipient marks how many of a gift they bought, up to the number left. They can undo their own purchases. Others see only the number left, never who bought.

"Their own" means made through the same list. People sharing one link (such as a couple) can see and undo each other's purchases, and buyers are not asked for their names. Give them separate lists if that matters.

### Sync

Counts belong to the gift, not the list, so every list showing that gift reflects a purchase on its next load. Two simultaneous purchases cannot exceed the quantity wanted.

An open list page fetches the list again when it comes back into view, such as after visiting a store in another tab, unless a purchase or a retry is still under way. A reply overtaken by a newer request is ignored. If the fetch fails, nothing on screen changes; if the link no longer works, the page says so.

### Surprise rule

For gifts that are the owner's wishes, the admin area never shows purchase counts or hints of them, including in warnings when editing or deleting.

For gifts that are another person's wishes, the admin area shows how many have been bought and through which list.

### Owner's browser

A private list page opened in the owner's browser says nothing about purchases, on any list: each gift shows how many are wanted, with no bars, counts, "all bought", "You bought" or buttons, and gifts that are no longer offered are left out. A notice says so, with a "Show purchases" button that brings back the normal page, buying and undoing included, until the owner leaves or reloads it. The server leaves the purchases out, so they are not sent at all.

The owner's browser is one they are logged in on, or have logged in on within a year without pressing "Log out". Logging in sets a mark for that, which grants no access to the admin area.

### Editing and removing

- A fully bought gift stays on its lists, marked "all bought". Nothing is removed automatically.
- The owner can prune gifts manually whenever they choose, using a single "remove" action.
- Several gifts can be removed at once with "Select gifts" on the Gifts page (see `2026-12-31-remove-several-gifts-design.md`).
- Removing a gift archives it. It disappears for people who did not buy it. Someone who did still sees it, noted only as "you bought this".
- Lowering a quantity below the number bought shows 0 left.
- To reuse a gift another year, duplicate it so the copy starts with a fresh count.
- "Delete forever" is offered on removed gifts and archived lists only, and cannot be undone. It deletes the record with what was bought of it or through it, and its place on lists. A deleted list's link stops working.
- What was bought through a deleted list counts as not bought, so a gift that is also on another list could be bought twice. Deleting a gift also takes away the buyer's "You bought this". Tags and saved pictures are kept.
- A person can be deleted once they have no gifts (removed ones included) and no lists. The owner cannot be.
- Each delete asks first, with the same words every time, and neither the question nor the reply depends on what was bought.

### Backups

A daily cron job saves the database and pasted pictures on the server, outside every folder the web serves, and keeps the newest 14. Nothing in the admin area or on the web can make or download one, as it holds purchases. Setting up and restoring are in `docs/deploy.md`.

### Security

- The admin area is protected by one password, stored hashed.
- Login locks for 15 minutes after 5 failures from one address. Records of failures are deleted after a day.
- The mark left on the owner's browser can only hide purchases.
- Pages load only what the site itself serves (fonts included), apart from store pictures, cannot be shown inside another page, and are reached only over HTTPS.
- Private list pages are hidden from search engines and do not pass the link on to store sites.

## Look and feel

Each list has a theme, chosen on its page in the admin area: String lights (the default), Gift wrap, Snowy day, Birthday, Anniversary, Spring, Summer, Fall, Video games (a pixel art level), Bass guitar (a stage with a bass and its amp) or Photography (a camera on a tripod at sunset). A theme changes the banner picture and the colors of the list page, not its layout. Its link preview uses a matching picture. On the front page, which is in String lights, each list is a card in its own theme's colors with a strip of that theme's picture above the list's title and whose wishes it holds. The admin area and pages that belong to no list use String lights, whose colors are the ones below.

The site lives on its own subdomain, `wishlist.terrorskull.com`, separate from the main site. It has its own warm evening look, the String lights theme, keeping the fonts of terrorskull.com but not its logo or name. A list page opens with a banner of string lights carrying the list title and how many gift ideas there are. The admin area uses the same colors under a plain "Wishlist" header. Design for phones first, for both list pages and the admin area.

Every page ends with a small footer: the site's version and the GitHub mark, linking to the source. Outside the admin area it also has an "Admin" link to the login. It sits at the bottom of the window on a short page and after the content on a long one, and never floats over it. See `2026-12-28-footer-and-releases-design.md` for how versions are set.

Browser tabs show the drawn gift box as the site's icon. A page added to a phone's home screen shows the same box on the page background color.

The list page uses compact checklist rows (picture, name, price, store link, button) with a bar for each one wanted, filled as they are bought. See layout B, with the bars from layout A, in `docs/mockups/layouts.html`. Details can be adjusted later. Each row has the priority above its buttons and the price below them, in a column on the right. On a phone they sit in a row under the gift: priority, buttons, price, with the price on a line of its own where it does not fit. Pictures are 128px, or 96px on a phone, and a gift without one shows a drawn gift box. The design is in `docs/mockups/redesign.html` (B). Each gift is a card with a gap between cards, on the list page and in the admin area, with a left edge and a bordered priority label in its priority color (Highest `#ff8787`, High `#ffa94d`, Medium `#8ce99a`, Low `#91d5ff`, Lowest `#c9c3cf`). A removed gift on the list page shows no priority and has a neutral edge, and an all bought card is darker, with its name, picture and bars dimmed. Tapping a picture opens the whole of it over a dark backdrop, closed with its Close button, Escape, or a tap outside the picture. The store link names the store's domain, such as "View at amazon.com". Buying or undoing moves nothing: a card that can change keeps room for the buttons and the "You bought" line it does not show yet.

| Use | Value |
|---|---|
| Page background | `#2a1f33` |
| Cards | `#3a2d45`, raised areas `#463754`, borders `#4d3d5a` |
| Accent (buttons, bars) | `#ffc247`, hover `#ffd06f`, with `#2a1f33` text on it |
| Links and "You bought" | `#ffcf70` |
| Text | `#f4ecf6`, muted `#c3b2cc`, headings `#fff6e6` |
| Headings and buttons | Rajdhani |
| Body text | Inter |

## Known limit

Hiding covers the admin screens and the owner's browser only. Opening a recipient's link in another browser or a private window, or looking in the database, would reveal purchases.

## Approaches

| Approach | Trade-off |
|---|---|
| **React, PHP and MySQL (chosen)** | Runs on the current shared plan. Two languages and a build step. |
| PHP only | Simplest to host, but no React. |
| VPS with React and Go | The original preference, but extra cost and server upkeep. |

The first was chosen because it keeps React and runs on the plan already in place. The site is too small to justify running a server for Go.

## Constraints

- Bluehost shared hosting: PHP and MySQL, no Go or Node at runtime.
- React (Vite, TypeScript) built to static files, with a plain PHP JSON API using PDO.
- Local development uses containers (see below).
- A push to `main` deploys to Bluehost from GitHub Actions, after the tests pass. It never runs database changes, never touches `config.php` or the pasted pictures, and does nothing unless `config.php` is already on the server.

## Local development

- `docker compose up` starts PHP with Apache, plus the database.
- PHP 8.5, locally and on Bluehost.
- The database is Percona Server 5.7.44 (MySQL 5.7 compatible), matching Bluehost.
- SQL must work on 5.7: no window functions or common table expressions, and `CHECK` constraints are ignored. Purchase limits are enforced with a transaction and row lock.
- Vite runs directly on Windows, not in a container, and forwards `/api` requests to PHP.
- Containers are for local development only. Production gets the built React files and the PHP code.

## Left to the implementation plan

Database tables, API routes, folder layout, visual design and test tools.