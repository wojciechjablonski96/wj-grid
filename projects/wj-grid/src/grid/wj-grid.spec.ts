import { Component, Signal, TemplateRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_IT, WjGrid, WjGridColumn, WjGridIntl } from '@wojciechjablonski/grid-angular';
import { nextFrame } from './testing/grid-dom';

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
      style="height: 27.5rem"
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

@Component({
  selector: 'wj-labelled-host',
  imports: [WjGrid],
  template: '<wj-grid ariaLabel="People" [columns]="columns" [rows]="rows" />',
})
class LabelledHost {
  columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  rows: readonly Person[] = [{ id: 1, name: 'Ada', age: 36 }];
}

@Component({
  selector: 'wj-input-host',
  imports: [WjGrid],
  template: `
    <ng-template #edit let-value><input [value]="value" /></ng-template>
    <wj-grid ariaLabel="People" [columns]="columns()" [rows]="rows" />
  `,
})
class InputHost {
  private readonly edit = viewChild.required<TemplateRef<never>>('edit');
  readonly rows: readonly Person[] = [{ id: 1, name: 'Ada', age: 36 }];
  columns(): readonly WjGridColumn<Person>[] {
    return [{ id: 'name', header: 'Name', field: 'name', cell: this.edit() as never }];
  }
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

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      style="height: 12.5rem; width: 20rem"
      [columns]="columns"
      [rows]="rows"
      [rowMinHeight]="rowMinHeight"
    />
  `,
})
class VariableRowsHost {
  columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', pinned: 'start', width: 8 },
    { id: 'age', header: 'Age', field: 'age', type: 'number', width: 30 },
  ];
  rows = people(50);
  rowMinHeight = () => 2.5;
}

function people(count: number): Person[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    name: `P${index}`,
    age: index,
  }));
}

/** Scrolls the grid for real and waits until the browser has fired `scroll` and the grid rendered. */
async function scrollTo(
  fixture: ComponentFixture<unknown>,
  grid: HTMLElement,
  scrollTop: number,
): Promise<void> {
  grid.scrollTop = scrollTop;
  await nextFrame();
  await fixture.whenStable();
}

function texts(root: HTMLElement, selector: string): string[] {
  return Array.from(
    root.querySelectorAll(selector),
    (element) => element.textContent?.trim() ?? '',
  );
}

describe('WjGrid', () => {
  it('shows a header per column and a row per item', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    expect(texts(root, '[role=columnheader]')).toEqual(['Name', 'Age']);
    expect(texts(root, '[role=gridcell]')).toEqual(['Ada', '36', 'Alan', '41']);
  });
  it('aligns each header as its column: start, center, end', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.columns = [
      { id: 'name', header: 'Name', field: 'name' },
      { id: 'id', header: 'Id', field: 'id', align: 'center' },
      { id: 'age', header: 'Age', field: 'age', type: 'number' },
    ];
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    const justify = Array.from(root.querySelectorAll<HTMLElement>('[role=columnheader]')).map(
      (header) => header.style.justifyContent,
    );
    expect(justify).toEqual(['flex-start', 'center', 'flex-end']);
  });
  it('accepts the rows as a signal', async () => {
    const fixture = TestBed.createComponent(SignalHost);
    await fixture.whenStable();

    expect(texts(fixture.nativeElement, '[role=gridcell]')).toEqual(['Grace']);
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
    expect(texts(root, '[role=gridcell]')).toEqual(['Alan', '42', 'Ada', '37']);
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

    const cell = fixture.nativeElement.querySelector('[role=gridcell]');
    expect(cell.querySelector('b').textContent).toBe('Edsger');
    expect(cell.textContent.trim()).toBe('Edsger (7)');
  });
  it('switches texts and locale of open grids at runtime', async () => {
    const first = TestBed.createComponent(FormatsHost);
    const second = TestBed.createComponent(FormatsHost);
    await first.whenStable();
    await second.whenStable();
    expect(texts(first.nativeElement, '[role=gridcell]')).toEqual(['Nov 10, 2026', 'Yes']);

    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await first.whenStable();
    await second.whenStable();

    expect(texts(first.nativeElement, '[role=gridcell]')).toEqual(['10 nov 2026', 'Sì']);
    expect(texts(second.nativeElement, '[role=gridcell]')).toEqual(['10 nov 2026', 'Sì']);
  });
});

describe('WjGrid: virtual scrolling', () => {
  // The host is 27.5 rem = 440 px tall; comfortable = 2.5 rem = 40 px at the default font size.
  it('renders only the rows in view plus the overscan, in a body as tall as all the rows', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(1000));
    await fixture.whenStable();
    const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

    await scrollTo(fixture, grid, 0);

    const rows = grid.querySelectorAll('.sizer [role=row]');
    expect(rows.length).toBe(17); // 11 in view + 6 overscan
    expect(rows[0].getAttribute('aria-rowindex')).toBe('2');
    expect((grid.querySelector('.sizer') as HTMLElement).style.height).toBe('2500rem');
    expect(grid.querySelector('[role=grid]')?.getAttribute('aria-rowcount')).toBe('1001');
  });

  it('moves the window of rows down with the scroll position', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(1000));
    await fixture.whenStable();
    const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

    await scrollTo(fixture, grid, 4000); // row 100 at the top

    // The active row (row 1) stays rendered first, at its own offset; the window follows.
    const rows = grid.querySelectorAll<HTMLElement>('.sizer [role=row]');
    expect(rows[0].getAttribute('aria-rowindex')).toBe('2');
    expect(rows[0].style.transform).toBe('translateY(0rem)');
    expect(rows[1].querySelector('[role=gridcell]')?.textContent?.trim()).toBe('P94');
    expect(rows[1].getAttribute('aria-rowindex')).toBe('96');
    expect(rows[1].style.transform).toBe('translateY(235rem)');
  });

  it('keeps the header row outside the rendered window', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(1000));
    await fixture.whenStable();
    const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');

    await scrollTo(fixture, grid, 4000);

    expect(texts(grid, '[role=columnheader]')).toEqual(['Name', 'Age']);
  });
});

describe('WjGrid: measuring', () => {
  it('observes the grid, its header rows and the font size, and stops observing when destroyed', async () => {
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
        observed.map(
          (element) => `${element.localName}${element.className ? `.${element.className}` : ''}`,
        ),
      ).toEqual(['div.header-rows', 'div.rem-probe', 'wj-grid.striped']);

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
      await scrollTo(fixture, grid, 5000); // 2.5 rem = 50 px: row 100 at the top

      // After the active row (row 1), the window starts 6 rows of overscan above row 100.
      const rows = grid.querySelectorAll('.sizer [role=row]');
      expect(rows[1].getAttribute('aria-rowindex')).toBe('96');
    } finally {
      root.style.fontSize = before;
    }
  });
});

describe('WjGrid: stacking (#270)', () => {
  it('keeps a scrolled pinned data cell under the sticky header, in variable rows', async () => {
    const fixture = TestBed.createComponent(VariableRowsHost);
    await fixture.whenStable();
    const grid: HTMLElement = fixture.nativeElement.querySelector('wj-grid');
    expect(grid.classList).toContain('variable-rows');

    await scrollTo(fixture, grid, 100);

    const header = grid.querySelector<HTMLElement>('[role=columnheader][data-col="0"]')!;
    const box = header.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(header.contains(hit)).toBe(true);
  });
});

describe('WjGrid: density', () => {
  it('sets the row height from the density', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(3));
    fixture.componentInstance.density.set('compact');
    await fixture.whenStable();
    const table = fixture.nativeElement.querySelector('[role=grid]') as HTMLElement;

    expect(table.style.getPropertyValue('--wj-grid-row-height-internal')).toBe('2rem');

    fixture.componentInstance.density.set('spacious');
    await fixture.whenStable();

    expect(table.style.getPropertyValue('--wj-grid-row-height-internal')).toBe('3.5rem');
  });
});

describe('WjGrid: states', () => {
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
    expect(root.querySelector('[role=grid]')?.getAttribute('aria-busy')).toBe('true');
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

    expect(root.querySelector('.live')?.textContent).toContain('Failed');
    // Announced once, by the live region: no alert inside it.
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(root.querySelectorAll('.sizer').length).toBe(0);
  });
});

describe('WjGrid: cascade layer', () => {
  /** Adds app styles outside any layer, as an app's global stylesheet would. */
  function appStyles(css: string): HTMLStyleElement {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    return style;
  }

  it('lets an unlayered app style win over the grid with a less specific selector', async () => {
    // wj-grid .cell (0,1,1) beats the grid's scoped .cell[_ngcontent-…] (0,2,0) only because
    // the grid's styles sit in a layer; the same for the element selector against :host.
    const style = appStyles(
      'wj-grid .cell { padding-inline: 0.25rem; } wj-grid { overflow: hidden; }',
    );
    try {
      const fixture = TestBed.createComponent(StatesHost);
      fixture.componentInstance.rows.set(people(3));
      await fixture.whenStable();
      const grid = fixture.nativeElement.querySelector('wj-grid') as HTMLElement;
      const cell = grid.querySelector('[role=gridcell]') as HTMLElement;

      expect(getComputedStyle(cell).paddingLeft).toBe('4px');
      expect(getComputedStyle(grid).overflow).toBe('hidden');
    } finally {
      style.remove();
    }
  });

  it('lets an app set a token on the grid with a plain selector', async () => {
    const style = appStyles('wj-grid { --wj-grid-background: rgb(1, 2, 3); }');
    try {
      const fixture = TestBed.createComponent(StatesHost);
      await fixture.whenStable();
      const grid = fixture.nativeElement.querySelector('wj-grid') as HTMLElement;

      expect(getComputedStyle(grid).backgroundColor).toBe('rgb(1, 2, 3)');
    } finally {
      style.remove();
    }
  });

  it('keeps the grid styles when the app sets nothing', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(3));
    await fixture.whenStable();
    const grid = fixture.nativeElement.querySelector('wj-grid') as HTMLElement;
    const cell = grid.querySelector('[role=gridcell]') as HTMLElement;

    expect(getComputedStyle(cell).paddingLeft).toBe('12px');
    expect(getComputedStyle(grid).overflow).toBe('auto');
  });
});

describe('WjGrid: styling hooks', () => {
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
    const adaName = rows[0].querySelector('[role=gridcell]');
    expect(adaName.classList.contains('first')).toBe(true);
    expect(adaName.classList.contains('name')).toBe(true);
    expect(rows[1].querySelector('[role=gridcell]').classList.contains('first')).toBe(false);
  });

  it('marks odd rows for zebra stripes by their index in the data', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(3));
    await fixture.whenStable();
    const rows = fixture.nativeElement.querySelectorAll('.sizer [role=row]');

    expect(Array.from(rows, (element: Element) => element.classList.contains('odd'))).toEqual([
      false,
      true,
      false,
    ]);
  });
});

describe('WjGrid: grid role and Tab stop', () => {
  function tabStops(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>('[data-wj-grid-cell][tabindex="0"]'));
  }

  it('has exactly one Tab stop, the first data cell', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(3));
    await fixture.whenStable();

    const stops = tabStops(fixture.nativeElement);
    expect(stops.length).toBe(1);
    expect(stops[0].getAttribute('data-row')).toBe('1');
    expect(stops[0].getAttribute('data-col')).toBe('0');
  });

  it('puts the Tab stop on the first header cell when there are no rows', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    await fixture.whenStable();

    const stops = tabStops(fixture.nativeElement);
    expect(stops.map((element) => element.getAttribute('role'))).toEqual(['columnheader']);
    expect(stops[0].getAttribute('data-col')).toBe('0');
  });

  it('moves the Tab stop to the first data cell when rows arrive after loading', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.loading.set(true);
    await fixture.whenStable();
    expect(tabStops(fixture.nativeElement)).toEqual([]);

    fixture.componentInstance.rows.set(people(3));
    fixture.componentInstance.loading.set(false);
    await fixture.whenStable();

    expect(tabStops(fixture.nativeElement)[0].getAttribute('data-row')).toBe('1');
  });

  it('has no Tab stop in the error state, and keeps the host out of the Tab order', async () => {
    const fixture = TestBed.createComponent(StatesHost);
    fixture.componentInstance.rows.set(people(3));
    fixture.componentInstance.error.set(true);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    expect(tabStops(root)).toEqual([]);
    expect(root.querySelector('wj-grid')?.getAttribute('tabindex')).toBe('-1');
  });

  it('numbers every cell with aria-colindex and is a read-only grid', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    const cells = Array.from(root.querySelectorAll('[data-wj-grid-cell]'));
    expect(cells.map((child) => child.getAttribute('aria-colindex'))).toEqual([
      '1',
      '2',
      '1',
      '2',
      '1',
      '2',
    ]);
    expect(root.querySelector('[role=grid]')?.getAttribute('aria-readonly')).toBe('true');
  });

  it('renders a rowHeader column as row headers and names the grid', async () => {
    const fixture = TestBed.createComponent(LabelledHost);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;

    expect(texts(root, '[role=rowheader]')).toEqual(['Ada']);
    expect(texts(root, '[role=gridcell]')).toEqual(['36']);
    expect(root.querySelector('[role=grid]')?.getAttribute('aria-label')).toBe('People');
    expect(root.querySelector('wj-grid')?.hasAttribute('aria-label')).toBe(false);
  });
});

describe('WjGrid: dev-mode warnings', () => {
  it('warns once about a grid without a name and about duplicate row keys', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const fixture = TestBed.createComponent(Host);
      fixture.componentInstance.rows.set([
        { id: 1, name: 'Ada', age: 36 },
        { id: 1, name: 'Alan', age: 41 },
      ]);
      await fixture.whenStable();
      fixture.componentInstance.rows.set([
        { id: 2, name: 'Grace', age: 85 },
        { id: 2, name: 'Edsger', age: 72 },
      ]);
      await fixture.whenStable();

      const messages = warn.mock.calls.map((call) => String(call[0]));
      expect(messages.filter((message) => message.includes('duplicate row keys')).length).toBe(1);
      expect(messages.filter((message) => message.includes('no accessible name')).length).toBe(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('does not warn about a named grid', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const fixture = TestBed.createComponent(LabelledHost);
      await fixture.whenStable();

      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});

describe('WjGrid: keys inside cell content', () => {
  it('leaves a key typed into an input in a cell template to the input', async () => {
    const fixture = TestBed.createComponent(InputHost);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.focus();

    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    await fixture.whenStable();

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(input);
  });
});
