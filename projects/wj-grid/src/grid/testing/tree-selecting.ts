import type { WjGridFilters } from '@wojciechjablonski/grid-angular';
import { settle } from './grid-dom';
import { type TreeServerHost, rowSaying, showTree } from './tree-server';

/* The files of `tree-server.ts` with a column of checkboxes, and what is ticked (#885, D13). */

export const DOCS = 1;
export const MEDIA = 2;
export const PHOTOS = 20;

export const range = (from: number, count: number): readonly number[] =>
  Array.from({ length: count }, (_, index) => from + index);

/** A column of checkboxes, and room for every row: each open one asks for its next block. */
export async function showFiles(
  configure: (host: TreeServerHost) => void = () => undefined,
): Promise<TreeServerHost> {
  const { host } = await showTree((one) => {
    one.height.set('60rem');
    one.rowSelection.set('multiple');
    one.columns.update((columns) => [
      { id: 'pick', header: 'Pick', rowSelector: true },
      ...columns,
    ]);
    configure(one);
  });
  return host;
}

/** A row of `showFiles`, by its name: the first cell has the checkbox. */
export const rowOf = (name: string): HTMLElement =>
  cellsNamed(name)[0]?.closest<HTMLElement>('[role=row]') ?? rowSaying(name);

export function cellsNamed(name: string): readonly HTMLElement[] {
  const cells = document.querySelectorAll<HTMLElement>('.sizer [data-wj-grid-cell][data-col="1"]');
  return [...cells].filter((cell) => cell.textContent.trim().startsWith(name));
}

export const checkbox = (name: string): HTMLInputElement =>
  rowOf(name).querySelector<HTMLInputElement>('.select input')!;

/** Whether the checkbox of a row is empty, ticked or in between, and can be pressed. */
export function stateOf(name: string): string {
  const { checked, indeterminate, ariaDisabled } = checkbox(name);
  const state = indeterminate ? 'some' : checked ? 'all' : 'none';
  return ariaDisabled === 'true' ? `${state}, disabled` : state;
}

export async function pick(name: string, shiftKey = false): Promise<void> {
  checkbox(name).dispatchEvent(
    new MouseEvent('click', { shiftKey, bubbles: true, cancelable: true }),
  );
  await settle();
}

export async function open(host: TreeServerHost, ...ids: readonly number[]): Promise<void> {
  host.openRows.update((rows) => ({ ...rows, ...Object.fromEntries(ids.map((id) => [id, true])) }));
  await settle();
  // One block of each: the next ones wait.
  for (const call of host.waiting()) {
    await call.answer();
  }
}

/** The next block of an open row. */
export async function readOn(host: TreeServerHost): Promise<void> {
  await host.waiting()[0].answer();
}

export const picked = (host: TreeServerHost): readonly unknown[] =>
  [...host.selectedKeys()].sort((a, b) => Number(a) - Number(b));

export const byName = (value: string): WjGridFilters => ({
  name: { conditions: [{ operator: 'contains', value }] },
});

export async function filter(host: TreeServerHost, filters: WjGridFilters): Promise<void> {
  host.filters.set(filters);
  await settle();
  await host.waiting()[0].answer();
}
