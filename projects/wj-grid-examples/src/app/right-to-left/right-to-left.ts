import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';
import { RTL_SHIFTS, RtlShift } from '../data/rtl-shifts';

@Component({
  selector: 'example-right-to-left',
  imports: [WjGrid],
  templateUrl: './right-to-left.html',
  styleUrl: './right-to-left.scss',
})
export class RightToLeft {
  protected readonly direction = signal<'ltr' | 'rtl'>('rtl');
  protected readonly shifts = RTL_SHIFTS;
  protected readonly columns: readonly WjGridColumn<RtlShift>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true, minWidth: 10 },
    { id: 'hours', header: 'Hours', field: 'hours', sortable: true, minWidth: 9 },
    { id: 'balance', header: 'Balance', field: 'balance', type: 'number', minWidth: 7 },
  ];
  protected readonly shiftId = (shift: RtlShift): number => shift.id;

  protected turn(): void {
    this.direction.update((direction) => (direction === 'rtl' ? 'ltr' : 'rtl'));
  }
}
