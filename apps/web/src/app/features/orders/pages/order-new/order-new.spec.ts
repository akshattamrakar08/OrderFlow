import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { InventoryItem } from '@features/inventory/interfaces/inventory.interface';
import { OrderNew } from './order-new';

const item = (id: string, unitPrice: string | null): InventoryItem => ({
  id,
  sku: `SKU-${id}`,
  name: `Item ${id}`,
  description: null,
  unitPrice,
  quantity: 5,
  available: 5,
  reserved: 0,
  createdAt: '2026-12-29T08:00:00Z',
});

describe('OrderNew', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('offers quantity buttons only for priced items, and totals them', async () => {
    const fixture = TestBed.createComponent(OrderNew);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/inventory?limit=100&offset=0')
      .flush({
        items: [item('1', '500'), item('2', null)],
        total: 2,
        limit: 100,
        offset: 0,
      });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No price yet');
    expect(element.querySelector('[aria-label="Add one Item 2"]')).toBeNull();

    (element.querySelector('[aria-label="Add one Item 1"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(element.querySelector('.bar app-counter')?.getAttribute('aria-label')).toBe('5.00');
  });
});
