# find

## Overview

`WjGridFind` (`wj-grid-find.ts`, #882) is a public sibling of the grid: it marks a text in the cells, counts
the matches and goes from one to the next. It hides no row. `FindSession` (`find-session.ts`) has the text, the
matches and the current one, and says them; `FindPainter` (`find-painter.ts`) shows them in the drawn cells.

## Interface

- Selector `wj-grid-find`. Inputs `for` (required, a template reference to a `wj-grid`), `label`, the model
  `text`, and the method `focus()`.
- Finds the grid's `FindPort` (`../../core/contracts/find-port.ts`) with `gridPortsOf`. `FindPlaces`
  (`../../grid/find-places.ts`) is the grid's side.
- `bind(onGone)` takes the one place there is and returns the function that leaves it, or `null` when it is
  taken. `onGone` runs when the grid is destroyed first.

## Invariants

- One for each grid: a second one is refused with a dev warning and draws nothing.
- Typing marks and counts, and moves nothing (D5). Only Enter and the buttons go to a match, after they apply
  what is typed. What the app writes in `text` applies at once and is not announced.
- A match is a cell and its text is the one of `format` (D1), so the count does not depend on what is drawn.
- The current match is kept as section, row key and column (D8), and looked up again when the rows change.
- What is in a cell is never changed: the text is painted with the CSS Custom Highlight API, and the cell gets
  `data-wj-grid-find` with the words `current` and `whole` (D9, D10). `whole` is for a match in which nothing
  can be painted.
- What the grid adds to a value has `data-wj-grid-added`, and is not painted. A new one in
  `grid/wj-grid.html` needs it.
- Without a text nothing of the port is read, and there is no observer.

## Side Effects

- Going to a match opens what it is in, turns the page and makes its cell active, through the port. The focus
  stays where it is.
- One highlight for the page, `wj-grid-find`, which every find shares and each changes only by its own ranges.
- One `MutationObserver` on the grid while there is a text, and one timer while what is typed waits.
- Announces through the grid: the count after typing, the place and the text after going (D15).
- The marks end with the text, with another grid in `for`, and with the component or the grid.

## Verification

- `find-session.spec.ts`; on a real grid `../../grid/find.spec.ts`, `find-places.spec.ts`, `find-marks.spec.ts`
  and `find-look.spec.ts`; `../../core/logic/find-matches.spec.ts` and `text-fold.spec.ts` for the pure part.
- By hand with a finger in Safari, which paints nothing where no text can be selected (D10).
