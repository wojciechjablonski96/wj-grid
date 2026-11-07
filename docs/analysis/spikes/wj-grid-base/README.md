# Spike: base of `wj-grid` (#253)

Throwaway prototype that backs the decision in ADR-0007 ("Base: own layout"). Plain HTML and
JavaScript, no Angular: it measures the DOM strategy, not the framework. Not part of the product.

Run: serve this folder (`npx http-server docs/analysis/spikes/wj-grid-base`), open the page in a
visible tab, press a button (or call `__run('a')` / `__run('b')` from the console).

- **A**: CSS Grid with ARIA roles (`grid`, `row`, `columnheader`, `gridcell`), sticky header, a pool
  of row elements positioned with `transform`, recycled on scroll; roving `tabindex` and keyboard
  navigation (arrows, Page Up/Down, Home/End, Ctrl+Home/End).
- **B**: a native `<table>` rendered a window at a time inside a transformed wrapper, which is how
  a table on top of `cdk-virtual-scroll` works (emulated, the CDK itself is not used here).

Data: 50 000 rows × 30 columns (text, integer, decimal, ISO date), deterministic.

## Result (Edge 156, Windows 11, 120 Hz display, tab visible, 1699 px wide)

| | A: CSS Grid + own scroller | B: table + window |
| --- | --- | --- |
| First paint | 30 ms | 20 ms |
| Scroll, average | 117 fps | 117 fps |
| Scroll, p95 frame | 13 ms | 13 ms |
| Frames over 20 ms (of ~470) | 10 | 3 |
| Sort, number column | 24 ms | 24 ms |
| Sort, text column (`Intl.Collator`) | 143–157 ms | 160–177 ms |
| DOM nodes | ~840 | ~840 |

Bars (roadmap): 60 fps, first paint < 200 ms, sort < 300 ms. Both meet them with a wide margin.
An earlier run in a hidden tab gave 1 fps: browsers throttle `requestAnimationFrame` there, so such
runs are discarded.

Keyboard on A (headless run): Down, Right, Page Down, Ctrl+End (row 50 001, column 30) and
Ctrl+Home all land on the expected cell, with the viewport following.

## Not measured here

360 px and dark appearance of the real component, screen reader, 200 % font size, column
virtualisation: they belong to the issues that build the component (#256, #258, #267).
