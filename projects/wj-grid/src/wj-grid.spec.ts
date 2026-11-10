import { Component, Signal, TemplateRef, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WJ_GRID_IT, WjGrid, WjGridColumn, WjGridIntl } from '@wojciechjablonski/grid';

interface Person {
  id: number;
  name: string;
  age: number;
}

@Component({
  imports: [WjGrid],
  template: `<wj-grid [columns]="columns" [rows]="rows()" [rowId]="rowId()" />`,
})
class Host {
  columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  readonly rows = signal<readonly Person[]>([
    { id: 1, name: 'Ada', age: 36 },
    { id: 2, name: 'Alan', age: 41 },
  ]);
  readonly rowId = signal<((row: Person) => number) | undefined>((row) => row.id);
}

@Component({
  imports: [WjGrid],
  template: `<wj-grid [columns]="columns" [rows]="rows" />`,
})
class SignalHost {
  columns: readonly WjGridColumn<Person>[] = [{ id: 'name', header: 'Name', field: 'name' }];
  rows: Signal<readonly Person[]> = signal([{ id: 1, name: 'Grace', age: 85 }]);
}

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #bold let-value let-row="row"
      ><b>{{ value }}</b> ({{ row.id }})</ng-template
    >
    <wj-grid [columns]="columns()" [rows]="rows" />
  `,
})
class TemplateHost {
  private readonly bold = viewChild.required<TemplateRef<never>>('bold');
  readonly rows: readonly Person[] = [{ id: 7, name: 'Edsger', age: 72 }];
  columns(): readonly WjGridColumn<Person>[] {
    return [{ id: 'name', header: 'Name', field: 'name', cell: this.bold() as never }];
  }
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      [columns]="columns"
      [rows]="rows()"
      [loading]="loading()"
      [error]="error()"
      [density]="density()"
      [striped]="true"
      [rowClass]="rowClass"
      [cellClass]="cellClass"
    >
      <p wjGridEmpty>Nothing here</p>
      <p wjGridLoading>Loading…</p>
      <p wjGridError>Failed</p>
    </wj-grid>
  `,
})
class StatesHost {
  columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  readonly rows = signal<readonly Person[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly density = signal<'compact' | 'comfortable' | 'spacious'>('comfortable');
  rowClass = (row: Person) => (row.age > 40 ? 'senior' : undefined);
  cellClass = (value: unknown) => (value === 'Ada' ? ['first', 'name'] : null);
}

interface Shift {
  day: string;
  open: boolean;
}

@Component({
  imports: [WjGrid],
  template: '<wj-grid [columns]="columns" [rows]="rows" />',
})
class FormatsHost {
  columns: readonly WjGridColumn<Shift>[] = [
    { id: 'day', header: 'Day', field: 'day', type: 'date' },
    { id: 'open', header: 'Open', field: 'open', type: 'boolean' },
  ];
  rows: readonly Shift[] = [{ day: '2026-11-10', open: true }];
}

function people(count: number): Person[] {
  return Array.from({ length: count }, (_, i) => ({ id: i, name: `P${i}`, age: i }));
}

/** Gives the grid a viewport of the given height and scrolls it, like the browser would. */
function scrollTo(grid: HTMLElement, clientHeight: number, scrollTop: number): void {
  Object.defineProperty(grid, 'clientHeight', { configurable: true, value: clientHeight });
  grid.scrollTop = scrollTop;
  grid.dispatchEvent(new Event('scroll'));
}

function texts(root: HTMLElement, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), (e) => e.textContent?.trim() ?? '');
}

