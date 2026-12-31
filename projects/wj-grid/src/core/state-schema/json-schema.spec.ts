import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { ORDER_COLUMNS, STATUSES, orderSchema } from './orders.testing';
import { wjGridStateSchema } from './state-schema';

/** The example of the design. */
const FULL_SCHEMA = {
  type: 'object',
  description:
    'What to change in a table. Text is compared as people see it, whatever its case and accents; numbers and dates as they are stored. Days are written YYYY-MM-DD. Columns: customer ("Customer", text); status ("Status", text).',
  properties: {
    sort: {
      type: ['array', 'null'],
      description: 'The whole sort, first key first. null: as it is. []: no sort.',
      items: {
        type: 'object',
        properties: {
          columnId: { type: 'string', enum: ['customer'] },
          direction: { type: 'string', enum: ['ascending', 'descending'] },
        },
        required: ['columnId', 'direction'],
        additionalProperties: false,
      },
    },
    filters: {
      type: ['array', 'null'],
      description:
        'All the filters, one for each column; a row passes all. null: as they are. []: no filter at all.',
      items: {
        anyOf: [
          {
            type: 'object',
            description:
              'Text that has any of the values; none of them for notContains and notEquals.',
            properties: {
              columnId: { type: 'string', enum: ['customer'] },
              operator: {
                type: 'string',
                enum: ['contains', 'notContains', 'startsWith', 'endsWith', 'equals', 'notEquals'],
              },
              values: { type: 'array', items: { type: 'string' } },
            },
            required: ['columnId', 'operator', 'values'],
            additionalProperties: false,
          },
          {
            type: 'object',
            description: 'One of these values: open ("Open"), late ("Late").',
            properties: {
              columnId: { type: 'string', enum: ['status'] },
              operator: { type: 'string', enum: ['oneOf'] },
              values: { type: 'array', items: { type: 'string', enum: ['open', 'late'] } },
            },
            required: ['columnId', 'operator', 'values'],
            additionalProperties: false,
          },
          {
            type: 'object',
            description: 'Whether there is a value.',
            properties: {
              columnId: { type: 'string', enum: ['customer', 'status'] },
              operator: { type: 'string', enum: ['blank', 'notBlank'] },
            },
            required: ['columnId', 'operator'],
            additionalProperties: false,
          },
        ],
      },
    },
    groupBy: {
      type: ['array', 'null'],
      description: 'The columns to group by, outermost first. null: as they are. []: no groups.',
      items: { type: 'string', enum: ['customer'] },
    },
    shownColumns: {
      type: ['array', 'null'],
      description:
        'Of the columns that can be hidden, those to show. null: as they are. Always shown: customer.',
      items: { type: 'string', enum: ['status'] },
    },
    cannot: {
      type: ['string', 'null'],
      description:
        'What was asked and cannot be said here, in the language of the question. Else null.',
    },
  },
  required: ['sort', 'filters', 'groupBy', 'shownColumns', 'cannot'],
  additionalProperties: false,
};

type Json = Record<string, unknown>;

const INTL = { texts: () => WJ_GRID_EN.texts, locale: () => WJ_GRID_EN.locale };

/** All the objects of a schema, at any depth. */
function nodesOf(node: unknown): Json[] {
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  const below = Object.values(node).flatMap(nodesOf);
  return Array.isArray(node) ? below : [node as Json, ...below];
}

/** The schemas among them: those with a type or a union, not a list of properties. */
function schemasOf(schema: unknown): Json[] {
  return nodesOf(schema).filter((node) => 'anyOf' in node || isTypeName(node['type']));
}

function isTypeName(type: unknown): boolean {
  return typeof type === 'string' || Array.isArray(type);
}

function propertiesOf(schema: Json): Json {
  return schema['properties'] as Json;
}

function branchesOf(schema: Json): Json[] {
  const filters = propertiesOf(schema)['filters'] as { items: { anyOf: Json[] } };
  return filters.items.anyOf;
}

/** The operators of each branch of `filters`, by the columns that have it. */
function operatorsByColumns(schema: Json): Record<string, string> {
  return Object.fromEntries(
    branchesOf(schema).map((branch) => {
      const { columnId, operator } = propertiesOf(branch) as Record<string, { enum: string[] }>;
      return [`${columnId.enum.join()}: ${operator.enum.join()}`, fieldsOf(branch)];
    }),
  );
}

function fieldsOf(branch: Json): string {
  return (branch['required'] as string[]).slice(2).join();
}

/** Every list of allowed names in a schema, at any depth. */
function enumsOf(schema: unknown): readonly string[][] {
  if (typeof schema !== 'object' || schema === null) {
    return [];
  }
  return Object.entries(schema).flatMap(([name, value]) =>
    name === 'enum' ? [value as string[]] : enumsOf(value),
  );
}

