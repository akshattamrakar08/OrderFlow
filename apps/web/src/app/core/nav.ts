export interface NavItem {
  label: string;
  icon: string;
  path: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', icon: 'pi-home', path: '' },
  { label: 'Profile', icon: 'pi-user', path: 'profile' },
  { label: 'Addresses', icon: 'pi-map-marker', path: 'addresses' },
  { label: 'Orders', icon: 'pi-shopping-bag', path: 'orders' },
  { label: 'Inventory', icon: 'pi-box', path: 'inventory' },
  { label: 'Payments', icon: 'pi-credit-card', path: 'payments' },
];
