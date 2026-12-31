import { type GridPorts, gridPortsOf, registerGridPorts } from './grid-ports';

function portsStub(): GridPorts {
  return {
    pager: {} as GridPorts['pager'],
    sort: {} as GridPorts['sort'],
    quickFilter: {} as GridPorts['quickFilter'],
    combinedFilter: {} as GridPorts['combinedFilter'],
    find: {} as GridPorts['find'],
    notes: {} as GridPorts['notes'],
    calculatedColumns: {} as GridPorts['calculatedColumns'],
    formulas: {} as GridPorts['formulas'],
    status: {} as GridPorts['status'],
    panel: {} as GridPorts['panel'],
    pivot: {} as GridPorts['pivot'],
    chart: {} as GridPorts['chart'],
  };
}

describe('grid ports (#269, D2; #606, D7)', () => {
  it('finds the ports registered for a grid', () => {
    const grid = {};
    const ports = portsStub();
    registerGridPorts(grid, ports);

    expect(gridPortsOf(grid)).toBe(ports);
  });

  it('finds nothing for an object that is not a registered grid', () => {
    registerGridPorts({}, portsStub());

    expect(gridPortsOf({})).toBeUndefined();
  });
});
