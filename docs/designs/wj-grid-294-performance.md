# wj-grid #294: 100,000 rows and 100 columns

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-26
- **Issue:** [#294](https://github.com/wojciechjablonski96/rota/issues/294)
- **Builds on:** the benchmark (#271), the quick filter (#274), the folded texts (#272), the formats of columns (#258)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The benchmark runs on 50,000 rows and at most 30 columns in CI. This issue measures the grid at twice the rows and 100 columns, fixes what is slow, and keeps that size in CI. One thing was slow: the first word of a quick filter, 7.4 s. It now takes 1.0 to 1.4 s, by how busy the computer is.

## What was measured

The production build of the bench app with 100,000 rows of the `wide` set, headless Chromium, on the developer's PC while its CI runner was busy. First paint, the sorts and scrolling come from `window.wjGridBench`; the rest from the buttons of the page. Medians, in ms to the settled render.

| At 100,000 rows, 100 columns | Measured | Bar |
| :-- | --: | --: |
| First paint | 20 | 200 |
| Sort by text / number / date | 188 / 75 / 126 | 300 |
| Scrolling down / sideways, task per step | 5.7 / 6.3 | 8 |
| Longest frame, down | 66 | 150 |
| Filter by a condition, on text | 98 | 200 |
| Values for the filter dialog, a text column | 454 | none |
| **Quick filter, first word** | **7400** | 1000, for 8 columns (#274) |
| Quick filter, next words | 23 | 200 |
| 100 changed rows, sorted by text / number | 49 / 46 | 50 |
| Every row new, sorted | 179 | none |
| Select every row; one row less | 16; 12 | 200 (#275) |
| A range of every cell, one row less | 14 | 50, for 50,000 × 30 (#276) |
| Move / hide a column | 14 / 13 | none |
| Group; open every group | 26; 14 | 300 |
| Tree: open every row; next word of the quick filter | 21; 59 | 300; 200 |
| Row details: open the first | 44 | 300 |

Not measured: exports, repeated values, cards at this size, and filters on a date column.

**A fault of the bench.** The grid does not fold again a text that is the same as before (#282), and the page only set the columns again between two runs. So every run after the first left folding out, and the first one is not counted. That gave 3.7 s. The page now takes the rows away while a word is on, which empties what the grid keeps, before each run.

**Where the 7.4 s go.** A quarter of the columns are dates: 2.5 million days are read and written, of which 420 are different. The rest is mostly folding, about 93 million characters one at a time.

**Memory.** With the data of the page in use, 212 MB after a collection, and 380 MB after a quick filter: the grid keeps the texts it searched, as shown and folded.

## Goals

- The first word of a quick filter on the `wide` set at 100,000 rows takes under 1.5 s on the machine of #268. The 1 s of #274 stays the target for 8 columns.
- A PR that makes first paint, a sort, scrolling or that first word miss its budget at this size fails in CI.

## Non-Goals

- Work in a web worker or in slices. No other step measured is over its bar, so #260's Alternative F stays closed.
- Columns with a `format` of the app: the grid cannot know what it reads (signals too), so it calls it each time.
- Less memory for the quick filter: the texts are what makes the next words fast.

## Decisions

- **D1. A column remembers the text of its days.** The default format of a `date` column keeps the text of each string of ten characters, the length of `yyyy-mm-dd`, up to 10,000 of them: more than 27 years. Past that the others are written each time.
  - Any string of that length is safe, a day or not: its text depends only on the string, the locale and the time zone.
  - The memory belongs to a resolved column, and each part of the grid resolves its own. The quick filter's lives as long as one reading of the texts.
  - Known limit: if the time zone of the computer changes while the page is open, a remembered day keeps its text. The formatter keeps its first time zone already.
- **D2. ASCII is folded at once.** `textFold` lowers a text with only ASCII characters in one call. In a text with others, it folds only those one at a time. A locale with its own rule for an ASCII letter (such as Turkish or Lithuanian) is found by folding the 128 characters once, and folds as before.
- **D3. The size in CI.** One new group of the driver loads `[100_000, 100, 'wide']`, the quick filter last, as what it keeps stays in memory:

  | Key | Bar |
  | :-- | --: |
  | `wide.firstPaint` | 200 |
  | `wide.sort.text.asc` | 300 |
  | `wide.block.taskPerStep`, `wide.inline.taskPerStep` | 8 |
  | `wide.block.longestFrame`, `wide.inline.longestFrame` | 150 |
  | `wide.quickFilter.first` | 1500 |

  - `BenchApi.quickFilter(text)` gives the time of a first word. It empties what the grid keeps, as the page does, collects garbage, then writes the word and waits for the settled render. It rejects when the row count did not fall. The word is `alpha`, which a part of the rows have. `load` empties the quick filter.
  - The budgets start as `null` and are set by D6 of #271, from two runs on different days. Only the new keys get one; the others stay. The new CPU models join the list, and the note of `calibration` says which keys the date is for. A budget over its bar is handled as #271 says.
  - The runners of CI are slower than the developer's PC: about twice for a sort. So the first word may be over its bar there, and its budget too. That is reported, and does not change the goal, which is for the machine of #268.
  - Changed rows stay out of CI at this size: their bar is for 50,000 rows, where CI checks them.
- **D4. The page offers both sizes:** a "Rows" select with `BENCH_ROW_COUNT` and 100,000. Changing it drops the data sets made for the other size.

## Alternatives

Measured on the same machine, first word of the quick filter, median of 5:

| Variant | ms |
| :-- | --: |
| Before | 7400 |
| D1 alone | 4659 |
| Days remembered by their local date, whatever the kind of value | 6448 |
| D1 and D2 | 1040 to 1402, over six runs |

- **By local date** would also help `Date`s and timestamps, but each value must first become a date, which is most of the cost for strings.
- **Remember each number too.** Numbers repeat far less, and the profile gives them a small part.
- **One memory for the whole page.** It would need a key with the locale and would never be freed.

## Risks

| Risk | Mitigation |
| :-- | :-- |
| D1 gains nothing for timestamps and `Date`s, and less for days that repeat little (birth dates) | D2 helps every column; the goal is for the bench data |
| D2 gains little for texts mostly in another alphabet | they fold as fast as before; Hebrew was checked |
| D2 folds a text differently than before | a spec compares a text with its characters folded one by one; 200,000 texts in 16 locales gave the same results |
| The bench job in CI takes longer | the whole run, build included, takes 1 minute on the developer's PC; the job may take 20 |

## Checks

- Specs: a day is written once and a timestamp each time; ten characters that are no day are shown as they are; more days than the column remembers have the right text; a text folds to what its characters fold to.
- The first word measured again in the PR.

## Implementation Plan

1. **PR 1:** D1, D2, D4 and the fault of the bench.
2. **PR 2:** D3 with `null` budgets, the README of the bench and the tables of #271.
3. **PR 3:** the budgets, after two runs on different days. #294 closes with it.
