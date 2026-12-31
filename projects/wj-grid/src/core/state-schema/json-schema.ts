import { ownValue } from '../logic/own-value';
import type { FieldKind, FilterBranch } from './filter-branches';
import type { StateOffer } from './state-offer';

type JsonSchema = Readonly<Record<string, unknown>>;

/** The directions of a sort, spelled out for the model, and those of the state. */
export const DIRECTIONS = { ascending: 'asc', descending: 'desc' } as const;

const RULES =
  'What to change in a table. Text is compared as people see it, whatever its case and accents; ' +
  'numbers and dates as they are stored. Days are written YYYY-MM-DD.';

/** The schema of an answer, with only what every schema service takes (#894, D6). */
export function jsonSchemaOf(offer: StateOffer): JsonSchema {
  const { sort, filters, groupBy, shownColumns } = offer.ids;
  return objectOf(rootDescription(offer), {
    ...(sort && { sort: sortSchema(sort, offer.maxSortKeys) }),
    ...(filters && { filters: filtersSchema(offer.branches) }),
    ...(groupBy && {
      groupBy: partOf(
        'The columns to group by, outermost first. null: as they are. []: no groups.',
        oneOf(groupBy),
      ),
    }),
    ...(shownColumns && {
      shownColumns: partOf(shownDescription(offer.alwaysShown), oneOf(shownColumns)),
    }),
    cannot: {
      type: ['string', 'null'],
      description:
        'What was asked and cannot be said here, in the language of the question. Else null.',
    },
  });
}

/** What holds for all, and what each column is. */
function rootDescription({ columns, hints }: StateOffer): string {
  if (columns.length === 0) {
    return RULES;
  }
  const names = columns.map(({ id, header, type, headerDescription }) => {
    const more = [headerDescription, ownValue(hints, id)].filter((text) => !!text);
    const about = [
      JSON.stringify(header),
      type ?? 'text',
      ...more.map((text) => JSON.stringify(text)),
    ];
    return `${id} (${about.join(', ')})`;
  });
  return `${RULES} Columns: ${names.join('; ')}.`;
}

function sortSchema(columnIds: readonly string[], maxSortKeys: number): JsonSchema {
  const most = Number.isFinite(maxSortKeys) ? ` At most ${maxSortKeys}.` : '';
  return partOf(
    `The whole sort, first key first.${most} null: as it is. []: no sort.`,
    objectOf(undefined, {
      columnId: oneOf(columnIds),
      direction: oneOf(Object.keys(DIRECTIONS)),
    }),
  );
}

function filtersSchema(branches: readonly FilterBranch[]): JsonSchema {
  return partOf(
    'All the filters, one for each column; a row passes all. null: as they are. []: no filter at all.',
    { anyOf: branches.map(branchSchema) },
  );
}

function branchSchema({
  description,
  columnIds,
  operators,
  fields,
  keys,
}: FilterBranch): JsonSchema {
  const values = Object.entries(fields).map(([name, kind]) => [name, fieldSchema(kind, keys)]);
  return objectOf(description, {
    columnId: oneOf(columnIds),
    operator: oneOf(operators),
    ...Object.fromEntries(values),
  });
}

function fieldSchema(kind: FieldKind, keys: readonly string[]): JsonSchema {
  switch (kind) {
    case 'number':
      return { type: 'number' };
    case 'day':
      return { type: 'string' };
    case 'flag':
      return { type: 'boolean' };
    case 'texts':
      return { type: 'array', items: { type: 'string' } };
    case 'keys':
      return { type: 'array', items: oneOf(keys) };
  }
}

function shownDescription(alwaysShown: string | undefined): string {
  const always = alwaysShown === undefined ? '' : ` Always shown: ${alwaysShown}.`;
  return `Of the columns that can be hidden, those to show. null: as they are.${always}`;
}

/** A part: a list, or `null` to leave it as it is. */
function partOf(description: string, items: JsonSchema): JsonSchema {
  return { type: ['array', 'null'], description, items };
}

/** With a list of its own: an app can change its schema, and `read` keeps to the columns. */
function oneOf(names: readonly string[]): JsonSchema {
  return { type: 'string', enum: [...names] };
}

/** An object with all its properties and no other: some services refuse anything else. */
function objectOf(description: string | undefined, properties: JsonSchema): JsonSchema {
  return {
    type: 'object',
    ...(description && { description }),
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}
