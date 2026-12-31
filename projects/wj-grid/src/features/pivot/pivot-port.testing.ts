import { type WritableSignal, computed, signal } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { PivotPort } from '../../core/contracts/pivot-port';
import type { SentPivot } from '../../core/contracts/remote-port';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { ofFirstRow } from '../../core/logic/first-row-order';
import { resolveColumn } from '../../core/logic/resolve-column';
import { sortColumn } from '../../core/logic/sort-rows';
import { textOrder } from '../../core/logic/text-order';
import { valueKeyOf } from '../../core/logic/value-key';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import type { WjGridSortKey } from '../../core/model/wj-grid-sort';

/** A shift of the ward. */
export interface Shift {
  readonly ward: string;
  readonly role: string | null;
  readonly day: string;
  readonly hours: number | null;
}

/** Twelve hours in all: 7 of A, 5 of B; 4 of nurses, 6 of doctors, 2 of nobody. */
export const SHIFTS: readonly Shift[] = [
  { ward: 'B', role: 'Nurse', day: '2026-01-05', hours: 3 },
  { ward: 'A', role: 'Doctor', day: '2026-01-20', hours: 4 },
  { ward: 'A', role: null, day: '2026-02-03', hours: 2 },
  { ward: 'B', role: 'Doctor', day: '2026-02-04', hours: 2 },
  { ward: 'A', role: 'Nurse', day: '2026-02-05', hours: 1 },
];

export const COLUMNS: readonly WjGridColumn<Shift>[] = [
  { id: 'ward', header: 'Ward', field: 'ward', groupable: true },
  { id: 'role', header: 'Role', field: 'role', groupable: true },
  {
    id: 'day',
    header: 'Month',
    field: 'day',
    type: 'date',
    groupable: true,
    valueKey: (value) => String(value).slice(0, 7),
  },
  {
    id: 'hours',
    header: 'Hours',
    field: 'hours',
    type: 'number',
    aggregate: 'sum',
    sortable: true,
  },
];

/** What a grid gives, to be changed. */
export interface PivotPortStub {
  readonly port: PivotPort;
  readonly pivot: WritableSignal<WjGridPivot | null>;
  readonly columns: WritableSignal<readonly WjGridColumn<Shift>[]>;
  readonly rowFields: WritableSignal<readonly string[]>;
  readonly rows: WritableSignal<readonly Shift[]>;
  readonly isRemote: WritableSignal<boolean>;
  readonly sent: WritableSignal<SentPivot | null>;
  readonly sort: WritableSignal<readonly WjGridSortKey[]>;
  readonly announced: string[];
  /** How many times something was written. */
  readonly writes: () => number;
}

export function pivotPort(pivot: WjGridPivot): PivotPortStub {
  const model = signal<WjGridPivot | null>(pivot);
  const columns = signal(COLUMNS);
  const rowFields = signal<readonly string[]>([]);
  const rows = signal(SHIFTS);
  const isRemote = signal(false);
  const sent = signal<SentPivot | null>(null);
  const sort = signal<readonly WjGridSortKey[]>([]);
  const announced: string[] = [];
  let writes = 0;
  const byId = computed(
    () =>
      new Map(
        columns().map((column) => [
          column.id,
          resolveColumn(
            column as WjGridColumn<unknown>,
            'en',
            WJ_GRID_EN.texts,
          ) as WjGridResolvedColumn<unknown>,
        ]),
      ),
  );
  const port: PivotPort = {
    bind: () => () => undefined,
    isRefused: signal(false),
    isWanted: computed(() => model() !== null),
    isShown: computed(() => model() !== null),
    isRemote,
    sent,
    sort,
    pivot: model,
    groupBy: rowFields,
    columns: byId,
    rowFields: computed(() =>
      rowFields()
        .map((id) => byId().get(id)!)
        .filter((column) => column?.source.groupable),
    ),
    rows,
    levelOf: ({ id, source, value, text }) => ({
      columnId: id,
      keyOf: valueKeyOf(source, value, text),
      order: [
        { column: ofFirstRow(sortColumn(source, value, text, textOrder('en'))), direction: 'asc' },
      ],
    }),
    labelOf: ({ valueKey }) => valueKey ?? '(Blank)',
    intl: { locale: signal('en'), texts: signal(WJ_GRID_EN.texts) },
    write: (change) => {
      writes++;
      rowFields.update((ids) => change.groupBy ?? ids);
      model.update((before) => (change.pivot === undefined ? before : change.pivot));
    },
    announcer: {
      announce: (text) => announced.push(text),
      announceLater: (text) => announced.push(text()),
      speakThrough: () => () => undefined,
    },
  };
  return {
    port,
    pivot: model,
    columns,
    rowFields,
    rows,
    isRemote,
    sent,
    sort,
    announced,
    writes: () => writes,
  };
}
