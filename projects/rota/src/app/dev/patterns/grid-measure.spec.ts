import { TestBed } from '@angular/core/testing';

import { GridMeasure } from './grid-measure';

describe('GridMeasure', () => {
  const measure = (): GridMeasure => TestBed.inject(GridMeasure);

  it('generates the requested rows and columns, with unique ids and one value per column', () => {
    const { rows, columns } = measure().generate(100, 6);

    expect(rows.length).toBe(100);
    expect(new Set(rows.map((r) => r.id)).size).toBe(100);
    expect(rows.every((r) => r.cells.length === 6)).toBe(true);
    expect(columns.map((c) => c.type)).toEqual([
      'text',
      'number',
      'date',
      'boolean',
      'text',
      'number',
    ]);
    expect(columns[3].value?.(rows[0])).toBe(rows[0].cells[3]);
    expect(columns.every((c) => c.sortable)).toBe(true);
  });

  it('hides columns 2 to 9 below 50 rem, for the #259 measurement', () => {
    const { columns } = measure().generate(1, 30);

    const hiding = columns.filter((c) => c.hideBelow === 50).map((c) => c.id);
    expect(hiding).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
  });

  it('generates the same data on every run', () => {
    expect(measure().generate(10, 4).rows).toEqual(measure().generate(10, 4).rows);
  });

  it('drags a handle once per frame and ends with a release (#261)', async () => {
    const handle = document.createElement('span');
    document.body.append(handle);
    const types: string[] = [];
    const xs: number[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
      handle.addEventListener(type, (e) => {
        types.push(type);
        xs.push((e as PointerEvent).clientX);
      });
    }

    const deltas = await measure().dragFrames(handle, 200);
    handle.remove();

    expect(deltas.length).toBeGreaterThan(0);
    expect(types[0]).toBe('pointerdown');
    expect(types.at(-1)).toBe('pointerup');
    expect(types.filter((t) => t === 'pointermove').length).toBe(deltas.length + 1);
    expect(xs[1] - xs[0]).toBe(4);
  });

  it('reduces frame deltas to the dropped share, mean, p95 and max', () => {
    const deltas = [...Array.from({ length: 18 }, () => 16), 40, 50];

    expect(measure().frameStats(deltas)).toEqual({ dropped: 0.1, mean: 18.9, p95: 50, max: 50 });
  });

  it('counts dropped frames against the median, so the rule holds at 120 Hz', () => {
    const deltas = [...Array.from({ length: 18 }, () => 8), 16, 17];

    expect(measure().frameStats(deltas).dropped).toBe(0.1);
  });

  it('returns zeros for no frames', () => {
    expect(measure().frameStats([])).toEqual({ dropped: 0, mean: 0, p95: 0, max: 0 });
  });
});
