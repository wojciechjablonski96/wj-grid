import { type Comparison, comparisonsByKind } from './expression-comparisons';
import { Gathering } from './expression-gathering';
import { EXACT_DIGITS, round } from './expression-numbers';
import type { ExpressionKind, ExpressionValue } from './expression-values';
import { dayAt, dayFrom, dayNumber, finite } from './expression-values';
import { toDate } from './to-date';

/** What the functions take from the grid. */
export interface ExpressionContext {
  readonly locale: string;
  readonly yes: string;
  readonly no: string;
  /** The day of `TODAY()`, as `yyyy-mm-dd`. */
  readonly today: string;
}

export type Run = (...values: readonly ExpressionValue[]) => ExpressionValue;

/** What a function takes, and what it does with it. */
export interface Signature {
  /** The kinds of the arguments; the last one is that of those after it too. */
  readonly takes: readonly (ExpressionKind | 'any' | 'blank')[];
  /** `blank` is what a `""` gives: it fits any kind. */
  readonly gives: ExpressionKind | 'blank';
  readonly run: Run;
  /** The same as `run`, for a function that takes ranges as well as values. */
  readonly gather?: (values: Gathering) => ExpressionValue;
  /** The arguments come as texts, whatever their kind. */
  readonly asTexts?: boolean;
}

export interface ExpressionFunction {
  /** A range is enough on its own. */
  readonly atLeast: number;
  readonly atMost: number;
  readonly signatures: readonly Signature[];
}

/** The functions and the operators, by name, for a language and a day. */
export interface ExpressionFunctions {
  readonly byName: ReadonlyMap<string, ExpressionFunction>;
  /** Writes a value of a kind in a text. */
  textOf(kind: ExpressionKind): (value: ExpressionValue) => string;
}

const PERCENT = 100;

const KINDS: readonly ExpressionKind[] = ['text', 'number', 'date', 'boolean'];

export function expressionFunctions(context: ExpressionContext): ExpressionFunctions {
  const { today } = context;
  return {
    byName: new Map<string, ExpressionFunction>([
      ...comparisons(context.locale),
      ...CALCULATIONS,
      ...CONDITIONS,
      ...DATES,
      ['TODAY', fixed(0, { takes: [], gives: 'date', run: () => today })],
    ]),
    textOf: textWriter(context),
  };
}

const roundUnlessBlank = unlessEitherBlank((value: number, decimals: number) =>
  finite(round(value, decimals)),
);
const ROUNDED: Signature = {
  takes: ['number'],
  gives: 'number',
  run: (value, decimals = 0) => roundUnlessBlank(value, decimals),
};

const CALCULATIONS: readonly (readonly [string, ExpressionFunction])[] = [
  [
    '+',
    fixed(
      2,
      twoNumbers((a, b) => a + b),
      {
        takes: ['date', 'number'],
        gives: 'date',
        run: unlessEitherBlank((day: string, days: number) =>
          dayAt(dayNumber(day) + Math.trunc(days)),
        ),
      },
    ),
  ],
  [
    '-',
    fixed(
      2,
      twoNumbers((a, b) => a - b),
      {
        takes: ['date', 'number'],
        gives: 'date',
        run: unlessEitherBlank((day: string, days: number) =>
          dayAt(dayNumber(day) - Math.trunc(days)),
        ),
      },
      {
        takes: ['date', 'date'],
        gives: 'number',
        run: unlessEitherBlank((a: string, b: string) => dayNumber(a) - dayNumber(b)),
      },
    ),
  ],
  [
    '*',
    fixed(
      2,
      twoNumbers((a, b) => a * b),
    ),
  ],
  [
    '/',
    fixed(
      2,
      twoNumbers((a, b) => a / b),
    ),
  ],
  [
    'negate',
    fixed(
      1,
      oneNumber((a) => -a),
    ),
  ],
  [
    '%',
    fixed(
      1,
      oneNumber((a) => a / PERCENT),
    ),
  ],
  ['ABS', fixed(1, oneNumber(Math.abs))],
  ['ROUND', { atLeast: 1, atMost: 2, signatures: [ROUNDED] }],
  ['SUM', ofMany(['number'], (values) => values.sum())],
  ['AVERAGE', ofMany(['number'], (values) => values.average())],
  ['MIN', ofMany(['number', 'date'], (values) => values.smallest())],
  ['MAX', ofMany(['number', 'date'], (values) => values.largest())],
  [
    'COUNT',
    atLeast(
      2,
      gathered('any', 'number', (values) => values.counted()),
    ),
  ],
  [
    '&',
    fixed(2, { takes: ['any'], gives: 'text', asTexts: true, run: (a, b) => `${a}${b}` || null }),
  ],
];

