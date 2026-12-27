/** Something to do. */
export interface Task {
  readonly id: number;
  readonly title: string;
  readonly minutes: number;
  readonly note: string;
}

export const TASKS: readonly Task[] = [
  { id: 1, title: 'Open the store', minutes: 15, note: 'The alarm code is with the lead.' },
  { id: 2, title: 'Count the till', minutes: 20, note: '' },
  {
    id: 3,
    title: 'Check the deliveries',
    minutes: 45,
    note: 'Compare each box with its list. Put what is missing on the board, with the number of the order, before the driver leaves.',
  },
  { id: 4, title: 'Fill the shelves', minutes: 90, note: 'Oldest dates in front.' },
  { id: 5, title: 'Clean the counter', minutes: 10, note: '' },
];
