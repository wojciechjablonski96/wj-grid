import { Component, signal, type Type, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  WjGridCalculatedColumns,
  type WjGridColumn,
  type WjGridFilters,
  WjGridFind,
  WjGridFormulas,
  type WjGridLazyChildren,
  WjGridNotes,
  WjGridPaginator,
  type WjGridPivot,
  WjGridPivotPanel,
  WjGridQuickFilter,
  WjGridRowDetail,
  WjGridSidePanel,
  WjGridSortControl,
  WjGridStatusBar,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import axe, { type AxeResults, type NodeResult } from 'axe-core';
import { gridElement, press, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* Each part of the grid against the rules of WCAG 2.2 A and AA that a program can check (#293, D4). */

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const CONTRAST = ['color-contrast'];

/** What axe reports or leaves open and is right as it is: a rule, on an element, for a reason. */
interface Accepted {
  readonly rule: string;
  /** A selector of the element itself. */
  readonly on: string;
  readonly reason: string;
}

const ACCEPTED: readonly Accepted[] = [
  {
    rule: 'label-content-name-mismatch',
    on: '[data-wj-grid-detail]',
    reason: 'A cell named after its row is no control with a visible label (WCAG 2.5.3, D3).',
  },
  {
    rule: 'scrollable-region-focusable',
    on: '[role=menu]',
    reason: 'The arrow keys move the focus along its items, and scroll it.',
  },
  {
    rule: 'color-contrast',
    on: '.cell.editing',
    reason: 'The editor lies over the text of its cell, and is checked itself.',
  },
  {
    rule: 'color-contrast',
    on: '.cell.stuck, .cell.stuck *',
    reason: 'It has the colours of its row, in layers; the cells that scroll are judged.',
  },
  {
    rule: 'color-contrast',
    on: 'select',
    reason: 'Its arrow is a gradient, which the text never reaches (field-contrast.spec.ts).',
  },
  {
    rule: 'target-size',
    on: '[data-wj-grid-card] > [data-wj-grid-select] > input',
    reason:
      'A press anywhere around the checkbox of a card counts: 3rem wide, as tall as the card.',
  },
];

const COLUMNS: readonly WjGridColumn<Person>[] = [
  {
    id: 'name',
    header: 'Name',
    field: 'name',
    rowHeader: true,
    editable: true,
    filterable: true,
    groupable: true,
    sortable: true,
  },
  {
    id: 'age',
    header: 'Age',
    field: 'age',
    type: 'number',
    aggregate: 'sum',
    cellError: (row) => (row.age === 21 ? 'Too young' : null),
    editable: true,
    filterable: true,
    hideable: true,
    resizable: true,
    sortable: true,
  },
  { id: 'city', header: 'City', field: 'city', filterable: true, groupable: true, hideable: true },
];

/** The columns between the handles and the checkboxes of the rows, and their numbers. */
const withControls = (
  columns: readonly WjGridColumn<Person>[],
): readonly WjGridColumn<Person>[] => [
  { id: 'move', header: 'Move', rowHandle: true },
  { id: 'select', header: 'Selected', rowSelector: true },
  ...columns,
  { id: 'number', header: 'Row number', rowNumber: true },
];

/** What the scenes share: a few people and their columns. */
abstract class Scene {
  readonly columns: readonly WjGridColumn<Person>[] = COLUMNS;
  /** Ages of two digits: axe does not judge the contrast of a single character. */
  readonly rows = people(6).map((person) => ({ ...person, age: person.age + 20 }));
  readonly rowId = (row: Person): number => row.id;
  api!: WjGridApi<Person>;
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      moveRows
      cellSelection
      showFilterRow
      pinColumns
      reorderColumns
      rowSelection="multiple"
      style="width: 40rem; height: 32rem"
      [columnGroups]="groups"
      [columns]="grouped"
      [pinnedBottomRows]="pinned"
      [pinning]="pinning"
      [rowId]="rowId"
      [rows]="rows"
      [selectedKeys]="[2]"
      [sort]="[{ columnId: 'age', direction: 'desc' }]"
      (apiReady)="api = $event"
    />
  `,
})
class TableScene extends Scene {
  readonly groups = [{ id: 'more', header: 'More' }];
  readonly grouped = withControls(
    COLUMNS.map((column) => (column.rowHeader ? column : { ...column, columnGroup: 'more' })),
  );
  readonly pinning = { move: 'start', select: 'start', name: 'start' } as const;
  readonly pinned = [{ ...this.rows[0], id: -1, name: 'All' }];
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
    />
  `,
})
class ShortHeadersScene extends Scene {
  override readonly columns = COLUMNS.map((column) => ({
    ...column,
    shortHeader: column.id === 'city' ? '' : column.header.slice(0, 2),
  }));
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      moveRows
      rowGroupFooters
      rowSelection="multiple"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [groupBy]="['city']"
      [rowGroupsOpenByDefault]="true"
      [rowId]="rowId"
      [rows]="rows"
    />
  `,
})
class GroupsScene extends Scene {
  override readonly columns = withControls(COLUMNS);
}

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [openRowDetails]="{ '1': true }"
      [rowId]="rowId"
      [rows]="rows"
    >
      <ng-template let-person [wjGridRowDetail]="rows">Lives in {{ person.city }}</ng-template>
    </wj-grid>
  `,
})
class DetailScene extends Scene {}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [lazyChildren]="lazy"
      [openRows]="{ '2': true }"
      [parentId]="parentOf"
      [rowId]="rowId"
      [rows]="rows"
    />
  `,
})
class TreeScene extends Scene {
  readonly parentOf = (row: Person): number | null => (row.id === 3 ? 2 : null);
  readonly lazy: WjGridLazyChildren<Person> = {
    hasMore: (row) => row.id === 1,
    load: () => Promise.reject(new Error('No answer')),
  };
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      moveRows
      rowSelection="multiple"
      style="width: 20rem; height: 32rem"
      [cardBelow]="60"
      [isCellChanged]="isChanged"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
    />
  `,
})
class CardsScene extends Scene {
  override readonly columns = withControls(COLUMNS);
  readonly isChanged = (row: Person, columnId: string): boolean =>
    row.id === 2 && columnId === 'city';
}

