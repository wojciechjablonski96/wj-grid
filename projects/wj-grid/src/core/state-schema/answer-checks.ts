import { isPlainObject } from '../logic/plain-object';

/**
 * Checks the values of an answer, and keeps what is wrong with its place (#894, D8). Each check
 * gives the value, or `undefined` once it has said why not.
 */
export class AnswerChecks {
  /** What is wrong, in the order it was found. */
  readonly problems: string[] = [];

  report(place: string, problem: string): void {
    this.problems.push(`${place}: ${problem}`);
  }

  object(value: unknown, place: string): Readonly<Record<string, unknown>> | undefined {
    return isPlainObject(value) ? value : this.wrongType(value, place, 'an object');
  }

  list(value: unknown, place: string): readonly unknown[] | undefined {
    return Array.isArray(value) ? value : this.wrongType(value, place, 'a list');
  }

  text(value: unknown, place: string): string | undefined {
    return typeof value === 'string' ? value : this.wrongType(value, place, 'a text');
  }

  number(value: unknown, place: string): number | undefined {
    return typeof value === 'number' && Number.isFinite(value)
      ? value
      : this.wrongType(value, place, 'a number');
  }

  flag(value: unknown, place: string): boolean | undefined {
    return typeof value === 'boolean' ? value : this.wrongType(value, place, 'true or false');
  }

  /**
   * One of the names, as it is written there: a model can give a name back with other capitals,
   * which is taken where it can only be one.
   */
  name(value: unknown, names: readonly string[], place: string): string | undefined {
    const text = this.text(value, place);
    if (text === undefined || names.includes(text)) {
      return text;
    }
    const alike = names.filter((name) => name.toLowerCase() === text.toLowerCase());
    if (alike.length === 1) {
      return alike[0];
    }
    this.report(place, `no ${JSON.stringify(text)} here; one of ${names.join(', ')}.`);
    return undefined;
  }

  /** Reports the properties of an item that the schema does not have. */
  noOthers(item: Readonly<Record<string, unknown>>, names: readonly string[], place: string): void {
    for (const name of Object.keys(item).filter((key) => !names.includes(key))) {
      this.report(`${place}.${name}`, 'not in the schema.');
    }
  }

  private wrongType(value: unknown, place: string, expected: string): undefined {
    this.report(place, value === undefined ? 'missing.' : `expected ${expected}.`);
  }
}
