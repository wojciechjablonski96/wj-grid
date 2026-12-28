import { Component, ViewEncapsulation, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn, type WjGridRowsReceive } from '@wojciechjablonski/grid';
import { settle, useGrid } from './testing/grid-dom';
import { mouseDown, moveTo, release } from './testing/mouse';

/* Rows dragged between grids that are in different shadow roots (#751). */

interface Job {
  readonly id: string;
}

const COLUMNS: readonly WjGridColumn<Job>[] = [
  { id: 'handle', header: 'Move', rowHandle: true, width: 3 },
  { id: 'name', header: 'Name', field: 'id', rowHeader: true },
];

/** What the grids were asked to take: "<to>: <rows> from <from>". */
const taken = signal<readonly string[]>([]);

@Component({
  selector: 'wj-test-jobs',
  imports: [WjGrid],
  template: `
    <wj-grid
      style="width: 18rem; height: 8rem"
      [ariaLabel]="id()"
      [attr.data-name]="id()"
      [columns]="columns"
      [rowExchange]="{ group: 'jobs', id: id(), label: id() }"
      [rowId]="rowId"
      [rows]="rows"
      (rowsReceive)="onReceive($event)"
    />
  `,
})
class Jobs {
  readonly id = input.required<string>();
  readonly columns = COLUMNS;
  readonly rows: readonly Job[] = [{ id: 'a' }, { id: 'b' }];
  readonly rowId = (row: Job): string => row.id;

  onReceive({ rows, from }: WjGridRowsReceive<Job>): void {
    const ids = rows.map(({ id }) => id).join('');
    taken.update((all) => [...all, `${this.id()}: ${ids} from ${from}`]);
  }
}

@Component({
  selector: 'wj-test-shadow-jobs',
  imports: [Jobs],
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `<wj-test-jobs [id]="id()" />`,
})
class ShadowJobs {
  readonly id = input.required<string>();
}

@Component({
  selector: 'wj-test-nested-jobs',
  imports: [ShadowJobs],
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `<wj-test-shadow-jobs [id]="id()" />`,
})
class NestedJobs {
  readonly id = input.required<string>();
}

@Component({
  imports: [Jobs, ShadowJobs, NestedJobs],
  template: `
    <wj-test-jobs id="plain" />
    <wj-test-jobs id="beside" />
    <wj-test-shadow-jobs id="shadow" />
    <wj-test-nested-jobs id="nested" />
  `,
})
class PageHost {}

/** Every grid of the page by its name, inside open shadow roots too. */
function gridsIn(root: ParentNode): Map<string, HTMLElement> {
  const grids = new Map<string, HTMLElement>();
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    if (element.localName === 'wj-grid') {
      grids.set(element.dataset['name']!, element);
    }
    if (element.shadowRoot) {
      gridsIn(element.shadowRoot).forEach((grid, name) => grids.set(name, grid));
    }
  }
  return grids;
}

async function setUp(): Promise<HTMLElement> {
  taken.set([]);
  const fixture = TestBed.createComponent(PageHost);
  useGrid(fixture);
  await settle();
  return fixture.nativeElement as HTMLElement;
}

async function drag(from: HTMLElement, to: HTMLElement): Promise<void> {
  mouseDown(from.querySelector<HTMLElement>('.sizer [data-wj-grid-row-handle]')!);
  const box = to.getBoundingClientRect();
  await moveTo({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
  await release();
}

describe('rowExchange: grids in shadow roots (#751)', () => {
  it.each([
    ['plain', 'shadow'],
    ['plain', 'nested'],
    ['shadow', 'plain'],
    ['shadow', 'nested'],
    ['nested', 'shadow'],
  ])('gives a row from the %s grid to the %s one', async (from, to) => {
    const grids = gridsIn(await setUp());
    await drag(grids.get(from)!, grids.get(to)!);
    expect(taken()).toEqual([`${to}: a from ${from}`]);
  });

  it('gives a row between two grids of one closed shadow root', async () => {
    const page = await setUp();
    const box = document.createElement('div');
    page.parentElement!.append(box);
    box.attachShadow({ mode: 'closed' }).append(page);
    await settle();
    const grids = gridsIn(page);
    await drag(grids.get('plain')!, grids.get('beside')!);
    expect(taken()).toEqual(['beside: a from plain']);
    box.remove();
  });

  it('gives nothing to a grid in a shadow root that something covers', async () => {
    const page = await setUp();
    const grids = gridsIn(page);
    const cover = document.createElement('div');
    cover.style.cssText = 'position: fixed; inset: 0; z-index: 9999';
    mouseDown(grids.get('plain')!.querySelector<HTMLElement>('.sizer [data-wj-grid-row-handle]')!);
    page.append(cover);
    const box = grids.get('shadow')!.getBoundingClientRect();
    await moveTo({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
    await release();
    expect(taken()).toEqual([]);
  });
});
