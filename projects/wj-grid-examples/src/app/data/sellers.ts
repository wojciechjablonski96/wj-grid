/** Somebody who sells for an invented company, and how the quarter goes. */
export interface Seller {
  readonly id: number;
  readonly name: string;
  readonly team: string;
  /** In euro. */
  readonly sold: number;
  /** What was sold of what was planned, in whole percents. It may be over 100. */
  readonly reached: number;
  readonly target: Target;
  /** A day, as `YYYY-MM-DD`. */
  readonly lastSale: string;
}

export type Target = 'Ahead' | 'On track' | 'Behind';

/** How somebody does, by the percents reached. */
export function targetOf(reached: number): Target {
  if (reached >= 100) {
    return 'Ahead';
  }
  return reached < 70 ? 'Behind' : 'On track';
}

const STATES: Record<Target, 'good' | 'bad' | null> = {
  Ahead: 'good',
  'On track': null,
  Behind: 'bad',
};

/** Whether that is good or bad, for its colour. */
export const stateOf = (target: Target): 'good' | 'bad' | null => STATES[target];

/** The first letter of each part of a name. */
export const initialsOf = (name: string): string =>
  name
    .split(' ')
    .map(([letter]) => letter)
    .join('');

type Line = readonly [name: string, team: string, sold: number, planned: number, lastSale: string];

const LINES: readonly Line[] = [
  ['Ada Rossi', 'North', 48200, 43000, '2026-03-27'],
  ['Björn Dahl', 'North', 31650, 40000, '2026-03-24'],
  ['Carla Mendes', 'North', 22400, 38000, '2026-02-18'],
  ['Deniz Aydin', 'North', 39900, 42000, '2026-03-30'],
  ['Emil Novak', 'North', 27300, 36000, '2026-03-11'],
  ['Fatima Zahra', 'North', 51750, 45000, '2026-03-31'],
  ['Gabriel Costa', 'South', 18900, 35000, '2026-01-29'],
  ['Hanna Vogel', 'South', 44100, 44100, '2026-03-26'],
  ['Ivo Petrov', 'South', 36480, 41000, '2026-03-19'],
  ['Jana Kovář', 'South', 29200, 34000, '2026-03-20'],
  ['Kofi Mensah', 'South', 47600, 42500, '2026-03-30'],
  ['Lena Fischer', 'South', 25100, 39000, '2026-02-25'],
  ['Marco Ricci', 'East', 33750, 37500, '2026-03-17'],
  ['Nadia Haddad', 'East', 56300, 47000, '2026-03-31'],
  ['Oskar Lind', 'East', 21900, 30000, '2026-03-05'],
  ['Paula Ortega', 'East', 40250, 39000, '2026-03-28'],
  ['Quentin Roux', 'East', 16800, 32000, '2026-02-06'],
  ['Rania Saleh', 'East', 35600, 38500, '2026-03-23'],
  ['Stefan Bauer', 'West', 42800, 40000, '2026-03-29'],
  ['Tomoko Abe', 'West', 38150, 43500, '2026-03-18'],
  ['Uma Patel', 'West', 53900, 46000, '2026-03-31'],
  ['Viktor Hansen', 'West', 23700, 36500, '2026-02-13'],
  ['Wanda Nowak', 'West', 30400, 33000, '2026-03-12'],
  ['Yusuf Demir', 'West', 28650, 37000, '2026-03-16'],
];

export const SELLERS: readonly Seller[] = LINES.map(
  ([name, team, sold, planned, lastSale], index) => {
    const reached = Math.round((sold / planned) * 100);
    return { id: index + 1, name, team, sold, reached, target: targetOf(reached), lastSale };
  },
);
