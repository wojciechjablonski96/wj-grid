/** The hours somebody works in a week, day by day. */
export interface Week {
  readonly id: number;
  readonly name: string;
  readonly role: string;
  readonly monday: number;
  readonly tuesday: number;
  readonly wednesday: number;
  readonly thursday: number;
  readonly friday: number;
}

type Days = readonly [number, number, number, number, number];

const week = (id: number, name: string, role: string, days: Days): Week => {
  const [monday, tuesday, wednesday, thursday, friday] = days;
  return { id, name, role, monday, tuesday, wednesday, thursday, friday };
};

export const WEEKS: readonly Week[] = [
  week(1, 'Amara Osei', 'Lead', [8, 8, 8, 8, 6]),
  week(2, 'Bruno Keller', 'Operator', [8, 8, 8, 8, 8]),
  week(3, 'Chloé Martin', 'Operator', [8, 0, 8, 0, 8]),
  week(4, 'Dario Fontana', 'Trainee', [6, 8, 8, 8, 6]),
  week(5, 'Élodie Bernard', 'Lead', [8, 8, 8, 8, 8]),
  week(6, 'Farid Nassar', 'Operator', [8, 8, 0, 8, 8]),
];

export const hoursOf = (row: Week): number =>
  row.monday + row.tuesday + row.wednesday + row.thursday + row.friday;
