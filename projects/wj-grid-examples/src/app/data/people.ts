/** Somebody of an invented workplace. */
export interface Person {
  readonly id: number;
  readonly name: string;
  readonly role: string;
  /** A day, as `YYYY-MM-DD`. */
  readonly hired: string;
  /** Each week, by contract. */
  readonly hours: number;
}

/** The hours of a week from which somebody works full time. */
export const FULL_TIME_HOURS = 36;

export const PEOPLE: readonly Person[] = [
  { id: 1, name: 'Amara Osei', role: 'Lead', hired: '2017-03-06', hours: 38 },
  { id: 2, name: 'Bruno Keller', role: 'Operator', hired: '2021-09-13', hours: 40 },
  { id: 3, name: 'Chloé Martin', role: 'Operator', hired: '2019-01-21', hours: 24 },
  { id: 4, name: 'Dario Fontana', role: 'Trainee', hired: '2026-02-02', hours: 36 },
  { id: 5, name: 'Élodie Bernard', role: 'Lead', hired: '2015-11-16', hours: 40 },
  { id: 6, name: 'Farid Nassar', role: 'Operator', hired: '2022-05-09', hours: 32 },
  { id: 7, name: 'Greta Lindqvist', role: 'Trainee', hired: '2026-06-15', hours: 36 },
  { id: 8, name: 'Hugo Almeida', role: 'Operator', hired: '2018-08-27', hours: 40 },
];
