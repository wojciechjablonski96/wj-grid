/**
 * The icons of the grid (#856, D1): the `d` of one SVG path each, drawn as a line in a box of
 * 16 by 16. A dot is a line of almost no length, whose round ends draw it.
 */
export const ICON_PATHS = {
  'arrow-up': 'M8 13V3.5M4.5 7 8 3.5 11.5 7',
  'arrow-down': 'M8 3v9.5M4.5 9 8 12.5 11.5 9',
  unsorted: 'M5 6l3-3 3 3M5 10l3 3 3-3',
  more: 'M8 3.5h.01M8 8h.01M8 12.5h.01',
  grip: 'M6 3.5h.01M10 3.5h.01M6 8h.01M10 8h.01M6 12.5h.01M10 12.5h.01',
  filter: 'M2.75 3.5h10.5L9.5 8.25v4.25l-3-1.5V8.25z',
  'filter-off': 'M9.5 8l3.75-4.5H2.75L6.5 8.25V11M10 10l3.5 3.5M13.5 10 10 13.5',
  'chevron-up': 'M3.5 10 8 5.5 12.5 10',
  'chevron-down': 'M3.5 6 8 10.5 12.5 6',
  'chevron-left': 'M10 3.5 5.5 8l4.5 4.5',
  'chevron-right': 'M6 3.5 10.5 8 6 12.5',
  first: 'M12 3.5 7.5 8l4.5 4.5M4 3.5v9',
  last: 'M4 3.5 8.5 8 4 12.5M12 3.5v9',
  close: 'M4 4l8 8M12 4l-8 8',
  check: 'M3 8.5 6.5 12 13 4.5',
  plus: 'M8 3v10M3 8h10',
  calculate:
    'M4 2.5h8v11H4zM6.25 5.25h3.5M6.25 8.25h.01M9.75 8.25h.01M6.25 10.75h.01M9.75 10.75h.01',
  group: 'M2.5 3.5h11M6 8h7.5M6 12.5h7.5',
  'group-off': 'M2.5 3.5h11M6 8h1.5M6 12.5h1.5M10 8.5l3.5 3.5M13.5 8.5 10 12',
  width: 'M2 8h12M5 5 2 8l3 3M11 5l3 3-3 3',
  fit: 'M2 3v10M14 3v10M4.75 8h6.5M7 5.75 4.75 8 7 10.25M9 5.75 11.25 8 9 10.25',
  undo: 'M6 3.5l-3 3 3 3M3 6.5h6.5a3.25 3.25 0 0 1 0 6.5H6',
  'pin-left': 'M3 3v10M13.5 8h-7M9.5 5l-3 3 3 3',
  'pin-right': 'M13 3v10M2.5 8h7M6.5 5l3 3-3 3',
  'pin-off': 'M6 2.5h4.5M10 2.5v4l2 3M4 9.5h5.5M6.5 6.5 4 9.5M8 9.5V14M2.5 2.5l11 11',
  move: 'M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6 2 8l2 2M12 6l2 2-2 2',
  'move-to': 'M7 3H3v10h4M6.5 8h7M10.5 5l3 3-3 3',
  hide: 'M2 8c1.5-2.7 3.5-4 6-4s4.5 1.3 6 4c-1.5 2.7-3.5 4-6 4s-4.5-1.3-6-4zM3 13 13 3',
  search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.75 10.75 14 14',
  columns: 'M2.5 3h11v10h-11zM6.25 3v10M9.75 3v10',
  edit: 'M3 13l.75-3L10.5 3.25l2.25 2.25L6 12.25zM9 4.75 11.25 7',
  note: 'M3 3h10v7l-3 3H3zM13 10h-3v3M5.5 6h5M5.5 8.5h2.5',
  chart: 'M2.5 2.5v11h11M5.5 11V8M8.5 11V4.5M11.5 11V6.5',
  copy: 'M5.75 5.75h7.5v7.5h-7.5zM10.25 5.75v-3h-7.5v7.5h3',
  paste: 'M6 3.5H3.5v10h9v-10H10M6 2.5h4v2H6zM6 8h4M6 10.5h4',
  'fill-down': 'M8 2.5v7M5 6.5l3 3 3-3M3 13h10',
  select: 'M3 5.5V3h2.5M10.5 3H13v2.5M13 10.5V13h-2.5M5.5 13H3v-2.5M6.5 6.5h3v3h-3z',
} as const;

/** The name of an icon of the grid. */
export type IconName = keyof typeof ICON_PATHS;

/** Those with a direction along the line of text: mirrored from right to left (#856, D5). */
export const MIRRORED_ICONS: ReadonlySet<IconName> = new Set<IconName>([
  'first',
  'last',
  'chevron-left',
  'chevron-right',
  'group',
  'group-off',
  'move-to',
]);

/** Those drawn with dots, which need a thicker line. */
export const DOTTED_ICONS: ReadonlySet<IconName> = new Set<IconName>(['more', 'grip']);
