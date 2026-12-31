import type { PivotPort } from '../../core/contracts/pivot-port';

/** What all the ids of the made columns begin with (#888, D5). */
const MADE_ID = 'pivot:';

/** What a developer should change for the pivot to be right (#888, D2 and D5; #889, D3). */
export function pivotProblems(
  port: Pick<PivotPort, 'pivot' | 'isWanted' | 'columns'>,
): readonly string[] {
  const problems = [...port.columns().keys()]
    .filter((id) => id.startsWith(MADE_ID))
    .map((id) => `the column "${id}" has an id kept for the columns of a pivot.`);
  return port.pivot() !== null && !port.isWanted()
    ? [
        '"pivot" needs "wjGridRemotePivot" with "remote", and does nothing with "parentId".',
        ...problems,
      ]
    : problems;
}
