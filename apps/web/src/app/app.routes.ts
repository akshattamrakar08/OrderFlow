import { Routes } from '@angular/router';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/overview').then((m) => m.Overview),
      },
      ...[
        {
          path: 'profile',
          title: 'Profile',
          description: 'Your account details.',
          icon: 'pi-user',
        },
        {
          path: 'addresses',
          title: 'Addresses',
          description: 'Where your orders are sent and billed.',
          icon: 'pi-map-marker',
        },
        {
          path: 'orders',
          title: 'Orders',
          description: 'Place and follow orders.',
          icon: 'pi-shopping-bag',
        },
        {
          path: 'inventory',
          title: 'Inventory',
          description: 'Stock levels.',
          icon: 'pi-box',
        },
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
      })),
      { path: '**', redirectTo: '' },
    ],
  },
];
