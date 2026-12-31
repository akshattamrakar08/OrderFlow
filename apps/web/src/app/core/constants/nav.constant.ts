import { IconName } from '@shared/ui/icon/icons';

export interface NavItem {
  label: string;
  icon: IconName;
  path: string;
  /** Shown in the bottom tab bar on phones (the sidebar shows every item). */
  tab?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', icon: 'house', path: '', tab: 'Home' },
  { label: 'Orders', icon: 'shopping-bag', path: 'orders', tab: 'Orders' },
  { label: 'Inventory', icon: 'package', path: 'inventory', tab: 'Stock' },
  { label: 'Payments', icon: 'credit-card', path: 'payments', tab: 'Pay' },
  { label: 'Addresses', icon: 'map-pin', path: 'addresses' },
  { label: 'Profile', icon: 'user', path: 'profile', tab: 'Me' },
];
