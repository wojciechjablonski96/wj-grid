import { onTestFinished, vi } from 'vitest';

/**
 * Records from now on, in this test, who follows a pointer on the document. What it returns says
 * whether some press did, and none does any more.
 */
export function watchPointerFollowers(): () => boolean {
  const listen = vi.spyOn(document, 'addEventListener');
  onTestFinished(() => listen.mockRestore());
  return () => {
    const signals = listen.mock.calls
      .filter(([type]) => type === 'pointermove')
      .map(([, , options]) => (options as AddEventListenerOptions).signal);
    return signals.length > 0 && signals.every((signal) => signal?.aborted);
  };
}
