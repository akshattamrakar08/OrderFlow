import { Component, input } from '@angular/core';

@Component({
  selector: 'app-coming-soon',
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>{{ title() }}</h1>
          <p>{{ description() }}</p>
        </div>
      </div>
      <div class="empty">
        <i class="pi" [class]="icon()"></i>
        <p>This area is not built yet.</p>
      </div>
    </div>
  `,
  styles: `
    .empty {
      display: grid;
      justify-items: center;
      gap: 0.5rem;
      padding: 4rem 1rem;
      border: 1px dashed var(--p-content-border-color);
      border-radius: var(--radius);
      color: var(--p-text-muted-color);
    }

    .empty .pi {
      font-size: 2rem;
    }

    .empty p {
      margin: 0;
    }
  `,
})
export class ComingSoon {
  readonly title = input.required<string>();
  readonly description = input('');
  readonly icon = input('pi-clock');
}
