---
title: What is checked
description: How the accessibility of the grid is checked, what is not checked yet, and what is up to you.
---

The aim is WCAG 2.2, levels A and AA. This page says what stands behind that, and what does not yet.

## On every change

- The keys of each feature are pressed in real browsers: Chromium, Firefox, and WebKit, the engine of Safari. A few tests run in Chromium alone, as only there a test can do what they need: those of forced colours, those that hold a button of the mouse down, and those that drag in the list of columns with the mouse and the finger of the browser.
- axe looks for what breaks the rules of WCAG 2.2 A and AA, as far as a program can tell. It looks at a table, groups, a tree, details, cards, the menu, the filters, the list of columns, an editor with an error, and an empty, a loading and a failed grid. Each is checked left to right in light and right to left in dark.
- axe looks at every example of this site too.

## Made for

- **Structure.** The table is a WAI-ARIA `grid`, or a `treegrid` with groups or a tree. It says how many rows and columns it has, also those not drawn.
- **Large text.** Sizes are in `rem`, so columns and rows grow with the text of the browser. Every example of this site was opened in Chromium with text at 200 %, and no cell or button was cut off.
- **Less motion.** Nothing in the grid turns or slides for those who ask their system for less motion.
- **High contrast.** With the forced colours of Windows the grid uses the colours of the system.

## Once in Firefox and WebKit

On 29 December 2026 the examples of this site were tried in Firefox 162.0.1 and in WebKit 27.2, as Playwright ships them for Linux. Scripts sent the clicks and the keys, and the results were read from the page and from pictures of it. No person has used the grid in them from start to end.

| What | Firefox | WebKit |
| :-- | :-- | :-- |
| All 53 examples open, with no error in the console | yes | yes |
| Copy and paste with the keyboard | yes | yes |
| A date edited in a cell, and in a filter | yes | yes, see below |
| Menus, dialogs and lists of options at the edges of the window, and a page that scrolls under a menu | yes | yes |
| The last of 100,000 rows | yes | yes |
| A tap, a finger held on a cell, a row moved with a finger | yes | yes |
| Forced colours | yes | not possible: this WebKit does not replace the colours |
| [Print](../../out/print/) | yes | not possible: this WebKit does not print |

- The finger was made by a program. How the grid scrolls under a real one is not checked.
- The tallest element is 33,554,428 px in WebKit, as in Chromium. In Firefox it is about half of that, and the [limit of rows in one scroll](../../data/many/) comes from there.
- In WebKit a date is typed one part at a time, with Right between them: after two digits it does not go on by itself. A date field in an empty page does the same.

## Not checked yet

- **Screen readers.** The grid has roles, names and messages for them, but nobody has tried it with one from start to end.
- **Safari itself**, on a Mac and on an iPhone, and Chrome on a real phone. WebKit is its engine, not the whole browser.

## Up to you

- Name the grid: `ariaLabel`, or `ariaLabelledby` with the id of a title. An `aria-label` on `<wj-grid>` does not name it.
- Mark the column that names a row with `rowHeader`.
- Give a `header` to every column, also to one of buttons.
- If you change the [colours](../../start/theme/), check their contrast.
- Name the links and buttons of your templates: "Edit Amara Osei" says more than "Edit" on every row.
- Do not say something with colour alone.
