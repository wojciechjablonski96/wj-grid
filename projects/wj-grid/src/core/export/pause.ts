/** How long the page may wait for us, in ms: more would be seen. */
const LONGEST_TASK = 50;

/** Lets the page do its own work while ours takes long (#893, D13). */
export class Pause {
  private last = performance.now();

  /** To wait for between two steps: nothing, until our task has been long enough. */
  ifDue(): Promise<void> | undefined {
    if (performance.now() - this.last < LONGEST_TASK) {
      return undefined;
    }
    return nextTask().then(() => {
      this.last = performance.now();
    });
  }
}

/** By a message: a timer waits a second in a tab that is not in front. */
function nextTask(): Promise<void> {
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve) => {
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(undefined);
  });
}
