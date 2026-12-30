import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { Overview } from './overview';

describe('Overview', () => {
  let fixture: ComponentFixture<Overview>;
  let example: HTMLElement;

  const headers = (): string[] =>
    [...example.querySelectorAll('[role=columnheader] .header-text')].map((header) =>
      header.textContent.trim(),
    );
  const rowOf = (name: string): HTMLElement =>
    [...example.querySelectorAll<HTMLElement>('[role=row]')].find(
      (row) => row.querySelector('[role=rowheader]')?.textContent.trim() === name,
    )!;

  /** The cells that open and close a team. */
  const groups = (): Element[] => [...example.querySelectorAll('[role=row] [aria-expanded]')];

  /** Opens the example in a page as wide as told, in rem. */
  async function open(width: number): Promise<void> {
    fixture = TestBed.createComponent(Overview);
    example = fixture.nativeElement as HTMLElement;
    example.style.display = 'block';
    example.style.width = `${width}rem`;
    await fixture.whenStable();
  }

  it('says in words how a seller does, and how much of the plan is sold', async () => {
    await open(60);
    const row = rowOf('Ada Rossi').textContent;
    expect(row).toContain('Ahead');
    expect(row).toContain('112%');
    expect(row).toContain('€48,200');
    expect(rowOf('Carla Mendes').textContent).toContain('Behind');
  });

  it('shows what a team has sold', async () => {
    await open(60);
    const group = groups()[0].closest('[role=row]')!;
    expect(group.textContent).toContain('East');
    expect(group.textContent).toContain('€204,600');
  });

  it('has all its columns where there is room, and keeps the groups where there is less', async () => {
    await open(60);
    expect(headers()).toContain('Team');
    expect(headers()).toContain('Last sale');

    example.style.width = '40rem';
    await vi.waitFor(() => expect(headers()).not.toContain('Team'));
    expect(headers()).not.toContain('Last sale');
    expect(groups()).not.toHaveLength(0);
  });

  it('names a row without the initials', async () => {
    await open(60);
    expect(rowOf('Ada Rossi').querySelector('input')?.ariaLabel).toBe('Select Ada Rossi');
  });
});
