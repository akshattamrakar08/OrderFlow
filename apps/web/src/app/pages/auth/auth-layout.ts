import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet],
  template: `
    <div class="wrap">
      <div class="brand"><i class="pi pi-box"></i> OrderFlow</div>
      <div class="panel"><router-outlet /></div>
    </div>
  `,
  styles: `
    .wrap {
      min-height: 100vh;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 1.5rem;
      padding: 1.5rem 1rem;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      font-size: 1.35rem;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .brand .pi {
      color: var(--p-primary-color);
      font-size: 1.5rem;
    }

    .panel {
      width: min(400px, calc(100vw - 2rem));
      padding: 1.75rem;
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--radius);
      background: var(--p-content-background);
    }
  `,
})
export class AuthLayout {}
