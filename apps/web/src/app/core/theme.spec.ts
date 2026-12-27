import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  afterEach(() => {
    document.documentElement.classList.remove('app-dark');
    localStorage.clear();
  });

  it('toggles the dark class and remembers the choice', () => {
    localStorage.setItem('orderflow-theme', 'light');
    const theme = TestBed.inject(Theme);
    expect(document.documentElement.classList.contains('app-dark')).toBe(false);

    theme.toggle();
    expect(theme.dark()).toBe(true);
    expect(document.documentElement.classList.contains('app-dark')).toBe(true);
    expect(localStorage.getItem('orderflow-theme')).toBe('dark');
  });
});
