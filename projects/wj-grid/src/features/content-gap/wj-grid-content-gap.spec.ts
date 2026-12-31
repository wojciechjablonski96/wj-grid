import { TestBed } from '@angular/core/testing';
import { WjGridContentGap } from './wj-grid-content-gap';

function show(text: string | null, button: string | null): HTMLElement {
  const fixture = TestBed.createComponent(WjGridContentGap);
  fixture.componentRef.setInput('text', text);
  fixture.componentRef.setInput('button', button);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('WjGridContentGap', () => {
  it('shows a text alone while rows are loading', () => {
    const gap = show('Loading more rows', null);
    expect(gap.textContent.trim()).toBe('Loading more rows');
    expect(gap.querySelector('.button')).toBeNull();
  });

  it('shows a button alone where more can be asked for', () => {
    const gap = show(null, 'Show 10 more');
    expect(gap.textContent.trim()).toBe('Show 10 more');
    expect(gap.querySelector('.text')).toBeNull();
  });

  it('parts the text and the button with a space, for the name of the cell', () => {
    expect(show('Failed', 'Try again').textContent.trim()).toBe('Failed Try again');
  });

  it('has no widget of its own, as the cell is what is pressed', () => {
    expect(show('Failed', 'Try again').querySelector('button, a, [tabindex]')).toBeNull();
  });
});