@Component({
  imports: [
    WjGrid,
    WjGridFind,
    WjGridPaginator,
    WjGridQuickFilter,
    WjGridSidePanel,
    WjGridStatusBar,
  ],
  template: `
    <wj-grid-quick-filter [for]="grid" />
    <wj-grid-find text="a" [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      reorderColumns
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
      [(filters)]="filters"
    />
    <wj-grid-status-bar [for]="grid" />
    <wj-grid-paginator [for]="grid" [pageSize]="2" />
    <wj-grid-side-panel [for]="grid" />
  `,
})
class CompanionsScene extends Scene {
  readonly filters = signal<WjGridFilters>({
    age: { conditions: [{ operator: 'greaterThan', value: 21 }] },
  });
}

@Component({
  imports: [WjGrid, WjGridPivotPanel],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [groupBy]="['name']"
      [rowId]="rowId"
      [rows]="rows"
      [(pivot)]="pivot"
    />
    <wj-grid-pivot [for]="grid" />
  `,
})
class PivotScene extends Scene {
  readonly pivot = signal<WjGridPivot | null>({ columns: [], values: [{ columnId: 'age' }] });
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [error]="state() === 'error'"
      [loading]="state() === 'loading'"
      [rowId]="rowId"
      [rows]="[]"
    >
      <span wjGridEmpty>Nobody here</span>
      <span wjGridLoading>Loading people</span>
      <span wjGridError>People could not be loaded</span>
    </wj-grid>
  `,
})
class StateScene extends Scene {
  readonly state = signal<'empty' | 'loading' | 'error'>('empty');
}

