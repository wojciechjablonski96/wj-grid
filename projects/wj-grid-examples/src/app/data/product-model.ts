/**
 * Stands in for a language model and the service of the app that asks it: the answers are written by
 * hand. A real model makes them from the question, the JSON schema and the state of now.
 */
const ANSWERS: Readonly<Record<string, object>> = {
  'Lights, the cheapest first': {
    sort: [{ columnId: 'price', direction: 'ascending' }],
    filters: [{ columnId: 'category', operator: 'oneOf', values: ['Light'] }],
    groupBy: [],
  },
  'What is nearly sold out, by kind?': {
    filters: [{ columnId: 'stock', operator: 'lessThan', value: 5 }],
    groupBy: ['category'],
  },
  'Is there anything over €500?': {
    filters: [{ columnId: 'price', operator: 'greaterThan', value: 500 }],
    groupBy: [],
  },
  'The newest, with their reviews': {
    sort: [{ columnId: 'added', direction: 'descending' }],
    filters: [],
    groupBy: [],
    cannot: 'The table has no reviews.',
  },
  // A model can be wrong: no column has this id, so nothing of the answer is used.
  'Sort them by colour': {
    sort: [{ columnId: 'colour', direction: 'ascending' }],
    filters: [],
  },
};

export const QUESTIONS: readonly string[] = Object.keys(ANSWERS);

/** What a service gets: the question, what an answer can be, and what the table shows now. */
export interface ProductQuestion {
  readonly question: string;
  readonly schema: object;
  readonly now: object;
}

/** The answer as a service gives it, JSON in a text. */
export function askProductModel({ question }: ProductQuestion): Promise<string> {
  return Promise.resolve(JSON.stringify(ANSWERS[question]));
}
