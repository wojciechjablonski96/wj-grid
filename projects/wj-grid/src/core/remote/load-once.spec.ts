import type { WjGridSubscribable } from '../model/wj-grid-remote';
import { loadOnce } from './load-once';

describe('loadOnce', () => {
  const handler = { next: vi.fn(), error: vi.fn() };
  const unsubscribe = vi.fn();

  beforeEach(() => vi.clearAllMocks());

  it('takes the first value of something to subscribe to, then leaves it', () => {
    let emit: (value: string) => void = () => undefined;
    const answer: WjGridSubscribable<string> = {
      subscribe: (observer) => {
        emit = observer.next;
        return { unsubscribe };
      },
    };
    loadOnce(() => answer, handler);
    expect(unsubscribe).not.toHaveBeenCalled();
    emit('a');
    emit('b');
    expect(handler.next).toHaveBeenCalledExactlyOnceWith('a');
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('leaves what answers before it can be left', () => {
    const answer: WjGridSubscribable<string> = {
      subscribe: (observer) => {
        observer.next('a');
        return { unsubscribe };
      },
    };
    loadOnce(() => answer, handler);
    expect(handler.next).toHaveBeenCalledExactlyOnceWith('a');
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('takes an end without a value as a failure', () => {
    const answer: WjGridSubscribable<string> = {
      subscribe: (observer) => {
        observer.complete();
        return { unsubscribe };
      },
    };
    loadOnce(() => answer, handler);
    expect(handler.error).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
  });

  it('hands on an end without a value to those who take it', () => {
    const end = vi.fn();
    const answer: WjGridSubscribable<string> = {
      subscribe: (observer) => {
        observer.complete();
        observer.next('late');
        return { unsubscribe };
      },
    };
    loadOnce(() => answer, { ...handler, end });
    expect(end).toHaveBeenCalledOnce();
    expect(handler.next).not.toHaveBeenCalled();
    expect(handler.error).not.toHaveBeenCalled();
  });

  it('hands on a rejection and what the call throws', async () => {
    loadOnce(() => Promise.reject(new Error('late')), handler);
    await Promise.resolve();
    expect(handler.error).toHaveBeenLastCalledWith(new Error('late'));
    loadOnce(() => {
      throw new Error('at once');
    }, handler);
    expect(handler.error).toHaveBeenLastCalledWith(new Error('at once'));
  });

  it('hands on what the handler of an answer throws, and leaves the answer', async () => {
    const failure = new Error('cannot take it');
    const failing = {
      ...handler,
      next: (): void => {
        throw failure;
      },
    };
    loadOnce(() => Promise.resolve('a'), failing);
    await Promise.resolve();
    expect(handler.error).toHaveBeenCalledExactlyOnceWith(failure);
    const answer: WjGridSubscribable<string> = {
      subscribe: (observer) => {
        observer.next('a');
        return { unsubscribe };
      },
    };
    loadOnce(() => answer, failing);
    expect(handler.error).toHaveBeenCalledTimes(2);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('hands on nothing once given up, and says so to the call', async () => {
    let signal: AbortSignal | undefined;
    const giveUp = loadOnce((abortSignal) => {
      signal = abortSignal;
      return Promise.resolve('a');
    }, handler);
    giveUp();
    await Promise.resolve();
    expect(signal?.aborted).toBe(true);
    expect(handler.next).not.toHaveBeenCalled();
  });

  it('does not abort what has answered', async () => {
    let signal: AbortSignal | undefined;
    const giveUp = loadOnce((abortSignal) => {
      signal = abortSignal;
      return Promise.resolve('a');
    }, handler);
    await Promise.resolve();
    giveUp();
    expect(signal?.aborted).toBe(false);
  });
});
