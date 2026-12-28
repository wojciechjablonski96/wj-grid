# wj-grid #296: a short header

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#296](https://github.com/wojciechjablonski96/wj-grid/issues/296)
- **Builds on:** the texts (#258), column groups (#264), header customisation (#451)

This is the part of the design of #296 that is about the grid. The rest was about the pages of an
app, and is not here.

## Overview

A table with a narrow column for each day of the week has no room for the names of the days, so it
shows a letter. The letter cannot be the name of the column: both "martedì" and "mercoledì" are an
"M" in Italian.

## Decisions

- **D1. The grid gets a short header.** `WjGridColumn.shortHeader?: string` is what the header shows when its text is too long for the column.
  - The header cell holds `header`, visually hidden, and `shortHeader`, hidden from screen readers. Column groups do the same with a `label`.
  - `''` shows nothing: a column of buttons keeps its name without a text over it.
  - The tooltip of the header says `header`, as when a header is cut off, then its description.
  - Menus, the column chooser, messages, copies and files keep `header`.

## Alternatives

- **The whole name of the day as `headerDescription`.** No change to the grid, but the column would be called "M" while the cells are read.
- **A template for the headers of the grid.** It opens the focus model, the menus and the drag of headers to widgets of the app.

## Checks

- Specs: the name and the text of a short header, an empty one, its tooltip, axe.
