import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Loading } from '@core/services/loading';
import { TopProgress } from './top-progress';

describe('TopProgress', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('shows while something is loading', () => {
    const fixture = TestBed.createComponent(TopProgress);
    const loading = TestBed.inject(Loading);
    const element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(element.classList.contains('active')).toBe(false);

    loading.begin();
    fixture.detectChanges();
    expect(element.classList.contains('active')).toBe(true);

    loading.end();
    fixture.detectChanges();
    expect(element.classList.contains('active')).toBe(false);
  });

  it('counts a page change as loading until it ends', async () => {
    TestBed.createComponent(TopProgress);
    const loading = TestBed.inject(Loading);
    const navigation = TestBed.inject(Router).navigateByUrl('/');
    expect(loading.busy()).toBe(true);
    await navigation;
    expect(loading.busy()).toBe(false);
  });
});
