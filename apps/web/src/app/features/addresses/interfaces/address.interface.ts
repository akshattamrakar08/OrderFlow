import { ADDRESS_TYPE } from '../enums/address.enum';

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
  addressType: ADDRESS_TYPE;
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
  addressType: ADDRESS_TYPE;
  isDefault?: boolean;
}
