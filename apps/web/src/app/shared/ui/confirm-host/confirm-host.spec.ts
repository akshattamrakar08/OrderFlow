import { TestBed } from '@angular/core/testing';
import { Confirm } from '@core/services/confirm';
import { ConfirmHost } from './confirm-host';

describe('ConfirmHost', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
  });

  function render() {
    const fixture = TestBed.createComponent(ConfirmHost);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the question and answers yes', async () => {
    const fixture = render();
    const confirm = TestBed.inject(Confirm);
    const answer = confirm.ask({
      title: 'Delete this address?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2')?.textContent).toBe('Delete this address?');
    expect(element.querySelector('.message')?.textContent).toContain('cannot be undone');
    const buttons = element.querySelectorAll<HTMLButtonElement>('.foot button');
    expect(buttons[1].textContent).toContain('Delete');
    expect(buttons[1].getAttribute('data-variant')).toBe('danger');

    buttons[1].click();
    await expect(answer).resolves.toBe(true);
  });

  it('answers no from Cancel and when the sheet is dismissed', async () => {
    const fixture = render();
    const confirm = TestBed.inject(Confirm);

    const first = confirm.ask({ title: 'One' });
    fixture.detectChanges();
    fixture.nativeElement.querySelectorAll('.foot button')[0].click();
    await expect(first).resolves.toBe(false);

    const second = confirm.ask({ title: 'Two' });
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.head button').click();
    await expect(second).resolves.toBe(false);
  });
});
