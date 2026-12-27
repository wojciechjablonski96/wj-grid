/** Shifts of people whose names are in Hebrew, Arabic and Latin letters. */
export interface RtlShift {
  readonly id: number;
  readonly name: string;
  readonly hours: string;
  readonly balance: number;
}

export const RTL_SHIFTS: readonly RtlShift[] = [
  { id: 1, name: 'נועה לוי', hours: '06:00 – 14:00', balance: 2 },
  { id: 2, name: 'سامر حداد', hours: '14:00 – 22:00', balance: -5 },
  { id: 3, name: 'Greta Lindqvist', hours: '22:00 – 06:00', balance: 0 },
  { id: 4, name: 'דניאל כהן', hours: '14:00 – 22:00', balance: -1.5 },
];
