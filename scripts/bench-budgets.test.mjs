import assert from 'node:assert/strict';
import { test } from 'node:test';

import { budgetMistakes } from './bench-budgets.mjs';

const KEYS = ['sort', 'scroll'];
const RIGHT = { sort: { bar: 300, budget: 230 }, scroll: { bar: 8, budget: null } };

const mistakesOf = (measurements) => budgetMistakes({ measurements }, KEYS);

test('a budget is a number, or null for a measurement that is only reported', () => {
  assert.deepEqual(mistakesOf(RIGHT), []);
});

test('a measurement that is missing or that nobody takes is a mistake', () => {
  const { sort } = RIGHT;

  assert.deepEqual(mistakesOf({ sort, scrol: sort }), [
    'scroll: missing',
    'scrol: not a measurement',
  ]);
  assert.deepEqual(budgetMistakes({}, KEYS), ['sort: missing', 'scroll: missing']);
});

test('a budget that is missing, misspelt or not a number is a mistake (#753)', () => {
  const mistake = ['sort: "budget" is neither a number above 0 nor null'];

  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { bar: 300 } }), mistake);
  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { bar: 300, budgt: 230 } }), mistake);
  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { bar: 300, budget: '230' } }), mistake);
  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { bar: 300, budget: 0 } }), mistake);
});

test('a bar that is missing or not above 0 is a mistake', () => {
  const mistake = ['sort: "bar" is not a number above 0'];

  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { budget: 230 } }), mistake);
  assert.deepEqual(mistakesOf({ ...RIGHT, sort: { bar: -1, budget: 230 } }), mistake);
});
