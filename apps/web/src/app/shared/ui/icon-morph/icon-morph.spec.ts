import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IconMorph } from './icon-morph';

@Component({
  imports: [IconMorph],
  template: `<app-icon-morph from="plus" to="check" [active]="done()" />`,
})
class Host {
  done = signal(false);
}

describe('IconMorph', () => {
  it('holds both icons and flips a class to trade them', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const morph = fixture.nativeElement.querySelector('app-icon-morph') as HTMLElement;
    expect(morph.querySelectorAll('app-icon')).toHaveLength(2);
    expect(morph.classList.contains('on')).toBe(false);
    fixture.componentInstance.done.set(true);
    fixture.detectChanges();
    expect(morph.classList.contains('on')).toBe(true);
  });
});
