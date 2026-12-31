const ANSWER_AFTER = 600;

/** Answers after a while, or fails when the server is down then, unless nobody waits any more. */
export function slowAnswer<A>(
  answer: A,
  isDown: () => boolean,
  abortSignal: AbortSignal,
): Promise<A> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (isDown()) {
        reject(new Error('The server is down'));
      } else {
        resolve(answer);
      }
    }, ANSWER_AFTER);
    abortSignal.addEventListener('abort', () => clearTimeout(timer));
  });
}
