import { middle, mouseDown, moveTo } from './mouse';

/* A row dragged in a list of columns, that of the chooser or of the side panel (#858). */

/** The row of a column by its id, or the heading of a run by its key, `group:first column`. */
export function listRow(list: HTMLElement, name: string): HTMLElement {
  const row = list.querySelector<HTMLElement>(
    `li[data-row="${name}"], [data-group="${name}"] > .group-row`,
  );
  if (!row) {
    throw new Error(`no row "${name}" in the list of columns`);
  }
  return row;
}

export function listHandle(list: HTMLElement, name: string): HTMLElement {
  const handle = listRow(list, name).querySelector<HTMLElement>('.handle');
  if (!handle) {
    throw new Error(`the row "${name}" has no handle`);
  }
  return handle;
}

/** Presses the mouse on the handle of `name` and moves it by `y` px, without letting go. */
export async function dragRowBy(list: HTMLElement, name: string, y: number): Promise<void> {
  const handle = listHandle(list, name);
  const { clientX, clientY } = middle(handle);
  mouseDown(handle);
  await moveTo({ clientX, clientY: clientY + y });
}

/** The same, to where the row `to` is now. */
export async function dragRowTo(list: HTMLElement, name: string, to: string): Promise<void> {
  const from = listRow(list, name).getBoundingClientRect().top;
  await dragRowBy(list, name, listRow(list, to).getBoundingClientRect().top - from);
}

/** The list as text: `Details[Amount Date]` for a heading and its run. */
export function listText(list: Element): string {
  return Array.from(list.querySelector('.list')!.children, textOf).join(' ');
}

function textOf(entry: Element): string {
  const header = entry.querySelector('.header')!.textContent!.trim();
  const nested = entry.querySelector(':scope > .nested');
  return nested ? `${header}[${Array.from(nested.children, textOf).join(' ')}]` : header;
}
