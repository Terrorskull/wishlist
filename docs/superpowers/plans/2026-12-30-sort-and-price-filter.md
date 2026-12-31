# Sort and Price Filter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let visitors sort a list and narrow it by price, and get from a private list to the front page.

**Architecture:** One hook, `useGiftView`, holds the choice and returns the controls plus the gifts to draw. Both list pages use it. Front end only.

**Tech Stack:** React, TypeScript, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-30-sort-and-price-filter-design.md`

## Global Constraints

- No database or API change. The admin area is unchanged.
- Button labels: "All", "Under $100", "Under $500". A limit is strictly below, per item, and hides gifts with no price.
- Sort options, in order: "Priority" (default), "Name", "Price: low to high", "Price: high to low". No price goes last in both price orders.
- Buying moves nothing. The choice is not saved.

## Review Focus

- A price of exactly $100 is not "Under $100".
- A price of $0 is a price, not a missing one.
- Names differing in case or holding numbers sort as a person would ("apple", "Kit 2", "Kit 10").
- A refresh that leaves the chosen limit useless falls back to "All".
- The owner's hidden view can sort and filter and still shows nothing about purchases.

---

### Task 1: Sort and price filter

**Files:**
- Create: `web/src/pages/useGiftView.tsx`
- Modify: `web/src/pages/SharedList.tsx`, `web/src/pages/PublicList.tsx`, `web/src/theme.css`
- Test: `web/src/pages/SharedList.test.tsx`, `web/src/pages/PublicList.test.tsx`

**Interfaces:**
- Produces: `useGiftView<T extends { name: string; priceCents: number | null; removed?: boolean }>(gifts: T[]): { controls: ReactNode; shown: T[] }`

- [ ] **Step 1: Write the failing tests** in the two test files: each sort order; each limit including $100 exactly and $0; unpriced gifts; a removed gift staying last; a useless button and row left out; fallback to "All" after a refresh; the hidden view; a public list.
- [ ] **Step 2: Run** `npm --prefix web test -- --run`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Limits are 10000 and 50000 cents. A limit is offered only if it hides at least one gift and keeps at least one. The row is a `role="group"` named "Price" with `aria-pressed` buttons. The select is labelled "Sort" and shown for two or more gifts. Names compare with `localeCompare(..., { sensitivity: 'base', numeric: true })`. Call the hook before any early return.
- [ ] **Step 4: Run** `npm --prefix web test -- --run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: sort lists and filter them by price`.

### Task 2: Link home and behavior spec

**Files:**
- Modify: `web/src/pages/SharedList.tsx`, `docs/superpowers/specs/2026-12-26-wishlist-design.md`
- Test: `web/src/pages/SharedList.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
test('a loaded list links to all lists', async () => {
  await showList()
  expect(screen.getByRole('link', { name: 'All lists' }).getAttribute('href')).toBe('/')
})
```

- [ ] **Step 2: Run** the tests. Expected: this one fails.
- [ ] **Step 3: Add the link** after the gifts and messages, with the `back` markup from `PublicList.tsx`.
- [ ] **Step 4: Describe the behavior** in the main spec (a "Sorting and price" section and the link).
- [ ] **Step 5: Run** the tests and `npm --prefix web run build`. Expected: both succeed.
- [ ] **Step 6: Commit** `feat: link from a private list to all lists`.