describe('the JSON schema of the state (#894, D6)', () => {
  it('is that of the design', () => {
    const columns: WjGridColumnBase<object>[] = [
      { id: 'customer', header: 'Customer', sortable: true, filterable: true, groupable: true },
      { id: 'status', header: 'Status', filterable: true, hideable: true },
    ];
    const schema = wjGridStateSchema(columns, INTL, { values: { status: STATUSES.slice(0, 2) } });
    expect(schema.jsonSchema).toEqual(FULL_SCHEMA);
  });

  it('has only what every schema service takes', () => {
    const allowed = [
      'type',
      'description',
      'properties',
      'required',
      'additionalProperties',
      'items',
      'enum',
      'anyOf',
    ];
    const schemas = schemasOf(orderSchema().jsonSchema);
    expect(new Set(schemas.flatMap((schema) => Object.keys(schema)))).toEqual(new Set(allowed));
    for (const schema of schemas.filter((each) => each['type'] === 'object')) {
      expect(schema['additionalProperties']).toBe(false);
      expect(schema['required']).toEqual(Object.keys(propertiesOf(schema)));
    }
    for (const schema of schemas.filter((each) => 'anyOf' in each)) {
      expect(Object.keys(schema)).toEqual(['anyOf']);
    }
  });

  it('stays under the limits of the services', () => {
    const schemas = schemasOf(orderSchema().jsonSchema);
    const unions = schemas.filter((each) => 'anyOf' in each || Array.isArray(each['type']));
    const properties = schemas.flatMap((each) => Object.keys(propertiesOf(each) ?? {}));
    expect(unions).toHaveLength(6);
    expect(properties).toHaveLength(32);
  });

  it('has one branch for each way to filter (D5)', () => {
    expect(operatorsByColumns(orderSchema().jsonSchema)).toEqual({
      'customer: contains,notContains,startsWith,endsWith,equals,notEquals': 'values',
      'total: equals,notEquals,lessThan,atMost,greaterThan,atLeast': 'value',
      'total: between': 'value,to',
      'placed: equals,notEquals,lessThan,atMost,greaterThan,atLeast': 'value',
      'placed: between': 'value,to',
      'paid: is': 'value',
      'status: oneOf': 'values',
      'customer,status,total,placed,paid: blank,notBlank': '',
    });
  });

  it('offers a column for what a person can do with it (D2)', () => {
    const { properties } = orderSchema().jsonSchema as { properties: Record<string, Json> };
    const ids = (part: string): unknown => (properties[part]['items'] as Json)['enum'];
    const sortItem = properties['sort']['items'] as { properties: { columnId: Json } };
    expect(sortItem.properties.columnId['enum']).toEqual(['customer', 'status', 'total', 'placed']);
    expect(ids('groupBy')).toEqual(['customer', 'status']);
    expect(ids('shownColumns')).toEqual(['status', 'total', 'placed', 'paid']);
  });

  it('is without a part that has no column, or that is not in `parts`', () => {
    const partsOf = (schema: Json): string[] => Object.keys(propertiesOf(schema));
    expect(partsOf(wjGridStateSchema([{ id: 'a', header: 'A' }], INTL).jsonSchema)).toEqual([
      'cannot',
    ]);
    expect(partsOf(orderSchema({ parts: ['filters', 'sort'] }).jsonSchema)).toEqual([
      'sort',
      'filters',
      'cannot',
    ]);
  });

  it('never names a column of `without` (D3)', () => {
    const schema = orderSchema({
      without: ['customer', 'status'],
      hints: { customer: 'A person', status: 'A state' },
    });
    expect(JSON.stringify(schema.jsonSchema)).not.toMatch(/customer|status|person|state|Open/i);
  });

  it('leaves out blank among the values, and a list that is empty or of no use', () => {
    const blank = { key: null, label: 'None' };
    const withBlank = orderSchema({ values: { status: [blank, ...STATUSES, STATUSES[0]] } });
    expect(withBlank.jsonSchema).toEqual(orderSchema().jsonSchema);
    const useless = { status: [blank], internal: STATUSES, gone: STATUSES };
    expect(orderSchema({ values: useless }).jsonSchema).toEqual(
      orderSchema({ values: {} }).jsonSchema,
    );
  });

  it('says what a column is: its description, its hint, the most sort keys', () => {
    const columns = [{ ...ORDER_COLUMNS[3], headerDescription: 'Net of "VAT"' }];
    const schema = wjGridStateSchema(columns, INTL, { hints: { total: 'Euro' }, maxSortKeys: 1 });
    expect(schema.jsonSchema['description']).toContain(
      'Columns: total ("Total", number, "Net of \\"VAT\\"", "Euro").',
    );
    const sort = propertiesOf(schema.jsonSchema)['sort'] as Json;
    expect(sort['description']).toBe(
      'The whole sort, first key first. At most 1. null: as it is. []: no sort.',
    );
  });

  it('is data of the app, which can change it without changing another', () => {
    const before = JSON.stringify(orderSchema().jsonSchema);
    const changed = orderSchema();
    for (const list of enumsOf(changed.jsonSchema)) {
      list.push('zzz');
    }
    expect(JSON.stringify(orderSchema().jsonSchema)).toBe(before);
    const answer = { sort: [{ columnId: 'zzz', direction: 'ascending' }] };
    expect(changed.read(answer, {}).problems).toHaveLength(1);
  });

  it('has no branch but blank for a boolean with keys of its own', () => {
    const paid = { id: 'paid', header: 'Paid', type: 'boolean', filterable: true } as const;
    const schema = wjGridStateSchema([{ ...paid, valueKey: () => 'x' }], INTL);
    expect(operatorsByColumns(schema.jsonSchema)).toEqual({ 'paid: blank,notBlank': '' });
  });
});