@Component({
  imports: [WjGrid, WjGridSortControl],
  template: `
    <wj-grid-sort-control [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      style="width: 20rem; height: 32rem"
      [cardBelow]="60"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
    />
  `,
})
class SortedCardsScene extends Scene {}

@Component({
  imports: [WjGrid, WjGridNotes],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
    />
    <wj-grid-notes #writer editable [for]="grid" [notes]="notes" />
  `,
})
class NotesScene extends Scene {
  readonly writer = viewChild.required('writer', { read: WjGridNotes });
  readonly notes = [{ rowKey: 1, columnId: 'city', text: 'Moved in May', byline: 'Greta, 4 May' }];
}

/** A note with a text that is not saved, after the first Escape. */
async function openNote(scene: Scene): Promise<void> {
  (scene as NotesScene).writer().open({ rowKey: 1, columnId: 'city' });
  await settle();
  await press('x{Escape}');
}

@Component({
  imports: [WjGrid, WjGridCalculatedColumns],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [calculatedColumns]="calculated"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
    />
    <wj-grid-calculated-columns #writer [for]="grid" />
  `,
})
class CalculatedScene extends Scene {
  readonly writer = viewChild.required('writer', { read: WjGridCalculatedColumns });
  readonly calculated = [{ id: 'double', header: 'Double', expression: '[age] * 2' }];
}

/** The dialog of a new column with this name, after a save that names a column that is not there. */
const writeWrongly = (name: string) => async (scene: Scene) => {
  (scene as CalculatedScene).writer().add();
  await settle();
  document.querySelector<HTMLInputElement>('dialog[open] input')!.value = name;
  document.querySelector<HTMLTextAreaElement>('dialog[open] textarea')!.value = '[Pay] * 2';
  document.querySelector<HTMLElement>('dialog[open] [type=submit]')!.click();
  await settle();
};

@Component({
  imports: [WjGrid, WjGridFormulas],
  template: `
    <wj-grid
      #grid
      ariaLabel="People"
      style="width: 40rem; height: 32rem"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="written"
    />
    <wj-grid-formulas [for]="grid" />
  `,
})
class FormulasScene extends Scene {
  override readonly columns = COLUMNS.map((column) =>
    column.id === 'age' ? { ...column, formulas: true, cellError: undefined } : column,
  );
  readonly written = this.rows.map((row, index) => ({
    ...row,
    age: ['=[age]"3" * 2', '=[age]"99"'][index] ?? row.age,
  })) as unknown as readonly Person[];
}

/** The field of the first formula, with this text after its `=`. */
const writeFormula = (text: string) => async (): Promise<void> => {
  gridElement().querySelector<HTMLElement>('.sizer .row [data-col="1"]')!.focus();
  await press(`=${text}`);
  await vi.waitFor(() =>
    expect(gridElement().querySelector('wj-grid-formula-field .line')!.textContent).not.toBe(''),
  );
};

/** The cell of the first row of data in the column of ages. */
const firstAge = (): HTMLElement =>
  gridElement().querySelector<HTMLElement>('.sizer .row [data-col="3"]')!;

async function editWrongly(): Promise<void> {
  firstAge().focus();
  await press('{F2}');
  await press('x{Enter}');
}

async function openHeaderMenu(): Promise<void> {
  gridElement().querySelector<HTMLElement>('.header [data-col="3"]')!.focus();
  await press('{Alt>}{ArrowDown}{/Alt}');
}

/** Opens the filter dialog on one of its kinds: conditions (0), values (1) or both (2). */
const openFilter =
  (kind: 0 | 1 | 2) =>
  async ({ api }: Scene): Promise<void> => {
    api.openColumnFilter('city');
    await settle();
    gridElement().querySelectorAll<HTMLElement>('wj-grid-filter-dialog .radio')[kind].click();
  };

