import {
  type DecimalSign,
  type ExpressionFault,
  type ExpressionToken,
  type RowPart,
  tokensOf,
} from './expression-tokens';

/** A column as people see it. */
export interface NamedColumn {
  readonly id: string;
  readonly header: string;
}

/** How a grid shows expressions: its columns, and the decimal sign of its language. */
export interface ExpressionNotation {
  readonly decimal: DecimalSign;
  readonly columns: readonly NamedColumn[];
  /** Only for the formulas of cells, which name rows (#887, D6). */
  readonly rows?: RowNames;
}

/** People read the place of a row, from 1, and its `rowId` is what is stored. */
export interface RowNames {
  /** `null` when no row is there, or none has a key. */
  keyAt(address: number): string | null;
  addressOf(key: string): number | null;
}

/** The most characters of a stored expression. */
export const MOST_CHARACTERS = 1000;

/** Before an id, in the text people see. */
const ID_SIGN = '#';

/** The one that people start with; a second one is an error, which would go away with it. */
const FIRST_EQUALS = /^=(?!\s*=)\s*/;

/** No right expression is so long with its headers, and a much longer text is an error of the browser. */
const MOST_READ = 100_000;

/** Without a sign, and as a number is written. */
const ADDRESS = /^[1-9]\d*$/;

const STARTS_WITH_DIGIT = /^\d/;

/** The pieces of a stored expression, whose columns are named by their ids. */
export function storedTokens(stored: string, most = MOST_CHARACTERS): readonly ExpressionToken[] {
  return stored.length > most ? tooLong(stored.length) : tokensOf(stored, '.');
}

/** The pieces of an expression as a person wrote it, with the ids of the columns they name. */
export function shownTokens(
  shown: string,
  { decimal, columns, rows }: ExpressionNotation,
  most = MOST_CHARACTERS,
): readonly ExpressionToken[] {
  if (shown.length > MOST_READ) {
    return tooLong(shown.length);
  }
  const ids = idsByName(columns);
  const tokens = tokensOf(shown, decimal).map((token) =>
    token.kind === 'column' && !token.problem ? withKey(withId(token, ids), rows) : token,
  );
  return storedExpression(tokens).length > most ? tooLong(shown.length) : tokens;
}

/** The text to save, the same in every language; without the `=` that it may start with. */
export function storedExpression(tokens: readonly ExpressionToken[]): string {
  const text = tokens.map((token) => (token.problem ? token.raw : storedPiece(token))).join('');
  return text.trim().replace(FIRST_EQUALS, '');
}

/** A stored expression as a person reads and changes it. */
export function shownExpression(stored: string, notation: ExpressionNotation): string {
  const pieces = { ...notation, names: shownNames(notation.columns) };
  // The sign shows that it was cut, and is one that no expression has.
  const read = stored.length > MOST_READ ? `${stored.slice(0, MOST_READ)}…` : stored;
  return tokensOf(read, '.')
    .map((token, index, all) => {
      if (token.problem) {
        return token.raw;
      }
      // A digit after an address would make another one of it, so the row keeps its key.
      const isBeforeDigit = STARTS_WITH_DIGIT.test(all[index + 1]?.raw ?? '');
      return shownPiece(token, isBeforeDigit ? { ...pieces, rows: undefined } : pieces);
    })
    .join('');
}

/** A column as an expression shows it, brackets included. */
export function shownColumn(id: string, columns: readonly NamedColumn[]): string {
  return inBrackets(shownNames(columns).get(id) ?? ID_SIGN + id);
}

function storedPiece(token: ExpressionToken): string {
  switch (token.kind) {
    case 'column':
      return inBrackets(token.value) + (token.row ? writtenRow(token.row) : '');
    case 'number':
    case 'separator':
      return token.value;
    default:
      return token.raw;
  }
}

function shownPiece(
  token: ExpressionToken,
  { decimal, names, rows }: ExpressionNotation & { readonly names: ReadonlyMap<string, string> },
): string {
  switch (token.kind) {
    case 'column':
      return (
        inBrackets(names.get(token.value) ?? ID_SIGN + token.value) +
        (token.row ? writtenRow(withAddress(token.row, rows)) : '')
      );
    case 'number':
      return token.value.replace('.', decimal);
    case 'separator':
      return decimal === ',' ? ';' : ',';
    default:
      return token.raw;
  }
}

/** The headers that lead back to their column, by its id (D4). */
function shownNames(columns: readonly NamedColumn[]): ReadonlyMap<string, string> {
  const ids = idsByName(columns);
  const names = columns
    .filter(({ header }) => {
      const name = nameKey(header);
      return !name.startsWith(ID_SIGN) && ids.get(name)?.length === 1;
    })
    .map(({ id, header }) => [id, header] as const);
  return new Map(names);
}

function idsByName(columns: readonly NamedColumn[]): ReadonlyMap<string, readonly string[]> {
  const ids = new Map<string, string[]>();
  for (const { id, header } of columns) {
    const name = nameKey(header);
    const same = ids.get(name);
    if (same) {
      same.push(id);
    } else if (name) {
      ids.set(name, [id]);
    }
  }
  return ids;
}

function withId(
  token: ExpressionToken,
  idsOf: ReadonlyMap<string, readonly string[]>,
): ExpressionToken {
  const written = token.value.trimStart();
  if (written.startsWith(ID_SIGN)) {
    return { ...token, value: written.slice(ID_SIGN.length) };
  }
  const name = written.trimEnd();
  const ids = idsOf.get(nameKey(name)) ?? [];
  if (ids.length === 1) {
    return { ...token, value: ids[0] };
  }
  const fault: ExpressionFault =
    ids.length === 0 ? { code: 'column', name } : { code: 'ambiguous', name, ids };
  return { ...token, problem: { ...fault, start: token.start, end: token.end } };
}

/** An address without a row stays one: what reads the formula says that there is none. */
function withKey(token: ExpressionToken, rows?: RowNames): ExpressionToken {
  const { row } = token;
  if (row?.kind !== 'address' || !ADDRESS.test(row.name)) {
    return token;
  }
  const key = rows?.keyAt(Number(row.name)) ?? null;
  return key === null ? token : { ...token, row: { ...row, kind: 'key', name: key } };
}

function withAddress(row: RowPart, rows?: RowNames): RowPart {
  const address = row.kind === 'key' ? (rows?.addressOf(row.name) ?? null) : null;
  return address === null ? row : { ...row, kind: 'address', name: String(address) };
}

/** The row after a column, as a text has it. */
export function writtenRow({
  isFixed,
  kind,
  name,
}: Pick<RowPart, 'isFixed' | 'kind' | 'name'>): string {
  const written = kind === 'key' ? `"${name.replaceAll('"', '""')}"` : name;
  return (isFixed ? '$' : '') + written;
}

/** What two spellings of a header have in common. */
export function nameKey(header: string): string {
  return header.trim().normalize().toLowerCase();
}

function inBrackets(name: string): string {
  return `[${name.replaceAll(']', ']]')}]`;
}

function tooLong(end: number): readonly ExpressionToken[] {
  const place = { start: 0, end };
  return [{ kind: 'text', raw: '', value: '', ...place, problem: { code: 'too-long', ...place } }];
}
