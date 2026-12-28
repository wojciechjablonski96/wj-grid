// What is wrong with projects/wj-grid-bench/budgets.json (#271, D6), for scripts/bench-grid.mjs.

const isLimit = (value) => Number.isFinite(value) && value > 0;

/**
 * One line per mistake, none when the file is right: a measurement missing or not of `keys`, a bar
 * that is not a number of milliseconds, a budget that is neither that nor `null`. Without this a
 * misspelt `budget` would be `undefined`, which no value is above: the measurement would pass.
 */
export function budgetMistakes(budgets, keys) {
  const measurements = budgets?.measurements ?? {};
  const missing = keys.filter((key) => !Object.hasOwn(measurements, key));
  const unknown = Object.keys(measurements).filter((key) => !keys.includes(key));
  return [
    ...missing.map((key) => `${key}: missing`),
    ...unknown.map((key) => `${key}: not a measurement`),
    ...Object.entries(measurements).flatMap(([key, limits]) => limitMistakes(key, limits)),
  ];
}

function limitMistakes(key, limits) {
  const mistakes = [];
  if (!isLimit(limits?.bar)) {
    mistakes.push(`${key}: "bar" is not a number above 0`);
  }
  if (limits?.budget !== null && !isLimit(limits?.budget)) {
    mistakes.push(`${key}: "budget" is neither a number above 0 nor null`);
  }
  return mistakes;
}