async function openRowThatFails(): Promise<void> {
  gridElement().querySelector<HTMLElement>('.tree-toggle')!.click();
  await settle();
}

/** One part of the grid as it is checked. */
interface Part {
  readonly name: string;
  readonly scene: Type<Scene>;
  /** What brings it on screen. */
  readonly prepare?: (scene: Scene) => unknown;
  /** What proves that it is there, all of it, so that no check says more than it saw. */
  readonly shows: readonly string[];
  /** False without rows: axe finds nothing there whose size it must measure. */
  readonly hasTargets?: false;
}

const stateOf =
  (state: 'loading' | 'error') =>
  (scene: Scene): void =>
    (scene as StateScene).state.set(state);

const PARTS: readonly Part[] = [
  {
    name: 'a table',
    scene: TableScene,
    shows: [
      '.filter-row',
      '[data-wj-grid-group]',
      '[data-pin]',
      '.pinned-row',
      '.header .select input',
      '[data-wj-grid-row-handle]',
    ],
  },
  {
    name: 'an editor with an error',
    scene: TableScene,
    prepare: editWrongly,
    shows: ['wj-grid-cell-editor [aria-invalid=true]'],
  },
  { name: 'the menu', scene: TableScene, prepare: openHeaderMenu, shows: ['[role=menu]'] },
  {
    name: 'the column chooser',
    scene: TableScene,
    prepare: ({ api }) => api.openColumnChooser(),
    shows: ['dialog[open] wj-grid-column-list .handle'],
  },
  {
    name: 'a filter by value',
    scene: TableScene,
    prepare: openFilter(1),
    shows: ['dialog[open] wj-grid-filter-values'],
  },
  {
    name: 'a filter by condition',
    scene: TableScene,
    prepare: openFilter(0),
    shows: ['dialog[open] .condition'],
  },
  {
    name: 'a filter by conditions and values',
    scene: TableScene,
    prepare: openFilter(2),
    shows: ['dialog[open] .condition', 'dialog[open] wj-grid-filter-values'],
  },
  {
    name: 'rows in groups',
    scene: GroupsScene,
    shows: ['.row-group .select input', '.row-group [role=rowheader]:not([aria-expanded])'],
  },
  {
    name: 'short headers',
    scene: ShortHeadersScene,
    shows: ['[role=columnheader] > .visually-hidden'],
  },
  { name: 'a detail', scene: DetailScene, shows: ['[data-wj-grid-detail]'] },
  {
    name: 'a tree with a failed load',
    scene: TreeScene,
    prepare: openRowThatFails,
    shows: ['.tree-toggle.failed'],
  },
  {
    name: 'cards',
    scene: CardsScene,
    shows: ['.card-error', '.card-changed', '.card .select input'],
  },
  { name: 'the sort of cards', scene: SortedCardsScene, shows: ['wj-grid-sort-control select'] },
  {
    name: 'what stands beside a grid',
    scene: CompanionsScene,
    shows: [
      '.filter-mark',
      'wj-grid-quick-filter input',
      'wj-grid-find button',
      'wj-grid-status-bar',
      'wj-grid-paginator button',
      'wj-grid-side-panel .filters button',
    ],
  },
  {
    name: 'a pivot',
    scene: PivotScene,
    shows: [
      'wj-grid-pivot [role=switch]:checked',
      'wj-grid-pivot .total',
      'wj-grid-pivot [data-move][aria-disabled]',
      'wj-grid-pivot .empty',
      'wj-grid-pivot .offers',
      'wj-grid-pivot .add',
    ],
  },
  {
    name: 'a note',
    scene: NotesScene,
    prepare: openNote,
    shows: ['dialog[open] textarea', 'dialog[open] .byline', 'dialog[open] .status:not(:empty)'],
  },
  {
    name: 'a calculated column without a name',
    scene: CalculatedScene,
    prepare: writeWrongly(''),
    shows: ['dialog[open] input[aria-invalid]', 'dialog[open] .problem', 'dialog[open] select'],
  },
  {
    name: 'a wrong expression',
    scene: CalculatedScene,
    prepare: writeWrongly('Pay twice'),
    shows: ['dialog[open] textarea[aria-invalid]', 'dialog[open] .line.problem'],
  },
  {
    name: 'a formula and its result',
    scene: FormulasScene,
    prepare: writeFormula('6*7'),
    shows: ['wj-grid-formula-field textarea', 'wj-grid-formula-field .line'],
  },
  {
    name: 'a wrong formula',
    scene: FormulasScene,
    prepare: writeFormula('[[Pay]*2'),
    shows: ['wj-grid-formula-field textarea[aria-invalid=true]', '.cell-error'],
  },
  { name: 'no rows', scene: StateScene, shows: ['.state [wjGridEmpty]'], hasTargets: false },
  {
    name: 'loading',
    scene: StateScene,
    prepare: stateOf('loading'),
    shows: ['.state [wjGridLoading]'],
    hasTargets: false,
  },
  {
    name: 'a failure',
    scene: StateScene,
    prepare: stateOf('error'),
    shows: ['.state [wjGridError]'],
    hasTargets: false,
  },
];

