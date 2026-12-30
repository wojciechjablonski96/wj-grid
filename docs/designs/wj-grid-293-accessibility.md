# wj-grid #293: accessibility audit and right-to-left

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#293](https://github.com/wojciechjablonski96/wj-grid/issues/293)
- **Builds on:** every feature of `docs/analysis/10-wj-grid.md` up to phase 9

Code paths are relative to `projects/wj-grid/src`.

## Overview

The grid was built with a keyboard, a role and a name for each part. This issue checks the whole, fixes what the check finds, and keeps the check in CI. Listening to it with a screen reader is put off, in [#638](https://github.com/wojciechjablonski96/wj-grid/issues/638).

## What the first check found

On `/dev/patterns`, 20 grids in 13 demos, with axe-core 4 in Chromium at 1280 px light and 360 px dark, each left to right and right to left:

| Found | What it is |
| :-- | :-- |
| Text contrast is 5.33:1 or more, light and dark | nothing to do |
| `empty-table-header` (minor): the header of the handles has a name but no text | D3 |
| `label-content-name-mismatch`: the cell of a detail is named "Details of Ben Okoro", its text is another | D3 |
| Right to left, the arrow of the sort points sideways | a defect, D2 |
| Right to left, the paginator's buttons swap sides and their arrows do not (found in review) | a defect, D2 |
| Right to left, "14:00 – 22:00" reads "22:00 – 14:00", "-5" reads "5-", "15 gen 2020" reads "gen 2020 15", and a long Latin text loses its start | a defect, D1 |

## Goals

- In a right-to-left page each value reads as it was written, in Latin, Hebrew or Arabic script.
- An automatic check of each part of the grid, in both directions, fails the build when something new is wrong.

## Non-Goals

- Arabic or Hebrew texts of the grid: an app brings its set.
- The app's own templates in cells: their direction is the app's.
- Tests with screen readers: #638. Nothing here says that one works: the README keeps saying what was not tested.

## Decisions

- **D1. The direction of a text is its own.** `unicode-bidi: plaintext` goes on the smallest element that holds one value: the first strong character decides the order, and a text without one, as "14:00 – 22:00" or "-5", reads left to right. It is not inherited, so each place has its own:

  | Place | Element |
  | :-- | :-- |
  | Cell with a plain text; total of a group, a footer or a pinned row | the cell |
  | Label of a tree or a detail, run value | the span of the value, which on one line is also the box that cuts it: the cell would cut the start (tried in Chromium) |
  | Header, header of a column group | `.header-text`, as the cell is a flex box |
  | Group row and its stuck copy | a span around the default name, so the toggles stay in line; `.row-group-total` by itself |
  | Card | a span around the value, apart from "Modified"; the message of an error; each `dt` |
  | Tooltip | `dir="auto"` on each line, as the lines are made in code; they take their side from the tooltip |
  | Filter dialog, side panel, column list | a value or a column's name that stands alone |
  | Text, number and large-text editors, inputs of a filter and of the search | the field. Not `dir="auto"`: an empty field and "-5" would go to the left (tried in Chromium). Not while the field shows its placeholder: right to left, Firefox would not draw it (#873) |
  | Print | `th`, `td`, `h1` in the document's own styles |

  - A sentence of the text set ("1–50 of 120", the status bar, an announcement, a filter in words) keeps the direction of the page. A name in the other script inside it is a known limit.
  - A cell whose content is a template of the app gets nothing and keeps the logical `text-align`. The header and the totals of its column are texts of the grid.
  - The first strong character is a guess: a Hebrew text that starts with a Latin word is ordered left to right. An app's `format` can start with U+200F or U+200E, and so decides the order of hours too.
- **D1b. The side of a column stays.** With `plaintext`, `start` and `end` follow each text, so the side becomes physical, in CSS: the cell has `data-align`, and `:dir(rtl)` swaps `left` and `right`. An edited cell does so too, as its editor takes its side. A `computed` would not do, as the direction is not a signal. The header's `justify-content` stays logical, as it follows the grid. `:dir()` reads the `dir` attribute, not the CSS `direction`, which the README says.
- **D2. Glyphs.** The arrow of the sort is drawn with physical borders, as those of the column list. The paginator's icons are mirrored under `:dir(rtl)`.
- **D3. What axe reports and stays.** The header of the handles has its name from `aria-label` (WCAG 1.3.1, 4.1.2); that rule is a best practice, outside D4's tags. The cell of a detail is no control with a visible label, so 2.5.3 does not apply: results on `[data-wj-grid-detail]` are dropped, and the rule stays on for the rest.
- **D4. The check in CI.** `axe-core` (MPL-2.0) as a development dependency of the client, never of the package. `grid/accessibility.spec.ts` runs with the other specs in Chromium, with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa`, one scene after the other, each in both directions:
  1. a table with column groups, filter row, selection, pinned columns and rows
  2. row groups with footers
  3. an open detail
  4. a tree with a failed load
  5. cards
  6. an open editor with an error
  7. the header menu
  8. the column chooser
  9. the filter dialog, by value and by condition
  10. the siblings: paginator, status bar, side panel, quick filter; the sort control beside cards, as it shows only there
  11. empty, loading and failed

  Two looks for each, left to right in light and right to left in dark. What axe reports or leaves open is accepted only by rule and element, with a reason in the spec: the name of a detail's cell (D3), the menu that its arrow keys scroll, the text under an editor, the layered background of a pinned cell, and the checkbox of a card, whose target is the box around it. An exception that nothing needs any more fails the spec. Each scene names the elements that prove it is there. The spec checks that `color-contrast` ran in every scene, and `target-size` in those with rows. The colours are the grid's own; an app's theme is looked at by hand.
- **D5. Right to left on the demo page.** A switch on `/dev/patterns` sets `dir` on the demos' wrapper, not on the document, so nothing is left behind.

## Alternatives

- **`<bdi>` or `dir="auto"` around each text.** One more element in each cell, and a cut text still loses its start (tried in Chromium).
- **Another way to tell that a text is cut.** `scrollWidth` counts what overflows under `plaintext` too: tried in Chromium with Latin and Hebrew texts in both directions. A spec keeps it so.
- **Nothing, as an Arabic app has Arabic texts.** Hours, negative numbers and names in Latin script are in those too.
- **axe on the demo page with Playwright in CI.** A second kind of test to keep; the specs run in Chromium already.

## Risks

| Risk | Mitigation |
| :-- | :-- |
| A rule by direction in every cell | CSS only, with nothing worked out for a cell; the bench in CI measures the scrolling |
| Copy, export and print | they take values, not styles; print gets the same rule in its document |
| axe slows the specs | one spec file, measured in the PR |

## Checks

- Specs: the order on screen of "14:00 – 22:00", "-5", a Latin and a Hebrew text in both directions, by the boxes of a `Range`; the side of `start`, `end` and `center`; the arrows of the sort and the paginator; turning the direction while the grid is shown; a wrapped cell and header; toggles in line with names in two scripts; a cut text and its tooltip; a changed "-5" in a card; print; a template's cell that does not change; the check of D4.
- In Chromium: every demo right to left at 360 and 1280 px, looked at.

## Implementation Plan

1. **PR 1:** D5 first, then D1, D1b and D2.
2. **PR 2:** D3 and D4. Closes the issue.
