import { PAYMENT_STATUS } from '../enums/payment.enum';

export interface Payment {
  id: string;
  orderId: string;
  status: PAYMENT_STATUS;
  amount: string;
  currency: string;
  expiresAt: string;
}

export interface PaymentSummary extends Payment {
  createdAt: string;
}

export interface PaymentPage {
  items: PaymentSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface StartedPayment extends Payment {
  clientSecret: string;
  publishableKey: string;
  customerSessionSecret: string;
}

export interface SavedMethod {
  id: string;
  brand: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
}

export interface SavedMethods {
  items: SavedMethod[];
}
