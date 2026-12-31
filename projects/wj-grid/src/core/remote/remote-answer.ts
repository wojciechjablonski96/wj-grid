import { isDevMode } from '@angular/core';
import { isPlainObject } from '../logic/plain-object';

/* What the functions of an app answer, which may be anything a server sent. */

/** Whether the app's function answered as its type says. */
export function hasList(answer: unknown, name: string): boolean {
  return isPlainObject(answer) && Array.isArray(answer[name]);
}

/** A count of the server when it is one; many servers say `null` for "not known". */
export function knownCount(count: unknown, load: string, name: string): number | undefined {
  if (typeof count === 'number' && Number.isInteger(count) && count >= 0) {
    return count;
  }
  if (isDevMode() && count !== undefined && count !== null) {
    console.warn(
      `wj-grid: \`${load}\` answered with the \`${name}\` "${count}", not a count; ignored.`,
    );
  }
  return undefined;
}