const CONDITIONS: readonly (readonly [string, ExpressionFunction])[] = [
  [
    'IF',
    {
      atLeast: 2,
      atMost: 3,
      signatures: (['blank', ...KINDS] as const).map((kind) => ({
        takes: ['boolean', kind],
        gives: kind,
        run: (condition, then, otherwise = null) => (condition === true ? then : otherwise),
      })),
    },
  ],
  [
    'AND',
    atLeast(
      1,
      conditions((...values) => values.every((value) => value === true)),
    ),
  ],
  [
    'OR',
    atLeast(
      1,
      conditions((...values) => values.includes(true)),
    ),
  ],
  [
    'NOT',
    fixed(
      1,
      conditions((value) => value !== true),
    ),
  ],
  ['ISBLANK', fixed(1, { takes: ['any'], gives: 'boolean', run: (value) => value === null })],
];

const DATES: readonly (readonly [string, ExpressionFunction])[] = [
  ['DATE', fixed(3, { takes: ['number'], gives: 'date', run: unlessBlank(dayFrom) })],
  ['YEAR', fixed(1, partOfDay(0, 4))],
  ['MONTH', fixed(1, partOfDay(5, 7))],
  ['DAY', fixed(1, partOfDay(8, 10))],
];

/** A comparison with a blank is no, but for two blanks, which are equal (D6). */
function comparisons(locale: string): readonly (readonly [string, ExpressionFunction])[] {
  const byKind = comparisonsByKind(locale);
  const compared = (kinds: readonly ExpressionKind[], run: (comparison: Comparison) => Run) =>
    fixed(
      2,
      ...kinds.map((kind): Signature => ({
        takes: [kind],
        gives: 'boolean',
        run: run(byKind[kind]),
      })),
    );
  const ordered = (isTrue: (order: number) => boolean) =>
    compared(
      ['text', 'number', 'date'],
      ({ order }) =>
        (a, b) =>
          a !== null && b !== null && isTrue(order(a, b)),
    );
  const isEqual = ({ isSame }: Comparison, a: ExpressionValue, b: ExpressionValue): boolean =>
    a === b || (a !== null && b !== null && isSame(a, b));
  return [
    ['=', compared(KINDS, (comparison) => (a, b) => isEqual(comparison, a, b))],
    ['<>', compared(KINDS, (comparison) => (a, b) => !isEqual(comparison, a, b))],
    ['<', ordered((order) => order < 0)],
    ['<=', ordered((order) => order <= 0)],
    ['>', ordered((order) => order > 0)],
    ['>=', ordered((order) => order >= 0)],
  ];
}

function textWriter({ locale, yes, no }: ExpressionContext): ExpressionFunctions['textOf'] {
  const whole = new Intl.NumberFormat(locale, { useGrouping: false });
  const number = new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumSignificantDigits: EXACT_DIGITS,
  });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const writers: Readonly<Record<ExpressionKind, (value: ExpressionValue) => string>> = {
    text: String,
    // A long code has more digits than a calculation, and all of them count.
    number: (value) => (Number.isSafeInteger(value) ? whole : number).format(value as number),
    date: (value) => date.format(toDate(value)),
    boolean: (value) => (value ? yes : no),
  };
  return (kind) => (value) => (value === null ? '' : writers[kind](value));
}

/** Two values or more: `MIN(1,5)` is one number in Italian, and must not pass in silence. */
function ofMany(
  kinds: readonly ExpressionKind[],
  gather: (values: Gathering) => ExpressionValue,
): ExpressionFunction {
  return atLeast(2, ...kinds.map((kind) => gathered(kind, kind, gather)));
}

function gathered(
  takes: ExpressionKind | 'any',
  gives: ExpressionKind,
  gather: (values: Gathering) => ExpressionValue,
): Signature {
  return { takes: [takes], gives, gather, run: (...values) => gather(Gathering.of(values)) };
}

function partOfDay(start: number, end: number): Signature {
  return {
    takes: ['date'],
    gives: 'number',
    run: unlessBlank((day: string) => Number(day.slice(start, end))),
  };
}

/** With its own function for one value and for two: a list for each row would take most of the time. */
function oneNumber(run: (value: number) => number): Signature {
  return {
    takes: ['number'],
    gives: 'number',
    run: (value) => (value === null ? null : finite(run(value as number))),
  };
}

function twoNumbers(run: (a: number, b: number) => number): Signature {
  return {
    takes: ['number'],
    gives: 'number',
    run: unlessEitherBlank((a: number, b: number) => finite(run(a, b))),
  };
}

function unlessEitherBlank<A extends ExpressionValue, B extends ExpressionValue>(
  run: (a: A, b: B) => ExpressionValue,
): Run {
  return (a, b) => (a === null || b === null ? null : run(a as A, b as B));
}

function conditions(run: Run): Signature {
  return { takes: ['boolean'], gives: 'boolean', run };
}

/** A blank for any blank; the kinds of the values are those of the signature. */
function unlessBlank<A extends readonly ExpressionValue[]>(
  run: (...values: A) => ExpressionValue,
): Run {
  return (...values) => (values.includes(null) ? null : run(...(values as unknown as A)));
}

function fixed(count: number, ...signatures: readonly Signature[]): ExpressionFunction {
  return { atLeast: count, atMost: count, signatures };
}

function atLeast(count: number, ...signatures: readonly Signature[]): ExpressionFunction {
  return { atLeast: count, atMost: Infinity, signatures };
}
