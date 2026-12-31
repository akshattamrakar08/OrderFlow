import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NavDirection, rank } from './nav-direction';

describe('rank', () => {
  it('orders tabs as in the bar, and goes deeper inside a tab', () => {
    expect(rank('/')).toBeLessThan(rank('/orders'));
    expect(rank('/orders')).toBeLessThan(rank('/orders/new'));
    expect(rank('/orders/new')).toBeLessThan(rank('/inventory'));
    expect(rank('/orders?page=2#top')).toBe(rank('/orders'));
  });
});

describe('NavDirection', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', children: [] }])],
    });
    TestBed.inject(NavDirection);
    return TestBed.inject(Router);
  }

  afterEach(() => delete document.documentElement.dataset['nav']);

  it('says forward when going to a later tab or deeper, and back on the way out', async () => {
    const router = setup();
    await router.navigateByUrl('/orders');
    expect(document.documentElement.dataset['nav']).toBe('forward');
    await router.navigateByUrl('/orders/12');
    expect(document.documentElement.dataset['nav']).toBe('forward');
    await router.navigateByUrl('/orders');
    expect(document.documentElement.dataset['nav']).toBe('back');
    await router.navigateByUrl('/');
    expect(document.documentElement.dataset['nav']).toBe('back');
  });
});
