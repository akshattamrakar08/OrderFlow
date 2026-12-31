import { Routes } from '@angular/router';
import { guestGuard, signedInGuard } from './core/guards/guards';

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
  loadComponent: () =>
    import('./features/coming-soon/pages/coming-soon/coming-soon').then((m) => m.ComingSoon),
}));

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    canActivate: [signedInGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'OrderFlow',
        loadComponent: () =>
          import('./features/overview/pages/overview/overview').then((m) => m.Overview),
      },
      {
        path: 'profile',
        title: 'Profile · OrderFlow',
        loadComponent: () =>
          import('./features/profile/pages/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'addresses',
        title: 'Addresses · OrderFlow',
        loadComponent: () =>
          import('./features/addresses/pages/addresses/addresses').then((m) => m.Addresses),
      },
      {
        path: 'inventory',
        title: 'Inventory · OrderFlow',
        loadComponent: () =>
          import('./features/inventory/pages/inventory-list/inventory-list').then(
            (m) => m.InventoryList,
          ),
      },
      {
        path: 'inventory/:id',
        title: 'Item · OrderFlow',
        loadComponent: () =>
          import('./features/inventory/pages/inventory-detail/inventory-detail').then(
            (m) => m.InventoryDetail,
          ),
      },
      {
        path: 'orders',
        title: 'Orders · OrderFlow',
        loadComponent: () =>
          import('./features/orders/pages/order-list/order-list').then((m) => m.OrderList),
      },
      {
        path: 'orders/new',
        title: 'New order · OrderFlow',
        loadComponent: () =>
          import('./features/orders/pages/order-new/order-new').then((m) => m.OrderNew),
      },
      {
        path: 'orders/:id',
        title: 'Order · OrderFlow',
        loadComponent: () =>
          import('./features/orders/pages/order-detail/order-detail').then((m) => m.OrderDetail),
      },
      ...comingSoon,
    ],
  },
  {
    path: '',
    loadComponent: () =>
      import('./features/auth/pages/auth-layout/auth-layout').then((m) => m.AuthLayout),
    children: [
      {
        path: 'login',
        title: 'Sign in · OrderFlow',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/pages/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account · OrderFlow',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/pages/register/register').then((m) => m.Register),
      },
      {
        path: 'confirm',
        title: 'Confirm account · OrderFlow',
        loadComponent: () => import('./features/auth/pages/confirm/confirm').then((m) => m.Confirm),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
