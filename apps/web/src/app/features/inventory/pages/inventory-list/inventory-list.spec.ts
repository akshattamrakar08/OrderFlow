import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { InventoryItem, InventoryPage } from '../../interfaces/inventory.interface';
import { Confirm } from '@core/services/confirm';
import { Toast } from '@core/services/toast';
import { InventoryList } from './inventory-list';

const item = (id: number, over: Partial<InventoryItem> = {}): InventoryItem => ({
  id: String(id),
  sku: `SKU-${id}`,
  name: `Item ${id}`,
  description: null,
  unitPrice: null,
  quantity: 10,
  available: 10,
  reserved: 0,
  createdAt: '2026-12-27T10:00:00.000Z',
  ...over,
});

const page = (items: InventoryItem[], total = items.length): InventoryPage => ({
  items,
  total,
  limit: 30,
  offset: 0,
});

const LIST = '/inventory?limit=30&offset=0';

describe('InventoryList', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(first: InventoryPage | null = page([item(2), item(1, { available: 0 })])) {
    const fixture = TestBed.createComponent(InventoryList);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    if (first) {
      http.expectOne(LIST).flush(first);
      fixture.detectChanges();
    }
    return { fixture, element };
  }

  const type = (element: HTMLElement, selector: string, value: string) => {
    const input = element.querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('shows placeholders while loading', () => {
    const { element } = render(null);
    expect(element.querySelectorAll('app-skeleton')).toHaveLength(4);
    http.expectOne(LIST).flush(page([]));
  });

  it('shows an empty state with a way to add the first item', () => {
    const { element } = render(page([]));
    expect(element.textContent).toContain('No items yet');
    expect(element.querySelector('.empty button')).not.toBeNull();
    expect(element.querySelector('.search')).toBeNull();
  });

  it('lists the items with how many are available and a stock label', () => {
    const { element } = render();
    const rows = element.querySelectorAll('.row');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.name')?.textContent).toBe('Item 2');
    expect(rows[0].querySelector('.number')?.textContent).toBe('10');
    expect(rows[0].querySelector('.chip')?.textContent?.trim()).toBe('In stock');
    expect(rows[1].querySelector('.chip')?.textContent?.trim()).toBe('Out of stock');
    expect(element.querySelector('.page .muted')?.textContent?.trim()).toBe('2 items');
  });

  it('filters by name or SKU as you type', () => {
    const { fixture, element } = render();
    type(element, '.search input', 'sku-1');
    fixture.detectChanges();
    expect(element.querySelectorAll('.row')).toHaveLength(1);
    expect(element.querySelector('.name')?.textContent).toBe('Item 1');

    type(element, '.search input', 'zzz');
    fixture.detectChanges();
    expect(element.textContent).toContain('Nothing matches');
  });

  it('opens the details of an item when tapped', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { element } = render();
    (element.querySelector('.row') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/inventory', '2']);
  });

  it('loads more when there are more than one page', () => {
    const { fixture, element } = render(page([item(2), item(1)], 3));
    const more = element.querySelector('.more') as HTMLButtonElement;
    more.click();
    http.expectOne('/inventory?limit=30&offset=2').flush({ ...page([item(0)], 3), offset: 2 });
    fixture.detectChanges();
    expect(element.querySelectorAll('.row')).toHaveLength(3);
    expect(element.querySelector('.more')).toBeNull();
  });

  it('shows a retry when the list cannot be loaded', () => {
    const { fixture, element } = render(null);
    http.expectOne(LIST).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(element.querySelector('.retry')).not.toBeNull();
    (element.querySelector('.retry button') as HTMLButtonElement).click();
    http.expectOne(LIST).flush(page([]));
  });

  it('adds an item from the sheet, with the quantity from the stepper', () => {
    const toast = vi.spyOn(TestBed.inject(Toast), 'success');
    const { fixture, element } = render(page([]));
    (element.querySelector('.fab') as HTMLButtonElement).click();
    fixture.detectChanges();

    type(element, '#name', 'Blue mug');
    type(element, '#sku', 'MUG-BLUE');
    type(element, '#description', '  Holds 300 ml ');
    (element.querySelector('[aria-label="Increase"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const request = http.expectOne('/inventory');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Blue mug',
      sku: 'MUG-BLUE',
      quantity: 2,
      description: 'Holds 300 ml',
    });
    request.flush({ id: '1', status: true });
    http.expectOne(LIST).flush(page([item(1)]));
    expect(toast).toHaveBeenCalledWith('Item added');
  });

  it('does not send an item with a missing name or a bad SKU', () => {
    const { fixture, element } = render(page([]));
    (element.querySelector('.fab') as HTMLButtonElement).click();
    fixture.detectChanges();
    type(element, '#sku', 'has space');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectNone({ method: 'POST', url: '/inventory' });
  });

  it('shows the server message when the SKU is taken', () => {
    const { fixture, element } = render(page([]));
    (element.querySelector('.fab') as HTMLButtonElement).click();
    fixture.detectChanges();
    type(element, '#name', 'Blue mug');
    type(element, '#sku', 'MUG-BLUE');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http
      .expectOne('/inventory')
      .flush(
        { code: 7003, status: 409, message: 'An item with this SKU already exists.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(element.querySelector('form .alert')?.textContent).toContain('already exists');
  });

  it('removes an item only after the user confirms', async () => {
    const confirm = TestBed.inject(Confirm);
    const { fixture, element } = render();
    const remove = () =>
      (element.querySelectorAll('[aria-label="Remove item"]')[0] as HTMLButtonElement).click();

    remove();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(false);
    await Promise.resolve();
    http.expectNone('/inventory/delete/2');

    remove();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(true);
    (await vi.waitFor(() => http.expectOne('/inventory/delete/2'))).flush({ status: true });
    fixture.detectChanges();
    expect(element.querySelectorAll('.row')).toHaveLength(1);
    expect(element.querySelector('.page .muted')?.textContent?.trim()).toBe('1 item');
  });

  it('reloads when pulled down', () => {
    const { element } = render();
    const target = element.querySelector('app-pull-to-refresh') as HTMLElement;
    const touch = (name: string, y: number) =>
      Object.assign(new Event(name, { bubbles: true, cancelable: true }), {
        touches: [{ clientY: y }],
      });
    target.dispatchEvent(touch('touchstart', 100));
    target.dispatchEvent(touch('touchmove', 300));
    target.dispatchEvent(new Event('touchend'));
    http.expectOne(LIST).flush(page([item(2)]));
  });
});
