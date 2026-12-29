import { ComponentFixture } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

/*
 * DOM helpers shared by the wj-grid component specs. They read the grid the way a user and an
 * assistive technology do (roles, accessible names, the live region, focus), never the grid's
 * private state, so the specs survive any change to the classes behind it.
 *
 * A spec calls `useGrid(fixture)` once its host is created; every helper then works on the
 * grid inside it. After each test the grid is forgotten and real timers are back: each helper sees
 * to its own, because the spec files share one page, where an `afterEach` of this module would run
 * for the first file alone.
 */

let current: ComponentFixture<unknown> | null = null;

/** Makes the helpers work on the `wj-grid` inside `fixture`. Call it right after creating it. */
export function useGrid(fixture: ComponentFixture<unknown>): void {
  current = fixture;
  onTestFinished(() => {
    current = null;
  });
}

function fixture(): ComponentFixture<unknown> {
  if (!current) {
    throw new Error('Call useGrid(fixture) before the grid helpers');
  }
  return current;
}

/** The `wj-grid` element of the fixture given to `useGrid`. */
export function gridElement(): HTMLElement {
  return found(
    (fixture().nativeElement as HTMLElement).querySelector<HTMLElement>('wj-grid'),
    'the <wj-grid> (has the fixture rendered?)',
  );
}

const grid = gridElement;

function found<E extends Element>(element: E | null | undefined, what: string): E {
  if (!element) {
    throw new Error(`Not found: ${what}`);
  }
  return element;
}

// Waiting

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Waits `count` animation frames: room for a frame-driven effect (edge scroll) to happen. */
export async function frames(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await nextFrame();
  }
}

/**
 * Lets Angular render, then the frame after it, twice: the grid measures and re-renders after
 * layout (column widths, sticky offsets, focus restored after a render).
 */
export async function settle(): Promise<void> {
  const f = fixture();
  await f.whenStable();
  await nextFrame();
  await f.whenStable();
  await nextFrame();
  await f.whenStable();
}

/**
 * Replaces the timers behind the grid's delays (announcements, tooltips) with fake ones, so a
 * spec states "after the delay" exactly instead of sleeping. Animation frames stay real.
 * Commands of `userEvent` that act on an element, such as `click`, `hover` or `fill`, move them on
 * by the time they take; `keyboard` and `tab` do not. Where an exact time counts, use `press`.
 */
