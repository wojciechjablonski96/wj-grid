import { Component, type Type, ViewEncapsulation, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  WjGridRowDetail,
  type WjGridRowsReceive,
} from '@wojciechjablonski/grid-angular';
import { settle, useGrid } from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';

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

/** A grid of the group in the detail of a row of another one. */
@Component({
  imports: [WjGrid, WjGridRowDetail, ShadowJobs],
  template: `
    <wj-grid
      ariaLabel="outer"
      data-name="outer"
      style="width: 30rem; height: 24rem"
      [columns]="columns"
      [openRowDetails]="{ a: true }"
      [rowExchange]="{ group: 'jobs', id: 'outer', label: 'outer' }"
      [rowId]="rowId"
      [rows]="rows"
      (rowsReceive)="onReceive($event)"
    >
      <ng-template [wjGridRowDetail]="rows"><wj-test-shadow-jobs id="inner" /></ng-template>
    </wj-grid>
  `,
})
class OuterHost extends Jobs {
  override readonly id = input('outer');
}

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

async function setUp(host: Type<unknown> = PageHost): Promise<HTMLElement> {
  taken.set([]);
  const fixture = TestBed.createComponent(host);
  useGrid(fixture);
  await settle();
  return fixture.nativeElement as HTMLElement;
}

async function drag(from: HTMLElement, to: HTMLElement): Promise<void> {
  mouseDown(from.querySelector<HTMLElement>('.sizer [data-wj-grid-row-handle]')!);
  await moveTo(middle(to));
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

  describe('a grid in the detail of a row of another', () => {
    it('takes a row of the outer one', async () => {
      const grids = gridsIn(await setUp(OuterHost));
      await drag(grids.get('outer')!, grids.get('inner')!);
      expect(taken()).toEqual(['inner: a from outer']);
    });

    it('gives a row to the outer one', async () => {
      const grids = gridsIn(await setUp(OuterHost));
      const outerHandles = grids
        .get('outer')!
        .querySelectorAll<HTMLElement>('.sizer [data-wj-grid-row-handle]');
      await drag(grids.get('inner')!, outerHandles[1]);
      expect(taken()).toEqual(['outer: a from inner']);
    });

    it('gives nothing to the outer one while the pointer is over itself', async () => {
      const grids = gridsIn(await setUp(OuterHost));
      await drag(grids.get('inner')!, grids.get('inner')!);
      expect(taken()).toEqual([]);
    });
  });

  it('gives nothing to a grid in a shadow root that something covers', async () => {
    const page = await setUp();
    const grids = gridsIn(page);
    const cover = document.createElement('div');
    cover.style.cssText = 'position: fixed; inset: 0; z-index: 9999';
    mouseDown(grids.get('plain')!.querySelector<HTMLElement>('.sizer [data-wj-grid-row-handle]')!);
    page.append(cover);
    await moveTo(middle(grids.get('shadow')!));
    await release();
    expect(taken()).toEqual([]);
  });
});
