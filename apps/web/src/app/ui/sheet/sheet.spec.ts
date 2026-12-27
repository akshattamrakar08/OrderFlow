import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Sheet } from './sheet';

@Component({
  imports: [Sheet],
  template: `
    <app-sheet heading="Add address" [(open)]="open">
      <p class="content">Hello</p>
      <button sheetFooter class="save">Save</button>
    </app-sheet>
  `,
})
class Host {
  open = signal(false);
}

describe('Sheet', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    return { fixture, dialog };
  }

  async function toggle(fixture: ReturnType<typeof render>['fixture'], open: boolean) {
    fixture.componentInstance.open.set(open);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('shows the heading and projected content and footer', () => {
    const { fixture } = render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2')?.textContent).toBe('Add address');
    expect(element.querySelector('.content')).not.toBeNull();
    expect(element.querySelector('.foot .save')).not.toBeNull();
  });

  it('opens as a modal and closes after the exit animation', async () => {
    const { fixture, dialog } = render();
    await toggle(fixture, true);
    expect(dialog.showModal).toHaveBeenCalled();

    await toggle(fixture, false);
    expect(dialog.classList.contains('closing')).toBe(true);
    vi.advanceTimersByTime(300);
    expect(dialog.close).toHaveBeenCalled();
  });

  it('closes from the close button and from a tap on the backdrop', async () => {
    const { fixture, dialog } = render();
    await toggle(fixture, true);
    (fixture.nativeElement.querySelector('.head button') as HTMLButtonElement).click();
    expect(fixture.componentInstance.open()).toBe(false);
    fixture.detectChanges();
    expect(dialog.classList.contains('closing')).toBe(true);

    await toggle(fixture, true);
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('closes on Escape without dropping the animation', async () => {
    const { fixture, dialog } = render();
    await toggle(fixture, true);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('dismisses when dragged far enough and springs back when not', async () => {
    const { fixture, dialog } = render();
    const grab = fixture.nativeElement.querySelector('.grab') as HTMLElement;
    const pointer = (type: string, y: number, time: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientY: y });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      Object.defineProperty(event, 'timeStamp', { value: time });
      return event;
    };

    await toggle(fixture, true);
    grab.dispatchEvent(pointer('pointerdown', 100, 0));
    grab.dispatchEvent(pointer('pointermove', 140, 100));
    expect(dialog.style.getPropertyValue('--drag')).toBe('40px');
    grab.dispatchEvent(pointer('pointerup', 140, 600));
    expect(fixture.componentInstance.open()).toBe(true);
    expect(dialog.style.getPropertyValue('--drag')).toBe('0px');

    grab.dispatchEvent(pointer('pointerdown', 100, 1000));
    grab.dispatchEvent(pointer('pointerup', 300, 1400));
    expect(fixture.componentInstance.open()).toBe(false);
  });
});
