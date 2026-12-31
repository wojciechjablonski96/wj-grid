import { point } from './chart-shapes';

/** How far the widest shape goes from its middle, in parts of its radius. */
export const MARKER_REACH = 1.25;

/** The corners of each shape, from its middle, in parts of its radius. */
const CORNERS: readonly (readonly (readonly [number, number])[])[] = [
  // The first shape is a circle, and has none.
  [],
  // A square, a triangle and a diamond.
  [
    [-0.9, -0.9],
    [0.9, -0.9],
    [0.9, 0.9],
    [-0.9, 0.9],
  ],
  [
    [0, -1.1],
    [1.1, 0.9],
    [-1.1, 0.9],
  ],
  [
    [0, -MARKER_REACH],
    [MARKER_REACH, 0],
    [0, MARKER_REACH],
    [-MARKER_REACH, 0],
  ],
  // A cross and a plus.
  [
    [-1, -0.5],
    [-0.5, -1],
    [0, -0.5],
    [0.5, -1],
    [1, -0.5],
    [0.5, 0],
    [1, 0.5],
    [0.5, 1],
    [0, 0.5],
    [-0.5, 1],
    [-1, 0.5],
    [-0.5, 0],
  ],
  [
    [-0.35, -1.1],
    [0.35, -1.1],
    [0.35, -0.35],
    [1.1, -0.35],
    [1.1, 0.35],
    [0.35, 0.35],
    [0.35, 1.1],
    [-0.35, 1.1],
    [-0.35, 0.35],
    [-1.1, 0.35],
    [-1.1, -0.35],
    [-0.35, -0.35],
  ],
];

/** How far the handles of a curve are for a quarter of a circle. */
const HANDLE = 0.5523;

/** The path of the marker of a series: each has its own shape, as colours look alike (#891, D12). */
export function markerPath(shape: number, x: number, y: number, radius: number): string {
  const corners = CORNERS[shape % CORNERS.length];
  if (corners.length === 0) {
    return circlePath(x, y, radius);
  }
  const points = corners.map(([dx, dy]) => point(x + dx * radius, y + dy * radius));
  return `M${points.join('L')}Z`;
}

function circlePath(x: number, y: number, radius: number): string {
  const at = (dx: number, dy: number) => point(x + dx * radius, y + dy * radius);
  return [
    `M${at(0, -1)}`,
    `C${at(HANDLE, -1)} ${at(1, -HANDLE)} ${at(1, 0)}`,
    `C${at(1, HANDLE)} ${at(HANDLE, 1)} ${at(0, 1)}`,
    `C${at(-HANDLE, 1)} ${at(-1, HANDLE)} ${at(-1, 0)}`,
    `C${at(-1, -HANDLE)} ${at(-HANDLE, -1)} ${at(0, -1)}Z`,
  ].join('');
}
