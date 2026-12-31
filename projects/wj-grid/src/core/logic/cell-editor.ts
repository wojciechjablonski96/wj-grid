import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import type { WjGridEditorOption, WjGridEditorOptionsLoad } from '../model/wj-grid-editor-base';
import { isEditableAt } from './cell-fill';
import { isSameValue } from './same-value';
import { hasOptions } from './has-options';
import { numberParser } from './parse-text';
import type { ResolvedColumn } from './resolve-column';
import { toDate } from './to-date';

/** The built-in controls. */
export type FieldKind = 'text' | 'largeText' | 'number' | 'date' | 'boolean' | 'options';

/** A built-in control and what it does with the value of one cell, as text (#279, D3). */
export interface FieldEditor {
  readonly kind: FieldKind;
  /** What the control starts with: a text, `YYYY-MM-DD`, `true`, `false` or `''`, the index of an option. */
  readonly start: string;
  /** The choices of `options`. */
  readonly options: readonly WjGridEditorOption[];
  /** The value for what the control has; `undefined` when it cannot be read. */
  read(text: string): unknown;
}

/** A field that searches a list (#786). What it gives is an option, not a text. */
export interface SearchEditor {
  readonly kind: 'search';
  /** The list, or the function of the app that finds the options. */
  readonly options: readonly WjGridEditorOption[] | WjGridEditorOptionsLoad;
}

/** A control of the app, as its framework writes it (#279, D9). */
export interface TemplateEditor<Template> {
  readonly kind: 'template';
  readonly template: Template;
}

export type CellEditor<Template> = FieldEditor | SearchEditor | TemplateEditor<Template>;

type TypedKind = Exclude<FieldKind, 'options'>;

/** Whether the user may edit the cell of `row`, and some control can carry its value. */
export function canEdit<T>(column: ResolvedColumn<T>, row: T): boolean {
  const { source } = column;
  if (!isEditableAt(source, row)) {
    return false;
  }
  const kind = typedKindOf(source);
  if (kind === null) {
    return true;
  }
  if (!source.parse || kind === 'boolean') {
    return isCarriedBy(kind, column.value(row));
  }
  // The field starts with the text the cell shows, and one line would drop its breaks.
  return kind === 'date' || kind === 'largeText' || !LINE_BREAK.test(column.text(row));
}

/** What edits the cell of `row`; `null` when it cannot be edited. */
export function cellEditor<T, Template extends object>(
  column: ResolvedColumn<T, WjGridColumnBase<T, unknown, Template>>,
  row: T,
  locale: string,
): CellEditor<Template> | null {
  if (!canEdit(column, row)) {
    return null;
  }
  const { source } = column;
  const { editor } = source;
  if (hasOptions(editor)) {
    const { options, searchable } = editor;
    return typeof options === 'function' || searchable
      ? { kind: 'search', options }
      : optionsEditor(options, column.value(row));
  }
  if (editor !== undefined && editor !== 'largeText') {
    return { kind: 'template', template: editor };
  }
  const kind = typedKindOf(source) ?? 'text';
  const value = column.value(row);
  if (!source.parse || kind === 'boolean') {
    return { kind, options: [], ...ownText(kind, value, locale) };
  }
  const start = kind === 'date' ? startOf(kind, value, locale) : withPlainBreaks(column.text(row));
  const read = (text: string): unknown => source.parse?.(text, row);
  return { kind, options: [], start, read: kind === 'date' ? fullYears(read) : read };
}

/** The control the type of a column stands for; `null` for options and a template. */
export function typedKindOf<T>({ editor, type }: WjGridColumnBase<T>): TypedKind | null {
  return editor === undefined || editor === 'largeText' ? (editor ?? type ?? 'text') : null;
}

/** The first day a date field may give. */
export const FIRST_DAY = '1000-01-01';

const LINE_BREAK = /[\r\n]/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a control has all of the value, so that nothing is lost or changes its type. */
export function isCarriedBy(kind: TypedKind, value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  switch (kind) {
    case 'text':
      return typeof value === 'string' && !LINE_BREAK.test(value);
    case 'largeText':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number';
    case 'date':
      return value instanceof Date || (typeof value === 'string' && ISO_DAY.test(value));
    case 'boolean':
      return typeof value === 'boolean';
  }
}

/** Whether typing starts the editor with what is typed. */
export function takesTyping(kind: CellEditor<unknown>['kind']): boolean {
  return kind === 'text' || kind === 'number' || kind === 'largeText' || kind === 'search';
}

/** As a text area has them: `\n` only. */
function withPlainBreaks(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/** What a control starts with, for a value it carries or, with `parse`, any. */
function startOf(kind: TypedKind, value: unknown, locale: string): string {
  switch (kind) {
    case 'text':
    case 'largeText':
      return typeof value === 'string' ? withPlainBreaks(value) : '';
    case 'number':
      return typeof value === 'number' && !Number.isNaN(value) ? plainNumber(value, locale) : '';
    case 'date':
      return isoDay(value);
    case 'boolean':
      return typeof value === 'boolean' ? String(value) : '';
  }
}

/** How a control works without the column's `parse`. */
function ownText(
  kind: TypedKind,
  value: unknown,
  locale: string,
): Pick<FieldEditor, 'start' | 'read'> {
  const start = startOf(kind, value, locale);
  switch (kind) {
    case 'text':
    case 'largeText':
      return { start, read: (text) => text };
    case 'number':
      return { start, read: numberParser(locale) };
    case 'date':
      return { start, read: dayReader(value) };
    case 'boolean':
      return { start, read: (text) => text === 'true' };
  }
}

/** Reads a day as the type that the cell has: a `Date` keeps its time. */
export function dayReader(value: unknown): (day: string) => unknown {
  return fullYears((day) => (value instanceof Date ? onDay(value, day) : day || null));
}

/** Whether the text is a day that exists, as `YYYY-MM-DD`. */
export function isDay(text: string): boolean {
  return ISO_DAY.test(text) && isoDay(text) === text;
}

/** The year 20 is 2026 half typed, which a date field takes for a date. */
function fullYears(read: (day: string) => unknown): (day: string) => unknown {
  return (day) => (day !== '' && day < FIRST_DAY ? undefined : read(day));
}

/** Every digit, and no groups, as people type a number. */
function plainNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 20,
  }).format(value);
}

/**
 * The day here, as a date field has it; `''` for no date. So is a day that does not exist or is
 * before the year 1: the field shows it as empty, and would write that untouched (#742).
 */
function isoDay(value: unknown): string {
  const isDay = value instanceof Date || (typeof value === 'string' && ISO_DAY.test(value));
  const date = isDay ? toDate(value) : undefined;
  if (!date || date.getFullYear() < 1) {
    return '';
  }
  const pad = (part: number, length: number): string => String(part).padStart(length, '0');
  const parts = [pad(date.getMonth() + 1, 2), pad(date.getDate(), 2)];
  return [pad(date.getFullYear(), 4), ...parts].join('-');
}

/** Another day at the same time of day. */
function onDay(time: Date, day: string): Date | null {
  if (day === '') {
    return null;
  }
  const [year, month, date] = day.split('-').map(Number);
  const next = Number.isNaN(time.getTime()) ? new Date(2000, 0, 1) : new Date(time);
  next.setFullYear(year, month - 1, date);
  return next;
}

/** `-1` is a value that no option has. */
function optionsEditor(options: readonly WjGridEditorOption[], value: unknown): FieldEditor {
  const start = options.findIndex((option) => isSameValue(option.value, value));
  return {
    kind: 'options',
    start: String(start),
    options,
    read: (index) => options[Number(index)]?.value,
  };
}
