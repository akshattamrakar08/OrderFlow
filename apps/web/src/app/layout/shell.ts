import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Button } from 'primeng/button';
import { NAV_ITEMS } from '../core/nav';
import { Session } from '../core/session';
import { Theme } from '../core/theme';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Button],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  protected readonly theme = inject(Theme);
  protected readonly items = NAV_ITEMS;
  protected readonly menuOpen = signal(false);

  protected async signOut(): Promise<void> {
    this.menuOpen.set(false);
    await this.session.logout();
    await this.router.navigate(['/login']);
  }
}
