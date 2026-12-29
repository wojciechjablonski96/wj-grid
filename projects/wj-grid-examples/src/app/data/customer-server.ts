export interface Customer {
  readonly id: number;
  readonly name: string;
}

const ANSWER_AFTER = 400;
const AT_MOST = 20;

const NAMES = ['Alder', 'Birch', 'Cedar', 'Elm', 'Hazel', 'Linden', 'Maple'];
const TRADES = ['Bakery', 'Clinic', 'Hotel', 'Library', 'School', 'Theatre'];
const CUSTOMERS: readonly Customer[] = NAMES.flatMap((name) =>
  TRADES.map((trade) => `${name} ${trade}`),
).map((name, index) => ({ id: index + 1, name }));

/** Stands for your server. It finds customers by a part of their name. */
export class CustomerServer {
  find(search: string, abortSignal: AbortSignal): Promise<readonly Customer[]> {
    const wanted = search.toLowerCase();
    const found = CUSTOMERS.filter(({ name }) => name.toLowerCase().includes(wanted));
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(found.slice(0, AT_MOST)), ANSWER_AFTER);
      abortSignal.addEventListener('abort', () => clearTimeout(timer));
    });
  }

  /** What a server sends along with rows that have only the ids. */
  withIds(ids: readonly number[]): readonly Customer[] {
    return CUSTOMERS.filter(({ id }) => ids.includes(id));
  }
}
