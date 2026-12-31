/** As many digits as a number of a computer has exactly: `0.1 + 0.2` is `0.3` with them. */
export const EXACT_DIGITS = 15;
/** Two numbers further apart than this, by their size, differ in those digits. */
const NEAR = 1e-14;
/** More decimals, or zeros, than any number has here. */
const MOST_PLACES = 300;

/** A number without the digits that only its calculation has. */
function exactly(value: number): number {
  return Number(value.toPrecision(EXACT_DIGITS));
}

export function isSameNumber(a: number, b: number): boolean {
  const isNear = Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * NEAR;
  return a === b || (isNear && exactly(a) === exactly(b));
}

/** A half goes away from zero; a negative number of decimals rounds to tens and hundreds. */
export function round(value: number, decimals: number): number {
  const places = Math.trunc(decimals);
  const power = 10 ** Math.min(Math.abs(places), MOST_PLACES);
  const scaled = places < 0 ? value / power : value * power;
  if (!Number.isFinite(scaled) || Number.isInteger(scaled)) {
    // Nothing to round, and the exact digits would lose those of a large number.
    return value;
  }
  const whole = Math.sign(value) * Math.round(Math.abs(exactly(scaled)));
  return places < 0 ? whole * power : whole / power;
}