export function fakeDelays(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

/** With `fakeDelays()`: moves time on by `ms`, or past every pending delay, then settles. */
export async function elapse(ms?: number): Promise<void> {
  if (ms === undefined) {
    vi.runOnlyPendingTimers();
  } else {
    vi.advanceTimersByTime(ms);
  }
  await settle();
}

// Reading

/** The name of a header, also where it shows a short text (#296). */
function headerName(header: HTMLElement): string {
  return (header.querySelector('.visually-hidden') ?? header).textContent!.trim();
}

/** The column headers' names, in visual order. */
export function headers(): string[] {
  return Array.from(grid().querySelectorAll<HTMLElement>('[role=columnheader]'), headerName);
}

/** The column header called `name`. */
export function headerCell(name: string): HTMLElement {
  return found(
    Array.from(grid().querySelectorAll<HTMLElement>('[role=columnheader]')).find(
      (header) => headerName(header) === name,
    ),
    `header "${name}"`,
  );
}

/** The group header whose text is `name`; the first, when the group is drawn in pieces (#264). */
export function groupCell(name: string): HTMLElement {
  return found(
    Array.from(grid().querySelectorAll<HTMLElement>('[data-wj-grid-group]')).find(
      (group) => group.textContent!.trim() === name,
    ),
    `group header "${name}"`,
  );
}

/** The header row at `aria-rowindex` `ariaRowIndex`, from 1 at the top. */
export function headerRow(ariaRowIndex: number): HTMLElement {
  return found(
    grid().querySelector<HTMLElement>(`.header-rows > [aria-rowindex="${ariaRowIndex}"]`),
    `header row ${ariaRowIndex}`,
  );
}

/** The cell at `aria-rowindex` `ariaRowIndex` (the header row is 1) and column index `column`. */
export function cell(ariaRowIndex: number, column: number): HTMLElement {
  return found(findCell(ariaRowIndex, column), `cell ${ariaRowIndex}, ${column}`);
}

/** As {@link cell}, or null when the row does not render that column (#267). */
export function findCell(ariaRowIndex: number, column: number): HTMLElement | null {
  return grid().querySelector<HTMLElement>(
    `[aria-rowindex="${ariaRowIndex}"] [data-wj-grid-cell][data-col="${column}"]`,
  );
}

/** The column indexes a row renders cells for, in DOM order (#267). */
export function dataCells(ariaRowIndex: number): number[] {
  return Array.from(
    grid().querySelectorAll<HTMLElement>(`[aria-rowindex="${ariaRowIndex}"] [data-wj-grid-cell]`),
    (element) => Number(element.dataset['col']),
  );
}

/**
 * Scrolls the grid sideways by `distancePx` towards the inline end (negative: back towards the
 * start), as a user does, in either direction of text, then lets it render.
 */
export async function scrollInline(distancePx: number): Promise<void> {
  const host = grid();
  const towardsEnd = getComputedStyle(host).direction === 'rtl' ? -1 : 1;
  host.scrollBy({ left: towardsEnd * distancePx, behavior: 'instant' });
  host.dispatchEvent(new Event('scroll'));
  await settle();
}

/**
 * Focuses `element` and leaves the scroll alone. WebKit scrolls to an element focused by a script one
 * frame later, over what the spec has done since.
 */
export function focusInPlace(element: HTMLElement): void {
  element.focus({ preventScroll: true });
}

/** The element with DOM focus. */
export function active(): HTMLElement {
  return document.activeElement as HTMLElement;
}

/** The grid's live region text, as written: a repeat differs from the first by an invisible mark. */
export function liveRegionText(): string {
  return found(
    grid().querySelector('[aria-live="polite"][aria-atomic="true"]'),
    'the grid live region',
  ).textContent!;
}

/** The grid's live region text, trimmed. */
export function announcement(): string {
  return liveRegionText().trim();
}

/** The texts `aria-describedby` points at, joined by ` | `. */
export function description(element: HTMLElement): string {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter((id) => id !== '')
    .map((id) => found(grid().querySelector(`[id="${id}"]`), `#${id}`).textContent!.trim())
    .join(' | ');
}

/** The leaf header row: the last header row, under any group rows. */
function leafHeaderRow(): HTMLElement {
  return found(
    grid().querySelector<HTMLElement>('.header:not(.group-row, .filter-row)'),
    'the header row',
  );
}

export function inResizeMode(): boolean {
  return leafHeaderRow().classList.contains('resize-mode');
}

export function inMoveMode(): boolean {
  return leafHeaderRow().classList.contains('move-mode');
}

/** The menu glyph of header `name`, or null when its column has no menu. */
export function glyph(name: string): HTMLElement | null {
  return headerCell(name).querySelector<HTMLElement>('.menu-glyph');
}

function accessibleName(element: HTMLElement): string {
  const labelledBy = element.getAttribute('aria-labelledby');
  const label = labelledBy ? element.querySelector(`[id="${labelledBy}"]`) : null;
  return (label ?? element).textContent!.trim();
}

/** The open header menu's item named `label`, or undefined when the menu has none. */
export function findItem(label: string): HTMLElement | undefined {
  return Array.from(grid().querySelectorAll<HTMLElement>('[role^=menuitem]')).find(
    (element) => accessibleName(element) === label,
  );
}

/** The open header menu's item named `label`. */
export function item(label: string): HTMLElement {
  return found(findItem(label), `menu item "${label}"`);
}

/** The column chooser's action button with text `text`. */
export function chooserButton(text: string): HTMLButtonElement {
  return found(
    Array.from(grid().querySelectorAll<HTMLButtonElement>('dialog .action')).find(
      (button) => button.textContent!.trim() === text,
    ),
    `chooser button "${text}"`,
  );
}

/** The column chooser's live region text. */
export function chooserAnnouncement(): string {
  return found(
    grid().querySelector('dialog [aria-live=polite]'),
    'the chooser live region',
  ).textContent!.trim();
}

// Acting

/** Types `keys` (user-event syntax) on the focused element, then settles. */
export async function press(keys: string): Promise<void> {
  await userEvent.keyboard(keys);
  await settle();
}

/**
 * Dispatches a synthetic `keydown` on `target` (the focused element by default) and returns it,
 * to read `defaultPrevented` or to send a key user-event cannot (`repeat`, `isComposing`).
 */
export function keydown(init: KeyboardEventInit, target: Element = active()): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

/**
 * The id of the pointer the specs make up. No real one has it: WebKit sends a move of the real
 * mouse, wherever it was left, after a scroll, and a drag would follow it.
 */
export const SPEC_POINTER_ID = 99;

const MOUSE: PointerEventInit = {
  bubbles: true,
  cancelable: true,
  isPrimary: true,
  button: 0,
  pointerId: SPEC_POINTER_ID,
  pointerType: 'mouse',
};

/**
 * Dispatches a synthetic mouse `PointerEvent` at the viewport x `clientX`. Synthetic, because a
 * resize or column drag needs exact coordinates and several moves within one press.
 */
export function pointer(
  target: Element,
  type: string,
  clientX: number,
  init: PointerEventInit = {},
): void {
  target.dispatchEvent(new PointerEvent(type, { ...MOUSE, clientX, ...init }));
}

/** Like `pointer`, at the centre of `target`. */
export function pointerOn(target: Element, type: string, init: PointerEventInit = {}): void {
  const rect = target.getBoundingClientRect();
  target.dispatchEvent(
    new PointerEvent(type, {
      ...MOUSE,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
      ...init,
    }),
  );
}

/**
 * Focuses header `column` (0-based, in reading order) by keyboard: a click on the first body cell,
 * ArrowUp, then the arrow towards the inline end.
 */
export async function focusHeader(column: number): Promise<void> {
  await userEvent.click(cell(2, 0));
  await userEvent.keyboard('{ArrowUp}');
  const towardsEnd = getComputedStyle(grid()).direction === 'rtl' ? '{ArrowLeft}' : '{ArrowRight}';
  for (let i = 0; i < column; i++) {
    await userEvent.keyboard(towardsEnd);
  }
  await settle();
}
