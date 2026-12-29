import { Routes } from '@angular/router';
import { guestGuard, signedInGuard } from './core/guards';
import { Shell } from './layout/shell';
import { AuthLayout } from './pages/auth/auth-layout/auth-layout';

const comingSoon = [
  {
    path: 'payments',
    title: 'Payments',
    description: 'Payment history.',
    icon: 'credit-card',
  },
].map(({ path, ...data }) => ({
  path,
  title: `${data.title} · OrderFlow`,
  data,
  loadComponent: () => import('./pages/coming-soon/coming-soon').then((m) => m.ComingSoon),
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
        loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview),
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
      {
        path: 'inventory',
        title: 'Inventory · OrderFlow',
        loadComponent: () =>
          import('./pages/inventory/inventory-list/inventory-list').then((m) => m.InventoryList),
      },
      {
        path: 'inventory/:id',
        title: 'Item · OrderFlow',
        loadComponent: () =>
          import('./pages/inventory/inventory-detail/inventory-detail').then(
            (m) => m.InventoryDetail,
          ),
      },
      {
        path: 'orders',
        title: 'Orders · OrderFlow',
        loadComponent: () =>
          import('./pages/orders/order-list/order-list').then((m) => m.OrderList),
      },
      {
        path: 'orders/new',
        title: 'New order · OrderFlow',
        loadComponent: () => import('./pages/orders/order-new/order-new').then((m) => m.OrderNew),
      },
      {
        path: 'orders/:id',
        title: 'Order · OrderFlow',
        loadComponent: () =>
          import('./pages/orders/order-detail/order-detail').then((m) => m.OrderDetail),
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
        loadComponent: () => import('./pages/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account · OrderFlow',
        canActivate: [guestGuard],
        loadComponent: () => import('./pages/auth/register/register').then((m) => m.Register),
      },
      {
        path: 'confirm',
        title: 'Confirm account · OrderFlow',
        loadComponent: () => import('./pages/auth/confirm/confirm').then((m) => m.Confirm),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
