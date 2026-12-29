import { Component, type TemplateRef, computed, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridRowGroupLabel,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  focusInPlace,
  cell,
  findCell,
  frames,
  gridElement,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/* Group rows that stay in view while their rows scroll (#285, D14), on a real grid. */

interface Shift {
  readonly id: number;
  readonly ward: string;
  readonly role: string;
  readonly hours: number;
}

/** 2 wards of 2 roles of 15 shifts: 1 + 2 × (1 + 15) rows for each ward. */
const SHIFTS: readonly Shift[] = Array.from({ length: 60 }, (_, index) => ({
  id: index,
  ward: index < 30 ? 'A' : 'B',
  role: index % 30 < 15 ? 'Doctor' : 'Nurse',
  hours: 1,
}));

const ROW_PX = 40;

@Component({
  imports: [WjGrid, WjGridRowGroupLabel],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      rowSelection="multiple"
      [cardBelow]="cards() ? 100 : undefined"
      [cellSelection]="marks()"
      [columns]="columns()"
      [growWithRows]="grows()"
      [rowGroupFooters]="footers()"
      [rowId]="rowId"
      [rows]="rows"
      [style.height.rem]="height()"
      [style.width.rem]="40"
      [(groupBy)]="groupBy"
      [(openRowGroups)]="open"
    >
      @if (custom()) {
        <ng-template let-value [wjGridRowGroupLabel]="rows">
          <a href="#ward">Ward {{ value }}</a>
        </ng-template>
      }
    </wj-grid>
    <ng-template #button let-row="row"
      ><button type="button">Edit {{ row.id }}</button></ng-template
    >
  `,
})
class StuckHost {
  readonly rows = SHIFTS;
  readonly button = viewChild.required<TemplateRef<WjGridCellContext<Shift>>>('button');
  readonly columns = computed<readonly WjGridColumn<Shift>[]>(() => [
    { id: 'pick', header: '', rowSelector: true, width: 3, pinned: 'start' },
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
    { id: 'ward', header: 'Ward', field: 'ward', groupable: true },
    {
      id: 'role',
      header: 'Role',
      field: 'role',
      groupable: true,
      cell: this.buttons() ? this.button() : undefined,
    },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      aggregate: 'sum',
      editable: true,
    },
  ]);
  readonly rowId = (row: Shift): number => row.id;
  readonly groupBy = signal<readonly string[]>(['ward', 'role']);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly height = signal(20);
  readonly grows = signal(false);
  readonly cards = signal(false);
  readonly marks = signal(false);
  readonly custom = signal(false);
  readonly buttons = signal(false);
  readonly footers = signal(false);
}

let host: StuckHost;

async function setUp(configure: (h: StuckHost) => void = () => undefined): Promise<void> {
  const fixture: ComponentFixture<StuckHost> = TestBed.createComponent(StuckHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function copies(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.stuck-groups > .row'));
}

const copyTexts = (): string[] => copies().map((copy) => copy.textContent!.trim());

async function scrollTo(top: number): Promise<void> {
  gridElement().scrollTop = top;
  await frames(2);
  await settle();
}

/** The active cell is below what covers the first rows. */
function expectActiveInView(focused: Element = active()): void {
  const covered = Math.max(
    gridElement().querySelector('.stuck-top')!.getBoundingClientRect().bottom,
    ...copies().map((copy) => copy.getBoundingClientRect().bottom),
  );
  expect(focused.getBoundingClientRect().top).toBeGreaterThanOrEqual(covered - 1);
}

describe('group rows that stay in view (#285, D14)', () => {
  it('shows a copy of each group row that is above the rows in view', async () => {
    await setUp();
    expect(copies()).toEqual([]);
    await scrollTo(5 * ROW_PX);
    expect(copyTexts().map((text) => text.replace(/\s+/g, ' '))).toEqual([
      'A (30) 30',
      'Doctor (15) 15',
    ]);
    await scrollTo(20 * ROW_PX);
    expect(copyTexts()[1]).toContain('Nurse (15)');
  });

  it('puts the copies where the rows were, with their cells under the header', async () => {
    await setUp();
    await scrollTo(5 * ROW_PX);
    const [outer] = copies();
    const header = gridElement().querySelector('.stuck-top')!.getBoundingClientRect();
    expect(outer.getBoundingClientRect().top).toBeCloseTo(header.bottom, 0);
    expect(outer.getBoundingClientRect().height).toBe(ROW_PX);
    const total = outer.querySelectorAll('.cell')[4].getBoundingClientRect();
    const real = cell(1, 4).getBoundingClientRect();
    expect([total.left, total.width]).toEqual([real.left, real.width]);
  });

  it('has the label where that of the row is', async () => {
    await setUp();
    const leftOf = (element: Element): number => {
      const range = document.createRange();
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const at = texts.currentNode.textContent!.indexOf('A (30)');
        if (at >= 0) {
          range.setStart(texts.currentNode, at);
          range.setEnd(texts.currentNode, at + 6);
        }
      }
      return range.getBoundingClientRect().left;
    };
    const real = leftOf(cell(2, 1));
    await scrollTo(5 * ROW_PX);
    expect(leftOf(copies()[0])).toBeCloseTo(real, 0);
  });

  it('are for the eyes only, and change nothing when clicked', async () => {
    await setUp();
    focusInPlace(cell(2, 1));
    await scrollTo(20 * ROW_PX);
    expect(copies()[0].closest('[aria-hidden=true]')).not.toBeNull();
    expect(copies()[0].querySelector('[tabindex], [data-wj-grid-cell], input')).toBeNull();
    await userEvent.click(copies()[1]);
    await frames(2);
    await settle();
    // The real row of the nurses, under the copy of its ward.
    expect(gridElement().scrollTop).toBe(16 * ROW_PX);
    expect(host.open()).toEqual({});
    expect(active()).toBe(cell(2, 1));
  });

  it('never cover the focus of the arrow and Page keys (WCAG 2.4.11)', async () => {
    await setUp();
    await scrollTo(8 * ROW_PX);
    findCell(13, 1)!.focus();
    await settle();
    for (let step = 0; step < 9; step++) {
      await press('{ArrowUp}');
      expectActiveInView();
    }
    for (const key of ['{PageDown}', '{PageDown}', '{PageDown}', '{PageUp}', '{PageUp}']) {
      await press(key);
      expectActiveInView();
    }
  });

  it('leave a row in view, and are not there when the grid does not scroll', async () => {
    await setUp((h) => h.height.set(9));
    await scrollTo(5 * ROW_PX);
    // 144 px less a header of 49: room for two rows.
    expect(copies()).toHaveLength(1);
    host.grows.set(true);
    await settle();
    expect(copies()).toEqual([]);
  });

  it('are gone with the groups', async () => {
    await setUp();
    await scrollTo(5 * ROW_PX);
    host.groupBy.set([]);
    await settle();
    expect(copies()).toEqual([]);
    expect(getComputedStyle(findCell(8, 1)!).scrollMarginTop).toBe('0px');
  });

  it('are one line with the label among cards', async () => {
    await setUp((h) => h.cards.set(true));
    await scrollTo(400);
    expect(copyTexts()).toEqual(['A (30)', 'Doctor (15)']);
    const [outer, inner] = copies().map((copy) => copy.getBoundingClientRect());
    expect(inner.top).toBe(outer.bottom);
  });

  it('have the label of the app, whose links take neither focus nor clicks', async () => {
    await setUp((h) => h.custom.set(true));
    await scrollTo(20 * ROW_PX);
    expect(copyTexts()[0]).toContain('Ward A');
    expect(copies()[0].querySelector('a')!.closest('[inert]')).not.toBeNull();
    await userEvent.click(copies()[0]);
    await frames(2);
    expect(gridElement().scrollTop).toBe(0);
    expect(location.hash).toBe('');
  });

  it('show their row where it is after a group above closed', async () => {
    await setUp();
    // In the doctors of the second ward, whose rows start at 33.
    host.open.set({ '[["ward","A"],["role","Doctor"]]': true });
    await scrollTo(40 * ROW_PX);
    expect(copyTexts()[0]).toContain('B (30)');
    host.open.set({ '[["ward","A"]]': false });
    await settle();
    await scrollTo(8 * ROW_PX);
    expect(copyTexts()[0]).toContain('B (30)');
    await userEvent.click(copies()[0]);
    await frames(2);
    expect(gridElement().scrollTop).toBe(ROW_PX);
  });

  it('do not close the group on a double click', async () => {
    await setUp();
    await scrollTo(20 * ROW_PX);
    await userEvent.dblClick(copies()[1]);
    await settle();
    expect(host.open()).toEqual({});
  });

  it('do not cover a control of a cell that Enter goes into', async () => {
    await setUp((h) => h.buttons.set(true));
    findCell(8, 3)!.focus();
    await settle();
    await scrollTo(6 * ROW_PX);
    await press('{Enter}');
    await frames(2);
    expect(document.activeElement!.textContent).toBe('Edit 4');
    expectActiveInView(document.activeElement!);
  });

  it('do not cover the field of a cell that is edited', async () => {
    await setUp();
    findCell(8, 4)!.focus();
    await settle();
    await scrollTo(6 * ROW_PX);
    await press('{Enter}');
    await frames(2);
    expect(document.activeElement!.tagName).toBe('INPUT');
    expectActiveInView(document.activeElement!);
  });

  it('give way to the footers of their groups', async () => {
    await setUp((h) => h.footers.set(true));
    // The footer of the doctors is at 17 and goes with them; the row of the nurses is next.
    await scrollTo(16.5 * ROW_PX);
    expect(copyTexts()[1]).toContain('Doctor');
    await scrollTo(17 * ROW_PX);
    expect(copyTexts().map((text) => text.split(' ')[0])).toEqual(['A']);
  });

  it('scroll sideways with the columns, pinned ones apart, in both directions', async () => {
    await setUp();
    for (const dir of ['ltr', 'rtl'] as const) {
      gridElement().style.direction = dir;
      gridElement().style.width = '20rem';
      await scrollTo(5 * ROW_PX);
      gridElement().scrollLeft = dir === 'rtl' ? -100 : 100;
      await frames(2);
      await settle();
      const lefts = (row: HTMLElement): number[] =>
        Array.from(row.querySelectorAll('.cell'), (one) => one.getBoundingClientRect().left);
      expect(lefts(copies()[0])).toEqual(lefts(cell(9, 1).closest('.row')!));
    }
  });
});
