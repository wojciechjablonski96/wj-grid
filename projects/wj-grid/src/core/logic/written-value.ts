import type { WjGridTexts } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { emptyValue } from './cell-clear';
import { type FieldKind, dayReader, isDay, typedKindOf } from './cell-editor';
import { hasOptions } from './has-options';
import { booleanParser, numberParser, textReader } from './parse-text';
import type { ResolvedColumn } from './resolve-column';

interface Intl {
  readonly locale: string;
  readonly texts: Pick<WjGridTexts, 'yes' | 'no'>;
}

/** What a text without `=` stands for in the field of formulas: by the type of the column. */
export function writtenKind<T>(source: WjGridColumnBase<T>): FieldKind {
  if (hasOptions(source.editor)) {
    return 'options';
  }
  // The control of the app says nothing of the texts.
  return typedKindOf(source) ?? source.type ?? 'text';
}

/** Says why the text of a field cannot be read. */
export function whyUnread<T>(
  kind: FieldKind,
  source: Pick<WjGridColumnBase<T>, 'parse'>,
  texts: Pick<WjGridTexts, 'notADate' | 'notANumber' | 'notReadable'>,
): string {
  if (kind === 'date') {
    return texts.notADate;
  }
  return kind === 'number' && !source.parse ? texts.notANumber : texts.notReadable;
}

/**
 * The value for a text without `=` in the field of formulas, as the own editor of the column would
 * read it (#887, D15); `undefined` when it cannot be read.
 */
export function writtenValue<T>(
  column: ResolvedColumn<T>,
  row: T,
  text: string,
  { locale, texts }: Intl,
): unknown {
  const { source } = column;
  if (text === '') {
    return emptyValue(column, row);
  }
  const kind = writtenKind(source);
  if (kind === 'options') {
    return textReader(column, locale, texts).read(text, row);
  }
  // Its own field gives `parse` only days.
  if (kind === 'date' && !isDay(text)) {
    return undefined;
  }
  if (source.parse) {
    return source.parse(text, row);
  }
  switch (kind) {
    case 'number':
      return numberParser(locale)(text);
    case 'date':
      return dayReader(column.stored(row))(text);
    case 'boolean':
      return booleanParser(locale, texts)(text);
    default:
      return text;
  }
}
