/** A turn of work in an invented company. */
export interface Shift {
  readonly id: number;
  readonly unit: string;
  readonly role: string;
  readonly name: string;
  readonly hours: number;
}

/** By unit, then by role. */
export const SHIFTS: readonly Shift[] = [
  { id: 1, unit: 'Counter', role: 'Lead', name: 'Amara Osei', hours: 8 },
  { id: 2, unit: 'Counter', role: 'Operator', name: 'Bruno Keller', hours: 8 },
  { id: 3, unit: 'Counter', role: 'Operator', name: 'Chloé Martin', hours: 4 },
  { id: 4, unit: 'Storage', role: 'Operator', name: 'Farid Nassar', hours: 8 },
  { id: 5, unit: 'Storage', role: 'Operator', name: 'Hugo Almeida', hours: 6 },
  { id: 6, unit: 'Storage', role: 'Trainee', name: 'Dario Fontana', hours: 6 },
];