const LOOKS = [
  { dir: 'ltr', scheme: 'light' },
  { dir: 'rtl', scheme: 'dark' },
] as const;

/** The exceptions that were needed, so that none stays after its reason is gone. */
const used = new Set<Accepted>();

function isAccepted(rule: string, { element }: NodeResult): boolean {
  const accepted = ACCEPTED.find((one) => one.rule === rule && element!.matches(one.on));
  if (accepted) {
    used.add(accepted);
  }
  return accepted !== undefined;
}

/** The rules that `results` break, or leave open, with the elements. */
function problemsIn(results: AxeResults['violations']): string[] {
  return results.flatMap(({ id, nodes }) =>
    nodes
      .filter((node) => !isAccepted(id, node))
      .map((node) => `${id}: ${node.html.slice(0, 200)} ${node.failureSummary ?? ''}`),
  );
}

describe('WjGrid, the rules of WCAG 2.2 A and AA', () => {
  const outside = document.createElement('p');
  outside.textContent = 'Outside';
  beforeEach(() => document.body.prepend(outside));
  afterEach(() => outside.remove());

  const parts = PARTS.flatMap((part) => LOOKS.map((look) => ({ ...part, ...look })));

  it.each(parts)('are kept by $name, $dir and $scheme', async (part) => {
    const fixture = TestBed.createComponent(part.scene);
    const scene = fixture.componentInstance;
    const page = fixture.nativeElement as HTMLElement;
    page.dir = part.dir;
    // axe takes what lies at the middle of the document as lying over every menu and dialog: the
    // page is so tall that nothing does.
    page.style.cssText = `min-height: 100rem; background: canvas; color: canvastext; color-scheme: ${part.scheme}`;
    useGrid(fixture);
    await settle();
    // The mouse stays where another spec left it, and a tooltip would lie over what is checked.
    await userEvent.hover(outside);
    await part.prepare?.(scene);
    await settle();
    for (const selector of part.shows) {
      expect(page.querySelector(selector)?.checkVisibility(), selector).toBe(true);
    }

    const results = await axe.run(page, { elementRef: true, runOnly: WCAG });
    expect(problemsIn(results.violations)).toEqual([]);
    expect(problemsIn(results.incomplete)).toEqual([]);
    const checked = [...results.passes, ...results.incomplete].map(({ id }) => id);
    const mustRun = part.hasTargets === false ? CONTRAST : [...CONTRAST, 'target-size'];
    expect(checked).toEqual(expect.arrayContaining(mustRun));
    fixture.destroy();
  });

  it('needed each exception', () => {
    expect(ACCEPTED.filter((one) => !used.has(one))).toEqual([]);
  });
});
