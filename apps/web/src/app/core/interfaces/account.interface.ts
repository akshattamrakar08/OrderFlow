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
  email: string;
  phoneNumber?: string;
  password: string;
}

export interface ConfirmRequest {
  identifier: string;
  code: string;
}

export interface ResendConfirmationRequest {
  identifier: string;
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
