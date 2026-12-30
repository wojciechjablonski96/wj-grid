import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridPin,
  WjGridSidePanel,
} from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  chooserAnnouncement,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  headerCell,
  headers,
  inMoveMode,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { dragRowBy, dragRowTo, listHandle, listRow, listText } from './testing/list-dragging';
import { middle, mouseDown, release } from './testing/mouse';
import { type Person, people } from './testing/people';
import { type ClientPoint, dragWithFinger, dragWithMouse } from './testing/real-mouse';

/*
 * Columns dragged in the list of the column chooser and of the side panel, in a whole grid (#858).
 * The list on its own is in core/column-list/wj-grid-column-list.spec.ts.
 */

const T = WJ_GRID_EN.texts;

@Component({
  imports: [WjGrid, WjGridSidePanel],
  template: `
    @if (hasGrid()) {
      <wj-grid
        #grid
        ariaLabel="People"
        pinColumns
        reorderColumns
        style="width: 40rem; height: 15rem"
        [columnGroups]="groups()"
        [columns]="columns()"
        [rows]="rows"
        [rowId]="rowId"
        [(order)]="order"
        [(pinning)]="pinning"
        [(visibility)]="visibility"
        (orderChange)="writes.push($event)"
        (apiReady)="api = $event; port = grid"
      />
    }
    @if (hasPanel()) {
      <wj-grid-side-panel [for]="port!" />
    }
    <button type="button" id="outside">Outside</button>
  `,
})
class DragHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', filterable: true, hideable: true },
    { id: 'age', header: 'Age', field: 'age', filterable: true, hideable: true },
    { id: 'id', header: 'Id', field: 'id', hideable: true },
    { id: 'city', header: 'City', field: 'city', filterable: true, hideable: true },
  ]);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = people(100);
  readonly rowId = (row: Person): number => row.id;
  readonly order = signal<readonly string[]>([]);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly hasGrid = signal(true);
  readonly hasPanel = signal(false);
  readonly writes: (readonly string[])[] = [];
  api: WjGridApi<Person> | undefined;
  /** Kept after the grid went, as an app might. */
  port: object | undefined;
}

let fixture: ComponentFixture<DragHost>;
let host: DragHost;

