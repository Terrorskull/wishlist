# Gift tags

## Intent

Visitors want to shop by interest as well as by budget. The admin labels gifts (Bass, Book, Games), and list pages can be narrowed to one label.

## Behavior

**Tags on a gift**
- A gift has any number of tags up to 10, each up to 30 characters. A bass theory book can be "Book" and "Bass".
- Tags that differ only in capitals are the same tag. The first spelling is kept.
- A tag stays until it is removed on purpose, even if no gift has it.
- Duplicating a gift and copying a list keep the tags. "Fill in from link" does not set them.

**Admin**
- The gift form shows the existing tags as tap-to-toggle buttons, with a box to add a new one. A name typed but not yet added is saved too.
- Gift cards show their tags.
- The gift filter (Gifts page and "Add gifts") gets a "Tag" menu.

**Editing tags**
- An "Edit tags" button next to the tags on the gift form opens a pop-up listing every tag, with how many gifts have it.
- Rename changes the tag on every gift. Renaming to another tag's name merges the two, after asking.
- Remove takes the tag off every gift and deletes it, after asking. The gifts themselves stay.
- Changes are saved at once, even if the gift is then cancelled. What is typed in the gift form is kept.

**List pages** (private, public and the hidden admin view)

    [All tags] [Bass] [Book] [Games]
    [Any price] [Under $100] [Under $500]
    Sort [Priority v]

- One tag at a time. It combines with a price limit and the sort.
- Only tags on that list get a button, in name order, and only if the tag would hide at least one gift. With no such tag the row is left out.
- "All" on the price row becomes "Any price", so the two rows read apart.
- If a tag and a price limit together match nothing, the page says "No gifts match."
- If a refresh removes the chosen tag, the page falls back to "All tags".
- Each card shows its gift's tags as small labels under the name, in name order. They are not tappable, and a gift without tags shows nothing.

## Data and API

- New tables `tags` (`id`, `name`, unique name) and `gift_tags` (`gift_id`, `tag_id`).
- Gift replies (admin, private and public) include `tags`, a list of names.
- Creating or editing a gift accepts `tags`. Left out, the gift keeps what it has.
- The admin can list, rename and remove tags.
- Tags, and their gift counts, say nothing about purchases.

## Release

The two `CREATE TABLE` statements go in `docs/deploy.md` and must be run in phpMyAdmin before this is pushed to `main`.

## Approaches

| Approach | Trade-off |
|---|---|
| **Separate tag tables (chosen)** | The standard model. Renaming a tag everywhere is one change. |
| One text column on each gift | Less code, but tags are repeated and picked apart as text. |

## Not in this change

Choosing several tags at once.
