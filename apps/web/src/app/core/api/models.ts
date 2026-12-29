export type AddressType = 'SHIPPING' | 'BILLING';

export interface Customer {
  id: string;
  status: string;
  email: string | null;
  phoneNumber: string | null;
  fullName: string | null;
  dateOfBirth: string | null;
  locale: string | null;
  currencyCode: string | null;
  timeZone: string | null;
  marketingOptIn: boolean;
  notifyByEmail: boolean;
  notifyBySms: boolean;
}

export interface RegisterRequest {
  fullName: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface ConfirmRequest {
  identifier: string;
  code: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export type CustomerChanges = Partial<
  Pick<
    Customer,
    | 'fullName'
    | 'dateOfBirth'
    | 'locale'
    | 'currencyCode'
    | 'timeZone'
    | 'marketingOptIn'
    | 'notifyByEmail'
    | 'notifyBySms'
  >
>;

export interface Address {
  id: string;
  recipientName: string;
  phoneNumber: string | null;
  line1: string;
  line2: string | null;
  city: string;
  stateRegion: string | null;
  postalCode: string | null;
  countryCode: string;
  addressType: AddressType;
  isDefault: boolean;
}

export interface AddressInput {
  recipientName: string;
  phoneNumber?: string;
  line1: string;
  line2?: string;
  city: string;
  stateRegion?: string;
  postalCode?: string;
  countryCode: string;
  addressType: AddressType;
  isDefault?: boolean;
}

export interface AddResult {
  id: string;
  status: boolean;
}

export interface StatusResult {
  status: boolean;
}

export interface ApiErrorBody {
  code: number;
  status: number;
  message: string;
  details?: { field?: string; message: string }[];
  traceId?: string;
}

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  /** Minor units; null means the item cannot be ordered. */
  unitPrice: string | null;
  quantity: number;
  available: number;
  reserved: number;
  createdAt: string;
}

export interface InventoryPage {
  items: InventoryItem[];
  total: number;
  limit: number;
  offset: number;
}

export type UpdateInventoryInput = Partial<AddInventoryInput>;

export interface AddInventoryInput {
  sku: string;
  name: string;
  description?: string;
  unitPrice?: string;
  quantity: number;
}

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

export interface OrderLineInput {
  productId: string;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  status: OrderStatus;
  totalAmount: string;
  createdAt: string;
}

export interface Order extends OrderSummary {
  items: { productId: string; name: string | null; quantity: number; unitPrice: string }[];
}

export interface OrderPage {
  items: OrderSummary[];
  total: number;
  limit: number;
  offset: number;
}
