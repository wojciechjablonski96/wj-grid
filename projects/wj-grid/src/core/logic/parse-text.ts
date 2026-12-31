import type { WjGridTexts } from '../i18n/wj-grid-texts';
import type { WjGridEditorOption, WjGridEditorOptionsLoad } from '../model/wj-grid-editor-base';
import { isSameValue } from './same-value';
import { hasOptions } from './has-options';
import type { ResolvedColumn } from './resolve-column';

type Texts = Pick<WjGridTexts, 'yes' | 'no'>;

/** How a column takes a pasted text (#277, D4). */
export interface TextReader<T> {
  /** The value for the text; `undefined` when it cannot be read. */
  read(text: string, row: T): unknown;
  /** Whether the text is the one the cell of `row` shows, so that nothing changes. */
  isShown(text: string, row: T): boolean;
}

/** Reads with the column's `parse`, else as its `type` does by default, and only its options. */
export function textReader<T>(
  column: ResolvedColumn<T>,
  locale: string,
  texts: Texts,
): TextReader<T> {
  const { source } = column;
  const { editor } = source;
  if (source.parse) {
    return {
      read: (text, row) => source.parse?.(text, row),
      isShown: (text, row) => isSameText(text, column.text(row)),
    };
  }
  const reader = typeReader(column, locale, texts);
  return hasOptions(editor)
    ? { ...reader, read: (text, row) => optionValue(editor.options, reader.read(text, row)) }
    : reader;
}

/**
 * The value when an option has it: a paste writes only what the list lets the user choose (#779).
 * A function is not asked, since its answer would come after the paste (#786, D11).
 */
function optionValue(
  options: readonly WjGridEditorOption[] | WjGridEditorOptionsLoad,
  value: unknown,
): unknown {
  if (typeof options === 'function') {
    return undefined;
  }
  return options.some((option) => isSameValue(option.value, value)) ? value : undefined;
}

function typeReader<T>(column: ResolvedColumn<T>, locale: string, texts: Texts): TextReader<T> {
  const { source } = column;
  const isShown = (text: string, row: T): boolean => isSameText(text, column.text(row));
  // The text of a `format` is the app's: only the app can read it.
  if (source.format) {
    return { read: () => undefined, isShown };
  }
  switch (source.type ?? 'text') {
    case 'text':
      return {
        read: (text, row) => (holdsText(column.value(row)) ? plainBreaks(text) : undefined),
        isShown,
      };
    case 'number': {
      const read = numberParser(locale);
      // A spreadsheet may leave out the groups.
      const isSameNumber = (text: string, row: T): boolean => {
        const value = read(text);
        return value !== undefined && value === read(column.text(row));
      };
      return {
        // A number in place of a bigint would lose digits, and its type.
        read: (text, row) => (typeof column.value(row) === 'bigint' ? undefined : read(text)),
        isShown: (text, row) => isShown(text, row) || isSameNumber(text, row),
      };
    }
    case 'boolean':
      return { read: booleanParser(locale, texts), isShown };
    case 'date':
      return { read: () => undefined, isShown };
  }
}

/** Whether two texts are the same, whatever their line breaks. */
export function isSameText(a: string, b: string): boolean {
  return a === b || plainBreaks(a) === plainBreaks(b);
}

function plainBreaks(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/** A column without `type` may hold numbers or objects, which a text must not replace. */
function holdsText(value: unknown): boolean {
  return value === null || value === undefined || typeof value === 'string';
}

/** Reads `true` and `false`, and the words that the cells show for them. */
export function booleanParser(
  locale: string,
  texts: Texts,
): (text: string) => boolean | null | undefined {
  const fold = (text: string): string => text.trim().toLocaleLowerCase(locale);
  const values = new Map<string, boolean | null>([
    ['', null],
    ['true', true],
    ['false', false],
    [fold(texts.yes), true],
    [fold(texts.no), false],
  ]);
  return (text) => values.get(fold(text));
}

/**
 * Reads numbers as the locale writes them, and refuses the rest: groups must be where the locale
 * puts them, so "1.5" is not 15 where the point groups thousands.
 */
export function numberParser(locale: string): (text: string) => number | null | undefined {
  const plain = plainNumbers(locale);
  // `true` groups 1234 too, which some locales show without.
  const grouping = new Intl.NumberFormat(locale, { useGrouping: true });
  const signOf = (type: 'group' | 'decimal'): string =>
    plain(grouping.formatToParts(-1234567.5).find((part) => part.type === type)?.value ?? '');
  const group = signOf('group');
  const decimal = signOf('decimal');
  return (text) => {
    const [, sign, digits] = /^([+-]?)(.*)$/s.exec(plain(text).trim())!;
    if (sign + digits === '') {
      return null;
    }
    const [grouped, fraction = '', ...more] = digits.split(decimal);
    const whole = group === '' ? grouped : grouped.replaceAll(group, '');
    const areDigits = more.length === 0 && /^\d+$/.test(whole + fraction);
    if (!areDigits) {
      return undefined;
    }
    const isGroupedRight =
      grouped === whole || grouped === plain(grouping.format(BigInt(whole || 0)));
    const value = Number(`${sign}${whole}.${fraction}`);
    // Beyond this a number is no longer the one written.
    const isExact = Math.abs(value) <= Number.MAX_SAFE_INTEGER;
    return isGroupedRight && isExact ? value : undefined;
  };
}

/**
 * Writes a number with the digits 0 to 9 and one kind of minus, space and apostrophe, as people
 * type them, and without the marks of direction right-to-left locales put around a sign.
 */
function plainNumbers(locale: string): (text: string) => string {
  const ownDigits = [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210)];
  const digits = new Map(ownDigits.map((digit, index) => [digit, String(9 - index)]));
  return (text) =>
    text
      .replace(/[\u061c\u200e\u200f]/g, '')
      .replace(/\s/g, ' ')
      .replaceAll('\u2212', '-')
      .replaceAll('\u2019', "'")
      .replace(/\p{Nd}/gu, (digit) => digits.get(digit) ?? digit);
}
