import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Unit, UNITS } from '../data/units';

@Component({
  selector: 'example-tree-rows',
  imports: [WjGrid],
  templateUrl: './tree-rows.html',
})
export class TreeRows {
  protected readonly units = UNITS;
  protected readonly columns: readonly WjGridColumn<Unit>[] = [
    { id: 'name', header: 'Unit', field: 'name', rowHeader: true, sortable: true, minWidth: 12 },
    {
      id: 'people',
      header: 'People',
      field: 'people',
      type: 'number',
      sortable: true,
      minWidth: 8,
    },
  ];
  protected readonly unitId = (unit: Unit): string => unit.id;
  protected readonly parentOf = (unit: Unit): string | null => unit.parentId;

  /** By id. The grid writes here what the user opens and closes. */
  protected readonly open = signal<Readonly<Record<string, boolean>>>({ north: true });
}
