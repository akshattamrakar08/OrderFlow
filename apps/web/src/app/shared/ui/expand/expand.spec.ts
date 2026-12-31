import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Expand } from './expand';

@Component({ imports: [Expand], template: `<app-expand [open]="open()"><p>More</p></app-expand>` })
class Host {
  open = signal(false);
}

describe('Expand', () => {
  it('is closed and unreachable until opened, then back again', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const expand = fixture.nativeElement.querySelector('app-expand') as HTMLElement;
    expect(expand.classList.contains('open')).toBe(false);
    expect(expand.hasAttribute('inert')).toBe(true);

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    expect(expand.classList.contains('open')).toBe(true);
    expect(expand.hasAttribute('inert')).toBe(false);

    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(expand.classList.contains('open')).toBe(false);
  });
});
