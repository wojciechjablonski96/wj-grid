/** Starts to load something, and returns the call that gives it up. */
export type Loading<V> = (handler: {
  next(value: V): void;
  error(reason: unknown): void;
}) => () => void;

/** What happens to two answers that are of use only together. */
export interface BothHandler<A, B> {
  next(first: A, second: B): void;
  error(reason: unknown): void;
}

/**
 * Loads two things at the same time and hands them on when both are there. When one fails the other
 * is given up, and the failure is handed on once; when the first fails at once, the second is not
 * asked for. Returns the call that gives up both.
 */
export function loadBoth<A, B>(
  loadFirst: Loading<A>,
  loadSecond: Loading<B>,
  handler: BothHandler<A, B>,
): () => void {
  const underWay: (() => void)[] = [];
  let first: { readonly value: A } | undefined;
  let second: { readonly value: B } | undefined;
  let hasFailed = false;
  const giveUp = (): void => underWay.forEach((giveUpOne) => giveUpOne());
  const error = (reason: unknown): void => {
    hasFailed = true;
    giveUp();
    handler.error(reason);
  };
  const goOn = (): void => {
    if (first && second) {
      handler.next(first.value, second.value);
    }
  };
  const nextFirst = (value: A): void => {
    first = { value };
    goOn();
  };
  const nextSecond = (value: B): void => {
    second = { value };
    goOn();
  };
  underWay.push(loadFirst({ next: nextFirst, error }));
  if (!hasFailed) {
    underWay.push(loadSecond({ next: nextSecond, error }));
  }
  return giveUp;
}
