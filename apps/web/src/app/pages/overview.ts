import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from 'primeng/card';
import { Session } from '../core/session';
import { NAV_ITEMS } from '../core/nav';

@Component({
  selector: 'app-overview',
  imports: [RouterLink, Card],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1>Welcome, {{ session.displayName() }}</h1>
          <p>Pick an area to get started.</p>
        </div>
      </div>

      <div class="tiles">
        @for (item of tiles; track item.path) {
          <a class="tile" [routerLink]="'/' + item.path">
            <p-card>
              <div class="tile-body">
                <i class="pi" [class]="item.icon"></i>
                <span>{{ item.label }}</span>
              </div>
            </p-card>
          </a>
        }
      </div>
    </div>
  `,
  styles: `
    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 1rem;
    }

    .tile {
      text-decoration: none;
      color: inherit;
    }

    .tile-body {
      display: flex;
      align-items: center;
      gap: 0.875rem;
      font-weight: 500;
    }

    .tile-body .pi {
      font-size: 1.25rem;
      color: var(--p-primary-color);
    }

    .tile:hover p-card {
      outline: 1px solid var(--p-primary-color);
      border-radius: var(--radius);
    }
  `,
})
export class Overview {
  protected readonly session = inject(Session);
  protected readonly tiles = NAV_ITEMS.filter((item) => item.path !== '');
}
