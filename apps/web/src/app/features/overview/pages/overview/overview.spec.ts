import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '@core/services/session';
import { Overview } from './overview';

describe('Overview', () => {
  it('greets the customer and links to every area', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(Session).customer.set({ fullName: 'Ada Lovelace' } as never);
    const fixture = TestBed.createComponent(Overview);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('h1')?.textContent).toBe('Ada Lovelace');
    const labels = Array.from(element.querySelectorAll('.tile .label'), (a) => a.textContent);
    expect(labels).toEqual(['Orders', 'Inventory', 'Payments', 'Addresses', 'Profile']);
    expect(element.querySelector('.tile')?.getAttribute('href')).toBe('/orders');
  });
});
