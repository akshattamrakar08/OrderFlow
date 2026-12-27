import { TestBed } from '@angular/core/testing';
import { Toast } from '../../core/toast';
import { ToastHost } from './toast-host';

describe('ToastHost', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows messages from the toast service and dismisses on tap', () => {
    const fixture = TestBed.createComponent(ToastHost);
    const toast = TestBed.inject(Toast);
    fixture.detectChanges();

    toast.success('Address added');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Address added');
    expect(element.querySelector('.toast')?.getAttribute('data-kind')).toBe('success');

    (element.querySelector('.toast') as HTMLButtonElement).click();
    expect(toast.messages()).toEqual([]);
  });
});
