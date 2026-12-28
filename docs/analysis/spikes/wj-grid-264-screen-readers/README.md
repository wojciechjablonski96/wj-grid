# Spike: group headers and screen readers (#264, PR 1, D8)

This is the check of § 9 of [the column groups design](../../../designs/wj-grid-264-column-groups.md).
It looks at what assistive technology receives for group headers, and it settles decision D8:
whether each piece of a split group gets a "part n of m" description.

## What was checked

The automated part (2026-12-02) uses the grouped sample grid on `/dev/patterns`, in Italian, at
1280 px. The groups are "Scheda" over "Dettagli" (Importo, Data) and "Verifica" (Attivo, Note).
Nome and Azioni have no group.

[`snapshot.cjs`](snapshot.cjs) opens the page in Playwright's Chromium and does three things:

- it prints the accessibility tree of the header rowgroup (Playwright `ariaSnapshot`);
- it walks the header rows with the keyboard and prints the role, row index, column index, span
  and fragment key of the focused element after each key;
- it moves Data past Attivo with move mode, which splits both second-level groups, and repeats
  the first two steps.

Run: `npx ng serve app --port 4300` in `client/`, then
`node docs/analysis/spikes/wj-grid-264-screen-readers/snapshot.cjs <client dir>`.

Not yet done: a pass with NVDA and JAWS on Chrome and VoiceOver on Safari. It needs a person at
those screen readers. The tree below is what they read from, so the pass should confirm the
result rather than change it. If it shows otherwise, D8 is reopened.

## Result: the accessibility tree

Before the split, the tree is as designed. There is one `row` for each header row. Spacers are
not in the tree, because they carry `aria-hidden`. Group cells are `columnheader` elements named
by their label:

```text
- rowgroup:
  - row "Scheda":       columnheader "Scheda"
  - row "Dettagli Verifica":  columnheader "Dettagli", columnheader "Verifica"
  - row "Nome Importo Data Attivo Note Azioni": six columnheader
```

Keyboard walk, starting from a data cell under Importo:

| Key | Focus | `aria-rowindex` | `aria-colindex` | `aria-colspan` |
| --- | --- | --- | --- | --- |
| (data cell) | gridcell | 4 | 2 | |
| Up | columnheader Importo | 3 | 2 | |
| Up | columnheader Dettagli (`details#0`) | 2 | 2 | 2 |
| Up | columnheader Scheda (`record#0`) | 1 | 2 | 4 |
| Right | stays on Scheda, the row's only group cell | 1 | 2 | 4 |
| Down | Dettagli, keeping the origin column | 2 | 2 | 2 |
| Down | Importo again | 3 | 2 | |

After Data moves past Attivo, the second header row has four cells, "Dettagli", "Verifica",
"Dettagli" and "Verifica" (`details#0` at column 2, `review#0` at 3, `details#1` at 4, `review#1`
at 5, each with a span of 1). Up from Data reaches `details#1`. Left and Right go from one piece
to the next.

## Decision D8: no "part n of m"

Each piece of a split group is a separate column header. It has the group's label and its own
`aria-colindex` and `aria-colspan`. When a screen reader announces the column headers of a data
cell, it uses the indices, so the cell gets the group of its own column. That is the information
the user needs.

A user moving along a group row hears the same label twice, at different columns. That tells
them the group appears twice. The design asks one question: can the user tell a split group
apart from two different groups? They can, because two different groups have different labels.
Groups that share a label are already ambiguous without a split, and a description would not fix
that.

The existing grid used as a reference for behaviour adds no description to split groups.

A "part n of m" description would have a cost. It would be a new text in both languages, and it
would add an `aria-describedby` to each piece. Screen readers read that description again on
every visit to the cell.

So D8 is decided as **no description** in PR 1. Two things would reopen it: a result from the
real screen-reader pass, or a report from a user.

## Known limits

- Header rows are announced as rows by their position, like any grid row. Screen readers have no
  "group header row" concept.
- How a screen reader reads `aria-colspan` on a column header varies. Some announce the span,
  and others only use it to link cells to headers. This is outside the grid's control.
