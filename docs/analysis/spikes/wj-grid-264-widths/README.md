# Spike: column widths from a pure solver (#264, PR 0a)

Measurements behind decision D1 of
[the column groups design](../../../designs/wj-grid-264-column-groups.md): the widths of the
columns come from `core/logic/column-widths.ts` instead of the browser's flex. They compare the
branch with `develop` on the measure harness of the patterns page (`/dev/patterns`, the
*Performance* section).

Run: serve `develop` with the harness commit cherry-picked (`628c4d4`) on port 4201 and the branch
on port 4200 (`npx ng serve rota --port …`), then `node measure.cjs <client dir> > results.json`.
The script ([`measure.cjs`](measure.cjs)) opens each server in Playwright's Chromium and reads the
harness:

- *Measure column geometry*: each header cell's offset from the row's start edge and its width,
  and the largest gap between a header cell and the body cell of its column in the first row.
- *Measure dragging*: 4 s of dragging the first column's handle, one move per frame.

RTL is set with `dir="rtl"` on `<html>`, 200 % text with `font-size: 200%` on `<html>`.

Column sets:

- **Fixed**: 30 columns of `width: 8`, columns 2 to 9 hidden below 50 rem. No pinned column.
- **Flexible**: 8 columns, all shown. A first column of `width: 12` pinned to the start, then
  `flex` 1, `minWidth: 12`, `maxWidth: 10`, `width: 8`, `flex: 2`, `flex` 1 and `minWidth: 12`.

## Result: geometry (headless Chromium of Playwright 1.65, Windows 11, 2026-12-01)

Each cell is the combination at 360, 840 and 1280 px wide, in LTR and RTL, at 100 % and 200 % text:
24 combinations, each on both servers.

| | Combinations | Header-to-body gap, `develop` | Header-to-body gap, branch | Branch differs from `develop` |
| --- | --- | --- | --- | --- |
| Fixed set | 12 | 0 px | 0 px | no (0 px) |
| Flexible set, columns at their minimum (360 and 840 px, and 1280 px at 200 %) | 10 | 0 px | 0 px | no (0 px) |
| Flexible set, 1280 px at 100 %, LTR and RTL | 2 | **9.59 px** | 0 px | yes, by up to 28.9 px |

The flexible set at 1280 px and 100 % text, header cells (offset + width, px), the same in LTR and
RTL:

| Column | `develop` | Branch |
| --- | --- | --- |
| pinned, `width: 12` | 0 + 192 | 0 + 192 |
| `flex` 1 | 192 + 98.8 | 192 + 89 |
| `minWidth: 12` | 290.8 + 192 | 281 + 192 |
| `maxWidth: 10` | 482.8 + 98.8 | 473 + 89.25 |
| `width: 8` | 581.59 + 128 | 562.25 + 128 |
| `flex: 2` | 709.59 + 149.61 | 690.25 + 178.5 |
| `flex` 1 | 859.2 + 98.8 | 868.75 + 89.25 |
| `minWidth: 12` | 958 + 192 | 958 + 192 |

On `develop` a `flex: 2` column gets 1.51 times a `flex` 1 column, because the browser adds each
cell's padding to its share. The header cells and the body cells have different padding, so the
two rows disagree by 9.59 px. On the branch the ratio is exactly 2 (178.5 / 89.25, 89 after the
carried rounding), and the header and body rows match. This is the behaviour change described in
§ 4 of the design ("exact flex ratios"). Where no column has free space to share, the solver and
the browser agree to the pixel.

## Result: dragging (1280 px, 100 % text, 3 runs each)

| | `develop` | Branch |
| --- | --- | --- |
| Fixed set: dropped frames, p95, max | 0 %, 16.7 ms, 16.8 ms | 0 %, 16.7 ms, 16.8 ms |
| Flexible set: dropped frames, p95, max | 0 %, 16.7 ms, 16.8 ms | 0 %, 16.7 ms, 16.8 ms |

Headless Chromium runs `requestAnimationFrame` at 60 Hz, so every run sits on the frame rate: the
solver adds no frame time a 60 Hz run can see. A visible tab on a 120 Hz display is the stricter
check.

## Not measured here

- Firefox and Safari: to run by hand on the patterns page, with the same combinations.
- A visible browser tab on a high refresh rate display, for the drag p95.
- The flexible set without its pinned column: the harness has no switch for it. The fixed set
  covers the unpinned case only for columns without free space.
