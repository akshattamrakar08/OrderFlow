import { Routes } from '@angular/router';
import { guestGuard, signedInGuard } from './core/guards';
import { Shell } from './layout/shell';
import { AuthLayout } from './pages/auth/auth-layout';

const comingSoon = [
  {
    path: 'orders',
    title: 'Orders',
    description: 'Place and follow orders.',
    icon: 'pi-shopping-bag',
  },
  { path: 'inventory', title: 'Inventory', description: 'Stock levels.', icon: 'pi-box' },
  {
    path: 'payments',
    title: 'Payments',
    description: 'Payment history.',
    icon: 'pi-credit-card',
  },
].map(({ path, ...data }) => ({
  path,
  title: `${data.title} · OrderFlow`,
  data,
  loadComponent: () => import('./pages/coming-soon').then((m) => m.ComingSoon),
}));

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    canActivate: [signedInGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'OrderFlow',
        loadComponent: () => import('./pages/overview').then((m) => m.Overview),
      },
      {
        path: 'profile',
        title: 'Profile · OrderFlow',
        loadComponent: () => import('./pages/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'addresses',
        title: 'Addresses · OrderFlow',
        loadComponent: () => import('./pages/addresses/addresses').then((m) => m.Addresses),
      },
      ...comingSoon,
    ],
  },
  {
    path: '',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        title: 'Sign in · OrderFlow',
        canActivate: [guestGuard],
        loadComponent: () => import('./pages/auth/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account · OrderFlow',
        canActivate: [guestGuard],
        loadComponent: () => import('./pages/auth/register').then((m) => m.Register),
      },
      {
        path: 'confirm',
        title: 'Confirm account · OrderFlow',
        loadComponent: () => import('./pages/auth/confirm').then((m) => m.Confirm),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