async function setUp(configure: (h: DragHost) => void): Promise<void> {
  fixture = TestBed.createComponent(DragHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const dialog = (): HTMLDialogElement | null =>
  (fixture.nativeElement as HTMLElement).querySelector('dialog.chooser');

async function openChooser(configure: (h: DragHost) => void = () => undefined): Promise<void> {
  await setUp(configure);
  host.api!.openColumnChooser();
  await settle();
  onTestFinished(() => dialog()?.close());
}

async function openPanel(configure: (h: DragHost) => void = () => undefined): Promise<void> {
  fakeDelays();
  await setUp(configure);
  host.hasPanel.set(true);
  await settle();
}

const panel = (): HTMLElement =>
  (fixture.nativeElement as HTMLElement).querySelector('wj-grid-side-panel')!;

const said = (): string => panel().querySelector('[aria-live]')!.textContent.trim();

/** The headers of the filters in the panel. */
const filters = (): string[] =>
  Array.from(panel().querySelectorAll('.filter .header'), ({ textContent }) => textContent.trim());

/** Age and Id are in a group. */
function group(keepTogether: boolean): (h: DragHost) => void {
  return (h) => {
    h.groups.set([{ id: 'facts', header: 'Facts', keepTogether }]);
    h.columns.update((columns) =>
      columns.map((column) =>
        ['age', 'id'].includes(column.id) ? { ...column, columnGroup: 'facts' } : column,
      ),
    );
  };
}

/** Enough columns for a list that scrolls. */
function manyColumns(h: DragHost): void {
  h.columns.set(
    Array.from({ length: 40 }, (_, index) => ({
      id: `c${index}`,
      header: `Column ${index}`,
      field: 'name',
      hideable: true,
    })),
  );
}

describe('a column dragged in the chooser (#858)', () => {
  it('shows its place in the list, and moves in the grid once, at the release', async () => {
    await openChooser();
    await dragRowTo(dialog()!, 'city', 'age');
    expect(listText(dialog()!)).toBe('Name City Age Id');
    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(host.writes).toEqual([]);

    await release();
    expect(host.writes).toEqual([['name', 'city', 'age', 'id']]);
    expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(listText(dialog()!)).toBe('Name City Age Id');
    expect(chooserAnnouncement()).toBe(T.chooserPosition('City', 2, 4));
    expect(active()).toBe(listRow(dialog()!, 'city').querySelector('input'));
  });

  it('gets the order that the buttons give', async () => {
    await openChooser(group(false));
    await dragRowTo(dialog()!, 'city', 'facts:age');
    await release();
    const dragged = host.order();
    host.order.set([]);
    await settle();
    const up = (): HTMLElement =>
      listRow(dialog()!, 'city').querySelector<HTMLElement>('[data-move="up"]')!;
    while (listText(dialog()!) !== 'Name City Facts[Age Id]') {
      await userEvent.click(up());
      await settle();
    }
    expect(host.order()).toEqual(dragged);
  });

  it('stays on its pin side', async () => {
    await openChooser((h) => h.pinning.set({ name: 'start' }));
    await dragRowBy(dialog()!, 'city', -400);
    expect(listText(dialog()!)).toBe('Name City Age Id');
    await release();
    expect(headers()).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(host.pinning()).toEqual({ name: 'start' });
  });

  it('does not leave a group that is kept together, nor enter one', async () => {
    await openChooser(group(true));
    await dragRowBy(dialog()!, 'age', 400);
    expect(listText(dialog()!)).toBe('Name Facts[Id Age] City');
    await release();
    expect(host.order()).toEqual(['name', 'id', 'age', 'city']);

    const row = listRow(dialog()!, 'name').getBoundingClientRect().height;
    await dragRowBy(dialog()!, 'name', 1.6 * row);
    expect(listText(dialog()!)).toBe('Facts[Id Age] Name City');
    await release();
  });

  it('moves with its whole group by the handle of the heading', async () => {
    await openChooser(group(false));
    await dragRowBy(dialog()!, 'facts:age', -400);
    await release();
    expect(listText(dialog()!)).toBe('Facts[Age Id] Name City');
    expect(host.writes).toEqual([['age', 'id', 'name', 'city']]);
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Facts', 1, 4));
  });

  it('is moved while it is hidden', async () => {
    await openChooser((h) => h.visibility.set({ id: false }));
    await dragRowTo(dialog()!, 'id', 'name');
    await release();
    expect(host.order()).toEqual(['id', 'name', 'age', 'city']);
    expect(headers()).toEqual(['Name', 'Age', 'City']);
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Id', 1, 4));
  });

  it('is let go at its own place without a write, and it is said where it is', async () => {
    await openChooser();
    await dragRowBy(dialog()!, 'id', 10);
    await release();
    expect(host.writes).toEqual([]);
    expect(chooserAnnouncement()).toBe(T.chooserPosition('Id', 3, 4));
  });

  it('keeps the top of the dialog where it is, also when a heading is added', async () => {
    await openChooser(group(false));
    const top = (): number => dialog()!.getBoundingClientRect().top;
    const before = top();
    const height = listRow(dialog()!, 'city').getBoundingClientRect().height;
    const styles = dialog()!.getAttribute('style');

    await dragRowBy(dialog()!, 'city', -1.6 * height);
    expect(listText(dialog()!)).toBe('Name Facts[Age] City Facts[Id]');
    expect(top()).toBeCloseTo(before, 0);

    await userEvent.keyboard('{Escape}');
    await settle();
    expect(top()).toBeCloseTo(before, 0);
    expect(dialog()!.getAttribute('style') ?? '').toBe(styles ?? '');
  });

  it('does not scroll the grid or the page behind a short list', async () => {
    const tall = document.createElement('div');
    tall.style.height = '300vh';
    document.body.append(tall);
    onTestFinished(() => tall.remove());
    await openChooser();
    const scrolled: EventTarget[] = [];
    const listener = (event: Event): void => void scrolled.push(event.target!);
    document.addEventListener('scroll', listener, { capture: true });
    onTestFinished(() => document.removeEventListener('scroll', listener, { capture: true }));
    await dragRowBy(dialog()!, 'name', window.innerHeight);
    await frames(10);
    expect(scrolled).toEqual([]);
    await release();
  });

  it('scrolls a long list', async () => {
    await openChooser(manyColumns);
    const list = dialog()!.querySelector<HTMLElement>('.columns')!;
    await dragRowBy(dialog()!, 'c0', window.innerHeight);
    await expect.poll(() => list.scrollTop).toBeGreaterThan(100);
    await userEvent.keyboard('{Escape}');
    expect(host.writes).toEqual([]);
  });
});

describe('Escape during a drag in the chooser (#858, D8)', () => {
  it('ends the drag and not the dialog, which the next one closes', async () => {
    await openChooser();
    await dragRowTo(dialog()!, 'city', 'name');
    await press('{Escape}');
    expect(listText(dialog()!)).toBe('Name Age Id City');
    expect(dialog()!.open).toBe(true);
    expect(chooserAnnouncement()).toBe(T.chooserPosition('City', 4, 4));

    await press('{Escape}');
    expect(dialog()).toBeNull();
    expect(host.writes).toEqual([]);
  });

  it('may be held down', async () => {
    await openChooser();
    await dragRowTo(dialog()!, 'city', 'name');
    await press('{Escape>4/}');
    expect(listText(dialog()!)).toBe('Name Age Id City');
    expect(dialog()!.open).toBe(true);
  });
});

describe('a column dragged in the side panel (#858)', () => {
  it('moves in the grid at the release, and the panel says so', async () => {
    await openPanel();
    await dragRowTo(panel(), 'city', 'name');
    expect(filters()).toEqual(['Name', 'Age', 'City']);
    expect(host.writes).toEqual([]);

    await release();
    expect(host.writes).toEqual([['city', 'name', 'age', 'id']]);
    expect(headers()).toEqual(['City', 'Name', 'Age', 'Id']);
    expect(filters()).toEqual(['City', 'Name', 'Age']);
    expect(active()).toBe(listRow(panel(), 'city').querySelector('input'));
    await elapse();
    expect(said()).toBe(T.chooserPosition('City', 1, 4));
    expect(announcement()).toBe('');
  });

  it('leaves the focus after a press on a handle that never drags', async () => {
    await openPanel();
    const outside = document.getElementById('outside')!;
    outside.focus();
    const handle = listHandle(panel(), 'city');
    mouseDown(handle);
    await release();
    handle.click();
    await settle();
    expect(active()).toBe(outside);
  });

  /** Id is one place to the left, by keys that are not confirmed yet. */
  async function moveByKeys(): Promise<void> {
    headerCell('Id').focus();
    await press('{Shift>}{F10}{/Shift}');
    item(T.menuMove).click();
    await settle();
    await press('{ArrowLeft}');
    expect(inMoveMode()).toBe(true);
    host.writes.length = 0;
  }

  it('is given up without an end to a move by keys in the grid', async () => {
    await openPanel();
    await moveByKeys();
    await dragRowTo(panel(), 'city', 'name');
    await press('{Escape}');
    expect(inMoveMode()).toBe(true);
    expect(host.writes).toEqual([]);
  });

  it('ends a move by keys in the grid when it moves', async () => {
    await openPanel();
    await moveByKeys();
    await dragRowTo(panel(), 'city', 'name');
    await release();
    expect(inMoveMode()).toBe(false);
    expect(headers()[0]).toBe('City');
  });

  it('writes and says nothing once the grid is gone', async () => {
    await openPanel();
    await dragRowTo(panel(), 'city', 'name');
    host.hasGrid.set(false);
    await settle();
    await release();
    await dragRowTo(panel(), 'city', 'name');
    await press('{Escape}');
    await elapse();
    expect(host.writes).toEqual([]);
    expect(said()).toBe('');
  });
});

describe.runIf(server.browser === 'chromium')(
  'the mouse and the finger of the browser (#858)',
  () => {
    const PLACES = [
      { what: 'in one run', from: 'city', to: 'name', text: 'City Name Facts[Age Id]' },
      { what: 'out of its group', from: 'id', to: 'name', text: 'Facts[Id] Name Facts[Age] City' },
      { what: 'to the start of its run', from: 'id', to: 'age', text: 'Name Facts[Id Age] City' },
    ];

    /** The handle of a row, and where it is when its row is at that of another. */
    function way(from: string, to: string): [ClientPoint, ClientPoint] {
      const start = middle(listHandle(dialog()!, from));
      const tops = [from, to].map((name) => listRow(dialog()!, name).getBoundingClientRect().top);
      return [start, { ...start, clientY: start.clientY + tops[1] - tops[0] }];
    }

    describe.each([
      { hand: 'mouse', drag: dragWithMouse },
      { hand: 'finger', drag: dragWithFinger },
    ])('the $hand', ({ drag }) => {
      it.each(PLACES)('moves a column $what', async ({ from, to, text }) => {
        await openChooser(group(false));
        await drag(...way(from, to));
        await settle();
        expect(listText(dialog()!)).toBe(text);
        expect(host.writes).toHaveLength(1);
        expect(dialog()!.open).toBe(true);
      });
    });

    it('scrolls the list with a finger on a name', async () => {
      await openChooser(manyColumns);
      const list = dialog()!.querySelector<HTMLElement>('.columns')!;
      const from = middle(listRow(dialog()!, 'c4').querySelector('.header')!);
      await dragWithFinger(from, { ...from, clientY: from.clientY - 150 });
      await expect.poll(() => list.scrollTop).toBeGreaterThan(50);
      expect(gridElement().scrollTop).toBe(0);
      expect(host.writes).toEqual([]);
    });
  },
);
