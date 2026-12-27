export type Day = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri';

export const DAYS: readonly Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

/** What somebody does each day of a week: hours, or a leave that starts there. */
export interface Plan {
  readonly id: number;
  readonly name: string;
  readonly days: Readonly<Partial<Record<Day, number | 'Leave'>>>;
  /** The days of the leave after its first. */
  readonly restOfLeave: readonly Day[];
}

export const PLANS: readonly Plan[] = [
  { id: 1, name: 'Amara', days: { Mon: 8, Tue: 8, Wed: 8, Thu: 8, Fri: 6 }, restOfLeave: [] },
  { id: 2, name: 'Bruno', days: { Mon: 8, Tue: 'Leave' }, restOfLeave: ['Wed', 'Thu'] },
  { id: 3, name: 'Chloé', days: { Mon: 8, Wed: 8, Fri: 8 }, restOfLeave: [] },
  { id: 4, name: 'Dario', days: { Mon: 'Leave', Wed: 8, Thu: 8, Fri: 6 }, restOfLeave: ['Tue'] },
];
