import { type ExpressionValue, finite } from './expression-values';

/** What `SUM`, `AVERAGE`, `COUNT`, `MIN` and `MAX` need to know of many values of one kind (#887, D11). */
export class Gathering {
  private count = 0;
  private total = 0;
  private least: ExpressionValue = null;
  private most: ExpressionValue = null;

  static of(values: readonly ExpressionValue[]): Gathering {
    const gathering = new Gathering();
    values.forEach((value) => gathering.add(value));
    return gathering;
  }

  /** A blank is left out. */
  add(value: ExpressionValue): void {
    if (value === null) {
      return;
    }
    this.count++;
    this.total += typeof value === 'number' ? value : 0;
    this.compare(value, value);
  }

  /** Those of a range, which are gathered once for all that use it. */
  addAll({ count, total, least, most }: Gathering): void {
    this.count += count;
    this.total += total;
    if (least !== null && most !== null) {
      this.compare(least, most);
    }
  }

  /** How many are not blank. */
  counted(): number {
    return this.count;
  }

  sum(): ExpressionValue {
    return this.count === 0 ? null : finite(this.total);
  }

  average(): ExpressionValue {
    return this.count === 0 ? null : finite(this.total / this.count);
  }

  smallest(): ExpressionValue {
    return this.least;
  }

  largest(): ExpressionValue {
    return this.most;
  }

  private compare(least: NonNullable<ExpressionValue>, most: NonNullable<ExpressionValue>): void {
    if (this.least === null || least < this.least) {
      this.least = least;
    }
    if (this.most === null || most > this.most) {
      this.most = most;
    }
  }
}
