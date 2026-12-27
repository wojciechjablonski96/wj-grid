import type { WjGridSubscribable } from '../model/wj-grid-remote';

/** What happens to one answer. */
export interface AnswerHandler<V> {
  next(value: V): void;
  error(failure: unknown): void;
  /** An end without a value, for those to whom that is an answer too; else it is a failure. */
  end?(): void;
}

/**
 * Calls `load` and hands on its first answer or failure, once; an answer that `next` cannot take in
 * is a failure too. Returns the call that gives it up: the signal is aborted, and nothing is handed
 * on any more.
 */
export function loadOnce<V>(
  load: (abortSignal: AbortSignal) => PromiseLike<V> | WjGridSubscribable<V>,
  handler: AnswerHandler<V>,
): () => void {
  const controller = new AbortController();
  let isOver = false;
  let unsubscribe = (): void => undefined;
  const settle = (act: () => void): void => {
    if (!isOver) {
      isOver = true;
      act();
      unsubscribe();
    }
  };
  const next = (value: V): void =>
    settle(() => {
      try {
        handler.next(value);
      } catch (failure) {
        handler.error(failure);
      }
    });
  const error = (failure: unknown): void => settle(() => handler.error(failure));
  const complete = (): void =>
    handler.end
      ? settle(() => handler.end?.())
      : error(new Error('`load` ended without an answer'));
  try {
    const answer = load(controller.signal);
    if ('subscribe' in answer) {
      const subscription = answer.subscribe({ next, error, complete });
      unsubscribe = () => subscription.unsubscribe();
      if (isOver) {
        // It answered at once, before there was something to unsubscribe from.
        unsubscribe();
      }
    } else {
      answer.then(next, error);
    }
  } catch (failure) {
    error(failure);
  }
  return () => settle(() => controller.abort());
}