describe('WjGrid', () => {
  it('shows a header per column and a row per item', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    expect(texts(root, '[role=columnheader]')).toEqual(['Name', 'Age']);
    expect(texts(root, '[role=cell]')).toEqual(['Ada', '36', 'Alan', '41']);
  });

  it('accepts the rows as a signal', async () => {
    const fixture = TestBed.createComponent(SignalHost);
    await fixture.whenStable();

    expect(texts(fixture.nativeElement, '[role=cell]')).toEqual(['Grace']);
  });

  it('keeps a row element when the data is replaced and the row id is the same', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const alan = root.querySelectorAll('[role=row]')[2];

    fixture.componentInstance.rows.set([
      { id: 2, name: 'Alan', age: 42 },
      { id: 1, name: 'Ada', age: 37 },
    ]);
    await fixture.whenStable();

    const rows = root.querySelectorAll('[role=row]');
    expect(rows[1]).toBe(alan);
    expect(texts(root, '[role=cell]')).toEqual(['Alan', '42', 'Ada', '37']);
  });

  it('replaces the row elements when there is no row id and the objects are new', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.rowId.set(undefined);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const ada = root.querySelectorAll('[role=row]')[1];

    fixture.componentInstance.rows.set([{ id: 1, name: 'Ada', age: 37 }]);
    await fixture.whenStable();

    expect(root.querySelectorAll('[role=row]')[1]).not.toBe(ada);
  });

  it('renders a cell template with the value, the row and the column', async () => {
    const fixture = TestBed.createComponent(TemplateHost);
    await fixture.whenStable();

    const cell = fixture.nativeElement.querySelector('[role=cell]');
    expect(cell.querySelector('b').textContent).toBe('Edsger');
    expect(cell.textContent.trim()).toBe('Edsger (7)');
  });

  it('switches texts and locale of open grids at runtime (CUJ 6)', async () => {
    const first = TestBed.createComponent(FormatsHost);
    const second = TestBed.createComponent(FormatsHost);
    await first.whenStable();
    await second.whenStable();
    expect(texts(first.nativeElement, '[role=cell]')).toEqual(['Nov 10, 2026', 'Yes']);

    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await first.whenStable();
    await second.whenStable();

    expect(texts(first.nativeElement, '[role=cell]')).toEqual(['10 nov 2026', 'Sì']);
    expect(texts(second.nativeElement, '[role=cell]')).toEqual(['10 nov 2026', 'Sì']);
  });

  describe('virtual scrolling', () => {
    // comfortable = 2.5 rem = 40 px at the default font size
    it('renders only the rows in view plus the overscan, in a body as tall as all the rows', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(1000));
      await fixture.whenStable();
      const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

      scrollTo(grid, 440, 0);
      await fixture.whenStable();

      const rows = grid.querySelectorAll('.sizer [role=row]');
      expect(rows.length).toBe(17); // 11 in view + 6 overscan
      expect(rows[0].getAttribute('aria-rowindex')).toBe('2');
      expect((grid.querySelector('.sizer') as HTMLElement).style.height).toBe('2500rem');
      expect(grid.querySelector('[role=table]')?.getAttribute('aria-rowcount')).toBe('1001');
    });

    it('moves the window of rows down with the scroll position', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(1000));
      await fixture.whenStable();
      const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

      scrollTo(grid, 440, 4000); // row 100 at the top
      await fixture.whenStable();

      const first = grid.querySelector('.sizer [role=row]') as HTMLElement;
      expect(first.querySelector('[role=cell]')?.textContent?.trim()).toBe('P94');
      expect((grid.querySelector('.window') as HTMLElement).style.transform).toBe(
        'translateY(235rem)',
      );
    });

    it('keeps the header row outside the rendered window', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(1000));
      await fixture.whenStable();
      const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

      scrollTo(grid, 440, 4000);
      await fixture.whenStable();

      expect(texts(grid, '[role=columnheader]')).toEqual(['Name', 'Age']);
    });
  });

  describe('measuring', () => {
    it('observes the grid and its header, and stops observing when destroyed', async () => {
      const observed: Element[] = [];
      const disconnect = vi.fn();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe(element: Element): void {
            observed.push(element);
          }
          disconnect = disconnect;
        },
      );
      try {
        const fixture = TestBed.createComponent(StatesHost);
        await fixture.whenStable();

        expect(
          observed.map((e) => e.localName + (e.classList.contains('header') ? '.header' : '')),
        ).toEqual(['wj-grid', 'div.header']);

        fixture.destroy();
        expect(disconnect).toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('converts the row height with the root font size', async () => {
      const root = document.documentElement;
      const before = root.style.fontSize;
      root.style.fontSize = '20px';
      try {
        const fixture = TestBed.createComponent(StatesHost);
        fixture.componentInstance.rows.set(people(1000));
        await fixture.whenStable();
        const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');
        // measured once the grid is rendered (a resize does it in the browser)
        grid.dispatchEvent(new Event('scroll'));
        scrollTo(grid, 500, 5000); // 2.5 rem = 50 px: row 100 at the top
        await fixture.whenStable();

        const first = grid.querySelector('.sizer [role=row]') as HTMLElement;
        expect(first.getAttribute('aria-rowindex')).toBe('96');
      } finally {
        root.style.fontSize = before;
      }
    });
  });

  describe('density', () => {
    it('sets the row height from the density', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(3));
      fixture.componentInstance.density.set('compact');
      await fixture.whenStable();
      const table = fixture.nativeElement.querySelector('[role=table]') as HTMLElement;

      expect(table.style.getPropertyValue('--wj-grid-row-height')).toBe('2rem');

      fixture.componentInstance.density.set('spacious');
      await fixture.whenStable();

      expect(table.style.getPropertyValue('--wj-grid-row-height')).toBe('3.5rem');
    });
  });

  describe('states', () => {
    it('shows the empty slot when there are no rows', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      await fixture.whenStable();
      const root: HTMLElement = fixture.nativeElement;

      expect(root.querySelector('.live')?.textContent).toContain('Nothing here');
      expect(root.querySelectorAll('.sizer').length).toBe(0);
    });

    it('shows the loading slot while loading without rows, and marks the grid busy', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.loading.set(true);
      await fixture.whenStable();
      const root: HTMLElement = fixture.nativeElement;

      expect(root.querySelector('.live')?.textContent).toContain('Loading');
      expect(root.querySelector('[role=table]')?.getAttribute('aria-busy')).toBe('true');
    });

    it('keeps the rows while reloading', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(3));
      fixture.componentInstance.loading.set(true);
      await fixture.whenStable();
      const root: HTMLElement = fixture.nativeElement;

      expect(root.querySelectorAll('.sizer [role=row]').length).toBe(3);
      expect(root.querySelector('.live')?.textContent?.trim()).toBe('');
    });

    it('shows the error slot instead of the rows', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(3));
      fixture.componentInstance.error.set(true);
      await fixture.whenStable();
      const root: HTMLElement = fixture.nativeElement;

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Failed');
      expect(root.querySelectorAll('.sizer').length).toBe(0);
    });
  });

  describe('styling hooks', () => {
    it('adds the classes returned by rowClass and cellClass', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set([
        { id: 1, name: 'Ada', age: 36 },
        { id: 2, name: 'Alan', age: 41 },
      ]);
      await fixture.whenStable();
      const rows = fixture.nativeElement.querySelectorAll('.sizer [role=row]');

      expect(rows[0].classList.contains('senior')).toBe(false);
      expect(rows[1].classList.contains('senior')).toBe(true);
      const adaName = rows[0].querySelector('[role=cell]');
      expect(adaName.classList.contains('first')).toBe(true);
      expect(adaName.classList.contains('name')).toBe(true);
      expect(rows[1].querySelector('[role=cell]').classList.contains('first')).toBe(false);
    });

    it('marks odd rows for zebra stripes by their index in the data', async () => {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(3));
      await fixture.whenStable();
      const rows = fixture.nativeElement.querySelectorAll('.sizer [role=row]');

      expect(Array.from(rows, (r: Element) => r.classList.contains('odd'))).toEqual([
        false,
        true,
        false,
      ]);
    });
  });
});
