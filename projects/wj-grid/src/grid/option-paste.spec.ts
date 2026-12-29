import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorOption,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import { announcement, cell, keydown, settle, useGrid } from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* Paste, fill and Delete in a column edited from options (#786, D11). Ada is row 2. */

interface Person {
  readonly id: number;
  readonly city: unknown;
}

const OPTIONS: readonly WjGridEditorOption[] = ['Ancona', 'Milan', 'Rome'].map((label) => ({
  value: label,
  label,
}));

const loadCalls: string[] = [];

type Editor = NonNullable<WjGridColumn<Person>['editor']>;

const LIST: Editor = { options: OPTIONS, searchable: true };
const LOADED: Editor = {
  options: ({ search }) => {
    loadCalls.push(search);
    return Promise.resolve(OPTIONS);
  },
};

const BOTH: readonly (readonly [string, Editor])[] = [
  ['a searchable list', LIST],
  ['loaded options', LOADED],
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      cellSelection
      [style.height.rem]="20"
      [style.width.rem]="30"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      (cellsChange)="onChange($event)"
    />
  `,
})
class PasteHost {
  readonly events: WjGridCellsChange<Person>[] = [];
  readonly patch = signal<Partial<WjGridColumn<Person>>>({});
  readonly rows = signal<readonly Person[]>(
    ['Rome', 'Milan', 'Ancona'].map((city, id) => ({ id, city })),
  );
  readonly columns = computed(
    () =>
      [
        { id: 'city', header: 'City', field: 'city', editable: true, width: 8, ...this.patch() },
      ] as readonly WjGridColumn<Person>[],
  );
  readonly rowId = (row: Person): number => row.id;

  onChange(event: WjGridCellsChange<Person>): void {
    this.events.push(event);
    this.rows.update((rows) =>
      rows.map((row) => {
        const change = event.changes.find((candidate) => candidate.row === row);
        return change ? { ...row, city: change.value } : row;
      }),
    );
  }
}

let host: PasteHost;

async function setUp(patch: Partial<WjGridColumn<Person>>): Promise<void> {
  loadCalls.length = 0;
  const fixture = TestBed.createComponent(PasteHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  host.patch.set(patch);
  await settle();
}

const cities = (): unknown[] => host.rows().map((row) => row.city);

/** Marks the cells from one row to another; one cell when they are the same. */
async function mark(from: number, to = from): Promise<void> {
  mouseDown(cell(from, 0));
  await release();
  if (to !== from) {
    mouseDown(cell(to, 0), { shiftKey: true });
    await release();
  }
}

async function clipboard(type: 'copy' | 'paste', text = ''): Promise<string> {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  document.activeElement!.dispatchEvent(clipboardEvent(type, clipboardData));
  await settle();
  return clipboardData.getData('text/plain');
}

async function hit(init: KeyboardEventInit): Promise<void> {
  keydown(init);
  await settle();
}

describe('paste, fill and Delete in a column with options (#786, D11)', () => {
  afterEach(() => {
    expect(loadCalls).toEqual([]);
  });

  describe.each(BOTH)('%s', (_, editor) => {
    it('takes the exact values copied in the column, when `validate` allows them', async () => {
      await setUp({
        editor,
        format: (city) => `in ${city}`,
        validate: (_value, row) => (row.id === 2 ? 'Fixed' : null),
      });
      await mark(2);
      const text = await clipboard('copy');
      expect(text).toBe('in Rome');
      await mark(3, 4);
      await clipboard('paste', text);
      expect(cities()).toEqual(['Rome', 'Rome', 'Ancona']);
      expect(announcement()).toBe('1 cell pasted, 1 not');
    });

    it('takes what `parse` gives for a text', async () => {
      await setUp({ editor, parse: (text) => text.toUpperCase() });
      await mark(2);
      await clipboard('paste', 'paris');
      expect(cities()[0]).toBe('PARIS');
    });

    it('copies the values with a fill', async () => {
      await setUp({ editor });
      await mark(2, 4);
      await hit({ key: 'd', ctrlKey: true });
      expect(cities()).toEqual(['Rome', 'Rome', 'Rome']);
    });

    it('leaves the cells as they are with Delete, unless `parse` reads no text', async () => {
      await setUp({ editor });
      await mark(2);
      await hit({ key: 'Delete' });
      expect(host.events).toEqual([]);

      host.patch.set({ editor, parse: (text) => (text === '' ? null : undefined) });
      await settle();
      await hit({ key: 'Delete' });
      expect(cities()).toEqual([null, 'Milan', 'Ancona']);
    });
  });

  it('takes the text of an option of a list, and no other text', async () => {
    await setUp({ editor: LIST });
    await mark(2);
    await clipboard('paste', 'Milan\nParis');
    expect(cities()).toEqual(['Milan', 'Milan', 'Ancona']);
    expect(announcement()).toBe('1 cell pasted, 1 not');
  });

  it('takes no text for loaded options', async () => {
    await setUp({ editor: LOADED });
    await mark(2);
    await clipboard('paste', 'Rome\nAncona');
    expect(host.events).toEqual([]);
    expect(cities()).toEqual(['Rome', 'Milan', 'Ancona']);
  });
});
