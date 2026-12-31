import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridState } from '@wojciechjablonski/grid-angular';
import { WJ_GRID_PIVOT_EN, WJ_GRID_PIVOT_IT } from '../core/i18n/pivot-texts';
import { WjGridPivotPanel } from '../features/pivot/wj-grid-pivot';
import { settle, useGrid } from './testing/grid-dom';
import { BY_YEAR, SHIFTS, SHIFT_COLUMNS, type Shift } from './testing/pivot-host';

/** A pivot that goes from one grid to the other, and may outlive the first. */
@Component({
  imports: [WjGrid, WjGridPivotPanel],
  template: `
    @if (hasFirst()) {
      <wj-grid
        #first
        ariaLabel="First"
        [columns]="columns"
        [initialState]="state"
        [rowId]="rowId"
        [rows]="rows"
        [style.height.rem]="20"
        [style.width.rem]="60"
      />
    }
    <wj-grid
      #second
      ariaLabel="Second"
      [columns]="columns"
      [initialState]="state"
      [rowId]="rowId"
      [rows]="rows"
      [style.height.rem]="20"
      [style.width.rem]="60"
    />
    @if (target(); as grid) {
      <wj-grid-pivot
        [for]="grid"
        [maxColumns]="maxColumns()"
        [texts]="texts()"
        (tooManyColumns)="excess.push($event)"
      />
    }
  `,
})
class TwoGrids {
  readonly first = viewChild<WjGrid<Shift>>('first');
  readonly second = viewChild.required<WjGrid<Shift>>('second');
  readonly hasFirst = signal(true);
  readonly target = signal<object | undefined>(undefined);
  readonly texts = signal(WJ_GRID_PIVOT_EN);
  readonly maxColumns = signal(200);
  readonly excess: number[] = [];
  readonly rows = SHIFTS;
  readonly columns = SHIFT_COLUMNS;
  readonly state: WjGridState = { groupBy: ['ward'], pivot: BY_YEAR };
  readonly rowId = (row: Shift): number => row.id;
}

/** The last header of a grid: "Role" is among its own, and the total is that of a pivot. */
function lastHeader(ariaLabel: string): string | undefined {
  const headers = document.querySelectorAll(`[aria-label="${ariaLabel}"] [role=columnheader]`);
  const last = Array.from(headers).at(-1);
  // The whole name, and not the short one that is drawn.
  return (last?.querySelector('.visually-hidden') ?? last)?.textContent.trim();
}

describe('WjGrid: a pivot bound to it (#888)', () => {
  async function setUp(): Promise<ComponentFixture<TwoGrids>> {
    const fixture = TestBed.createComponent(TwoGrids);
    useGrid(fixture);
    await settle();
    fixture.componentInstance.target.set(fixture.componentInstance.first());
    await settle();
    return fixture;
  }

  it('shows the pivot of the first state, in the grid that it is for', async () => {
    const { componentInstance: host } = await setUp();
    expect([lastHeader('First'), lastHeader('Second')]).toEqual(['Total, Sum of Hours', 'Hours']);

    host.target.set(host.second());
    await settle();
    expect([lastHeader('First'), lastHeader('Second')]).toEqual(['Hours', 'Total, Sum of Hours']);
  });

  it('lets a grid go, and takes another', async () => {
    const { componentInstance: host } = await setUp();
    host.hasFirst.set(false);
    await settle();
    host.maxColumns.set(1);
    await settle();
    expect(host.excess).toEqual([]);

    host.maxColumns.set(200);
    host.target.set(host.second());
    await settle();
    expect(lastHeader('Second')).toBe('Total, Sum of Hours');
  });

  it('follows its texts', async () => {
    const { componentInstance: host } = await setUp();
    host.texts.set(WJ_GRID_PIVOT_IT);
    await settle();

    expect(lastHeader('First')).toBe('Totale, Somma di Hours');
  });
});
