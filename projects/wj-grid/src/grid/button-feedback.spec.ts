import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  WjGridFind,
  WjGridPaginator,
  WjGridQuickFilter,
  WjGridRowDetail,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import { WjGridLoadStrip } from '../features/pagination/wj-grid-load-strip';
import { WjGridContentGap } from '../features/content-gap/wj-grid-content-gap';
import { contrast, layered } from './testing/contrast';
import { forceColors } from './testing/forced-colors';
import {
  chooserButton,
  glyph,
  gridElement,
  groupCell,
  headerCell,
  inMoveMode,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { holdDown } from './testing/real-mouse';
import { finishTransitions } from './testing/transitions';

/* What the small buttons show under the mouse, pressed, and with their menu open (#855). */

interface Unit {
  readonly id: number;
  readonly name: string;
  readonly ward: string;
  readonly beds: number;
  readonly parentId: number | null;
}

const UNITS: readonly Unit[] = [
  { id: 1, name: 'Hospital', ward: 'A', beds: 5, parentId: null },
  { id: 2, name: 'Surgery', ward: 'A', beds: 9, parentId: 1 },
  { id: 3, name: 'Clinic', ward: 'B', beds: 2, parentId: null },
];

@Component({
  imports: [
    WjGrid,
    WjGridContentGap,
    WjGridLoadStrip,
    WjGridPaginator,
    WjGridFind,
    WjGridQuickFilter,
    WjGridRowDetail,
  ],
  template: `
    <div id="outside">Outside</div>
    <wj-grid-quick-filter [for]="grid" />
    <wj-grid-find text="i" [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="Units"
      reorderColumns
      showFilterRow
      [columnGroups]="groups"
      [columns]="columns()"
      [groupBy]="shows() === 'groups' ? ['ward'] : []"
      [moveRows]="shows() === 'handles'"
      [parentId]="shows() === 'tree' ? parentOf : undefined"
      [rowId]="rowId"
      [rows]="rows"
      [style.height.rem]="20"
      [style.width.rem]="25"
      [(filters)]="filters"
      [(quickFilter)]="search"
      [(sort)]="sort"
      (apiReady)="api = $event"
    >
      @if (shows() === 'details') {
        <ng-template [wjGridRowDetail]="rows">Detail</ng-template>
      }
    </wj-grid>
    <wj-grid-paginator [for]="grid" [pageSize]="2" />
    <wj-grid-load-strip button="Try again" [text]="null" />
    <div data-wj-grid-cell><wj-grid-content-gap button="Show more" [text]="null" /></div>
  `,
})
class UnitsHost {
  readonly shows = signal<'details' | 'groups' | 'handles' | 'tree' | null>(null);
  api?: WjGridApi<Unit>;
  readonly search = signal('');
  readonly filters = signal<WjGridFilters>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly rows = UNITS;
  readonly rowId = (row: Unit): number => row.id;
  readonly parentOf = (row: Unit): number | null => row.parentId;
  readonly groups: readonly WjGridColumnGroup[] = [{ id: 'size', header: 'Size' }];
  readonly columns = computed<readonly WjGridColumn<Unit>[]>(() => [
    ...(this.shows() === 'handles' ? [{ id: 'move', header: 'Move', rowHandle: true }] : []),
    { id: 'name', header: 'Name', field: 'name', sortable: true, filterable: true, width: 7 },
    { id: 'ward', header: 'Ward', field: 'ward', groupable: true, sortable: true, width: 6 },
    { id: 'beds', header: 'Beds', field: 'beds', columnGroup: 'size', showWhen: 'open', width: 5 },
    { id: 'id', header: 'Id', field: 'id', columnGroup: 'size', resizable: true, width: 5 },
  ]);
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

async function setUp(
  prepare: (host: UnitsHost) => unknown = () => undefined,
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(UnitsHost);
  prepare(fixture.componentInstance);
  useGrid(fixture);
  await settle();
  // Wherever the test before left the mouse.
  await userEvent.hover(document.getElementById('outside')!);
  return fixture.nativeElement as HTMLElement;
}

function find(root: HTMLElement, selector: string): HTMLElement {
  return root.querySelector<HTMLElement>(selector)!;
}

function sortArrow(header: string): HTMLElement {
  return find(headerCell(header), '.sort-indicator');
}

function background(button: HTMLElement, part?: string): string {
  finishTransitions();
  return getComputedStyle(button, part).backgroundColor;
}

const THICK_LINE = 'solid 2px';

function line(button: HTMLElement, part?: string): string {
  const { outlineStyle, outlineWidth } = getComputedStyle(button, part);
  return `${outlineStyle} ${outlineWidth}`;
}

/** How strong a background is: the opacity of its colour, from 0 to 1. */
function strength(color: string): number {
  const canvas = document.createElement('canvas').getContext('2d')!;
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  return canvas.getImageData(0, 0, 1, 1).data[3] / 255;
}

// Only Chromium lets a test hold the mouse down and switch the forced colours on.
const isChromium = server.browser === 'chromium';

interface Case {
  readonly name: string;
  readonly prepare?: (host: UnitsHost) => void;
  readonly button: (root: HTMLElement) => HTMLElement;
  readonly part?: string;
}

const CASES: readonly Case[] = [
  { name: 'the menu of a column', button: () => glyph('Name')! },
  { name: 'the sort arrow of a column', button: () => sortArrow('Name'), part: '::before' },
  {
    name: 'the sort arrow of a sorted column',
    prepare: (host) => host.sort.set([{ columnId: 'name', direction: 'asc' }]),
    button: () => sortArrow('Name'),
    part: '::before',
  },
  { name: 'the menu of a group', button: () => find(groupCell('Size'), '.menu-glyph') },
  { name: 'the toggle of a group', button: () => find(groupCell('Size'), '.group-toggle') },
  {
    name: 'the toggle of a group row',
    prepare: (host) => host.shows.set('groups'),
    button: () => find(gridElement(), '.row-group-toggle'),
  },
  {
    name: 'the toggle of a row of a tree',
    prepare: (host) => host.shows.set('tree'),
    button: () => find(gridElement(), '[data-wj-grid-tree-toggle]'),
  },
  {
    name: 'the toggle of a detail',
    prepare: (host) => host.shows.set('details'),
    button: () => find(gridElement(), '[data-wj-grid-detail-toggle]'),
  },
  {
    name: 'the handle of a row',
    prepare: (host) => host.shows.set('handles'),
    button: () => find(gridElement(), '.row-handle'),
    part: '::after',
  },
  {
    name: 'the button that empties the search',
    prepare: (host) => host.search.set('i'),
    button: (root) => find(root, 'wj-grid-quick-filter button'),
  },
  {
    name: 'the button that empties the text to find',
    button: (root) => find(root, 'wj-grid-find .clear'),
  },
  {
    name: 'the button of the next match',
    button: (root) => find(root, 'wj-grid-find .move:last-of-type'),
  },
  {
    name: 'a page button',
    button: (root) => find(root, 'wj-grid-paginator button:not([aria-disabled=true])'),
  },
  {
    name: 'the button under the rows of a server',
    button: (root) => find(root, 'wj-grid-load-strip button'),
  },
  {
    name: 'the button for the rest of a group',
    button: (root) => find(root, 'wj-grid-content-gap .button'),
  },
];

describe('WjGrid small buttons: mouse', () => {
  it.each(CASES)('$name has a background under the mouse', async ({ prepare, button, part }) => {
    const target = button(await setUp(prepare));
    expect(background(target, part)).toBe(TRANSPARENT);

    await userEvent.hover(target);

    expect(strength(background(target, part))).toBeGreaterThan(0);
  });

  it.skipIf(!isChromium).each(CASES)(
    '$name has a stronger one while pressed',
    async ({ prepare, button, part }) => {
      const target = button(await setUp(prepare));
      await userEvent.hover(target);
      const hovered = strength(background(target, part));

      await holdDown(target);

      expect(strength(background(target, part))).toBeGreaterThan(hovered);
    },
  );

  it('the words of a filter have another background under the mouse', async () => {
    await setUp((host) =>
      host.filters.set({
        name: {
          join: 'and',
          conditions: [
            { operator: 'contains', value: 'i' },
            { operator: 'contains', value: 'c' },
          ],
        },
      }),
    );
    const words = find(gridElement(), '.words');
    const rest = background(words);

    await userEvent.hover(words);

    expect(background(words)).not.toBe(rest);
  });

  it('a group row answers on the whole label, which is what is pressed', async () => {
    await setUp((host) => host.shows.set('groups'));
    const label = find(gridElement(), '[data-wj-grid-row-group-label]');

    await userEvent.hover(label, { position: { x: label.offsetWidth - 2, y: 4 } });

    expect(background(find(label, '.row-group-toggle'))).not.toBe(TRANSPARENT);
  });

  it('a disabled button has none', async () => {
    const root = await setUp();
    const previous = find(root, 'wj-grid-paginator button[aria-disabled=true]');

    await userEvent.hover(previous);

    expect(background(previous)).toBe(TRANSPARENT);
  });

  it('nor has the handle of a row while the rows are sorted', async () => {
    await setUp((host) => host.shows.set('handles'));
    await userEvent.click(headerCell('Name'), { position: { x: 12, y: 12 } });
    await settle();
    const handle = find(gridElement(), '.row-handle');
    expect(handle.getAttribute('aria-disabled')).toBe('true');

    await userEvent.hover(handle);

    expect(background(handle, '::after')).toBe(TRANSPARENT);
  });

  it('nor has a sort arrow while a click places a column', async () => {
    await setUp();
    await userEvent.click(glyph('Ward')!);
    await settle();
    await userEvent.click(item('Move column'));
    await settle();
    expect(inMoveMode()).toBe(true);

    // Forced: the pointer goes through the arrow, to its header.
    await userEvent.hover(sortArrow('Name'), { force: true });

    expect(background(sortArrow('Name'), '::before')).toBe(TRANSPARENT);
  });

  it('a button of a dialog has one, and a disabled one has none', async () => {
    let host!: UnitsHost;
    await setUp((created) => (host = created));
    host.api!.openColumnChooser();
    await settle();

    // The main button is filled at rest too (#859, D6).
    const rest = background(chooserButton('Done'));
    await userEvent.hover(chooserButton('Done'));
    expect(background(chooserButton('Done'))).not.toBe(rest);

    expect(chooserButton('Reset columns').getAttribute('aria-disabled')).toBe('true');
    await userEvent.hover(chooserButton('Reset columns'));
    expect(background(chooserButton('Reset columns'))).toBe(TRANSPARENT);
  });
});

describe('WjGrid small buttons: open menu', () => {
  it('the button of a column stays pressed while its menu is open', async () => {
    await setUp();

    await userEvent.click(glyph('Name')!);
    await settle();
    await userEvent.hover(document.getElementById('outside')!);

    expect(strength(background(glyph('Name')!))).toBeGreaterThan(0);
    expect(background(glyph('Ward')!)).toBe(TRANSPARENT);

    await press('{Escape}');
    expect(background(glyph('Name')!)).toBe(TRANSPARENT);
  });

  it('so does that of a group, and not that of its columns', async () => {
    await setUp();
    const button = find(groupCell('Size'), '.menu-glyph');

    await userEvent.click(button);
    await settle();
    await userEvent.hover(document.getElementById('outside')!);

    expect(strength(background(button))).toBeGreaterThan(0);
    expect(background(glyph('Id')!)).toBe(TRANSPARENT);
  });
});

describe('WjGrid small buttons: colours', () => {
  it.each(['light', 'dark'])(
    'the button can be told from its hovered header, %s',
    async (scheme) => {
      const root = await setUp();
      root.style.colorScheme = scheme;

      await userEvent.hover(glyph('Name')!);

      const header = background(headerCell('Name'));
      expect(strength(header)).toBe(1);
      const over = layered(header, background(glyph('Name')!));
      expect(contrast(over, header)).toBeGreaterThan(1.1);
      expect(contrast(getComputedStyle(glyph('Name')!).color, over)).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(['light', 'dark'])(
    'the sort arrow is at full strength on its background, %s',
    async (scheme) => {
      const root = await setUp();
      root.style.colorScheme = scheme;
      const arrow = sortArrow('Name');

      await userEvent.hover(arrow);

      const header = background(headerCell('Name'));
      const over = layered(header, background(arrow, '::before'));
      expect(contrast(over, header)).toBeGreaterThan(1.1);
      expect(getComputedStyle(arrow).opacity).toBe('1');
      expect(contrast(getComputedStyle(arrow).color, over)).toBeGreaterThanOrEqual(3);
    },
  );

  // An app may set an opaque one.
  it.each(CASES.filter(({ part }) => part !== undefined))(
    '$name keeps its background under its sign',
    async ({ prepare, button, part }) => {
      const target = button(await setUp(prepare));

      expect(getComputedStyle(target).isolation).toBe('isolate');
      expect(getComputedStyle(target, part).zIndex).toBe('-1');
    },
  );

  it('an app sets both backgrounds', async () => {
    const root = await setUp();
    root.style.setProperty('--wj-grid-button-hover-background', 'rgb(1, 2, 3)');
    root.style.setProperty('--wj-grid-button-active-background', 'rgb(4, 5, 6)');

    await userEvent.hover(glyph('Name')!);
    expect(background(glyph('Name')!)).toBe('rgb(1, 2, 3)');

    await userEvent.click(glyph('Name')!);
    await settle();
    expect(background(glyph('Name')!)).toBe('rgb(4, 5, 6)');
  });

  it.skipIf(!isChromium).each(CASES)(
    '$name has a line in forced colours',
    async ({ prepare, button, part }) => {
      await forceColors();
      const target = button(await setUp(prepare));
      expect(line(target, part)).not.toBe(THICK_LINE);

      await userEvent.hover(target);

      expect(line(target, part)).toBe(THICK_LINE);
    },
  );

  it.skipIf(!isChromium)('so has the button of an open menu', async () => {
    await forceColors();
    await setUp();

    await userEvent.click(glyph('Name')!);
    await settle();
    await userEvent.hover(document.getElementById('outside')!);

    expect(line(glyph('Name')!)).toBe(THICK_LINE);
    expect(line(glyph('Ward')!)).not.toBe(THICK_LINE);
  });
});
