import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { WjGridSortKey } from '../../../../projects/wj-grid/src/core/model/wj-grid-sort';
import { WjGrid, type WjGridColumn, drawn } from './wj-grid';

interface Person {
  readonly id: number;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const CITIES = ['Turin', 'Łódź', 'Århus', 'Lyon', 'Zürich', 'Bath'];
const people = (count: number): Person[] =>
  Array.from({ length: count }, (_, id) => ({
    id,
    name: `Person ${(id * 7919) % count}`,
    city: CITIES[id % CITIES.length],
    age: 18 + ((id * 31) % 60),
  }));

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', value: (row) => row.name, rowHeader: true, sortable: true },
  { id: 'city', header: 'City', value: (row) => row.city, sortable: true },
  { id: 'age', header: 'Age', type: 'number', value: (row) => row.age, sortable: true },
  {
    id: 'actions',
    header: 'Actions',
    cell: ({ row }) => (
      <>
        <button onClick={() => (page.clicked = row.id)}>Call</button>
        <button>Write</button>
      </>
    ),
  },
];

interface Page {
  clicked: number | null;
  accepts: boolean;
  sorts: (readonly WjGridSortKey[])[];
  drawn: { rows: number };
  setRows?: (change: (rows: Person[]) => Person[]) => void;
}
const page: Page = { clicked: null, accepts: true, sorts: [], drawn };
(globalThis as unknown as { page: Page }).page = page;

function App() {
  const [rows, setRows] = useState(() => people(10_000));
  const [sort, setSort] = useState<readonly WjGridSortKey[]>([]);
  page.setRows = setRows;
  return (
    <>
      <button id="before">Before</button>
      <WjGrid
        label="People"
        rows={rows}
        columns={COLUMNS}
        rowId={(row) => row.id}
        sort={sort}
        onSortChange={(next) => {
          page.sorts.push(next);
          if (page.accepts) {
            setSort(next);
          }
        }}
      />
      <button id="after">After</button>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
