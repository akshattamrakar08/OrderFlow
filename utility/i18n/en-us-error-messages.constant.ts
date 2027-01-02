import { ERROR_CODE } from '../errors';

export const EN_US_ERROR_MESSAGES: Record<ERROR_CODE, string> = {
  [ERROR_CODE.INTERNAL_ERROR]: 'Something went wrong on our side. Please try again later.',
  [ERROR_CODE.INVALID_REQUEST]: 'The request is not valid.',
  [ERROR_CODE.NOT_FOUND]: 'We could not find what you asked for.',
  [ERROR_CODE.CONFLICT]: 'This conflicts with the current state. Please refresh and try again.',
  [ERROR_CODE.UNAUTHORIZED]: 'Please sign in to continue.',
  [ERROR_CODE.FORBIDDEN]: 'You do not have permission to do this.',
  [ERROR_CODE.TOO_MANY_REQUESTS]: 'Too many requests. Please wait a moment and try again.',
  [ERROR_CODE.SERVICE_UNAVAILABLE]: 'The service is busy right now. Please try again shortly.',
  [ERROR_CODE.VALIDATION_FAILED]: 'Some of the information you entered is not valid.',

  [ERROR_CODE.DATABASE_DUPLICATE_ENTRY]: 'This already exists.',
  [ERROR_CODE.DATABASE_REFERENCED_ROW_MISSING]: 'Something this depends on does not exist.',
  [ERROR_CODE.DATABASE_ROW_IS_REFERENCED]: 'This is still in use and cannot be changed.',
  [ERROR_CODE.DATABASE_CHECK_VIOLATED]: 'The information does not meet the required rules.',
  [ERROR_CODE.DATABASE_REQUIRED_VALUE_MISSING]: 'A required value is missing.',
  [ERROR_CODE.DATABASE_INVALID_VALUE]: 'A value is not in the expected format.',
  [ERROR_CODE.DATABASE_DEADLOCK]: 'The service is busy right now. Please try again.',
  [ERROR_CODE.DATABASE_LOCK_TIMEOUT]: 'The service is busy right now. Please try again.',
  [ERROR_CODE.DATABASE_CONNECTION_FAILED]: 'The service is unavailable. Please try again later.',
  [ERROR_CODE.DATABASE_ACCESS_DENIED]: 'Something went wrong on our side. Please try again later.',
  [ERROR_CODE.DATABASE_UNKNOWN]: 'Something went wrong on our side. Please try again later.',

  [ERROR_CODE.AUTH_INVALID_CREDENTIALS]: 'The email, phone number or password is incorrect.',
  [ERROR_CODE.AUTH_TOKEN_MISSING]: 'Please sign in to continue.',
  [ERROR_CODE.AUTH_TOKEN_INVALID]: 'Your session is not valid. Please sign in again.',
  [ERROR_CODE.AUTH_TOKEN_EXPIRED]: 'Your session has expired. Please sign in again.',
  [ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED]: 'Please confirm your account before signing in.',
  [ERROR_CODE.AUTH_ACCOUNT_DISABLED]: 'This account is disabled.',
  [ERROR_CODE.AUTH_CONFIRMATION_CODE_INVALID]: 'The confirmation code is not correct.',
  [ERROR_CODE.AUTH_CONFIRMATION_CODE_EXPIRED]:
    'The confirmation code has expired. Request a new one.',
  [ERROR_CODE.AUTH_ROLE_NOT_ALLOWED]: 'Your role does not allow this.',
  [ERROR_CODE.AUTH_CONFIRMATION_CODE_LOCKED]:
    'Too many wrong codes. Request a new code to try again.',
  [ERROR_CODE.AUTH_CONFIRMATION_RESEND_TOO_SOON]:
    'A code was just sent. Please wait a moment before asking for another.',
  [ERROR_CODE.AUTH_CONFIRMATION_RESEND_LIMIT]:
    'Too many codes were requested. Please try again later.',

  [ERROR_CODE.CUSTOMER_NOT_FOUND]: 'We could not find this customer.',
  [ERROR_CODE.CUSTOMER_SUSPENDED]: 'This customer account is suspended.',

  [ERROR_CODE.USER_NOT_FOUND]: 'We could not find this user.',
  [ERROR_CODE.USER_EMAIL_TAKEN]: 'This email address is already registered.',
  [ERROR_CODE.USER_PHONE_TAKEN]: 'This phone number is already registered.',

  [ERROR_CODE.ADDRESS_NOT_FOUND]: 'We could not find this address.',
  [ERROR_CODE.ADDRESS_LIMIT_REACHED]: 'You have reached the limit of saved addresses.',

  [ERROR_CODE.ORDER_NOT_FOUND]: 'We could not find this order.',
  [ERROR_CODE.ORDER_IDEMPOTENCY_KEY_REUSED]:
    'This request key was already used for a different order.',

  [ERROR_CODE.ORDER_CURRENCY_NOT_SUPPORTED]: 'Orders cannot be placed in this currency right now.',
  [ERROR_CODE.ORDER_MIXED_CURRENCIES]:
    'The items in one order must be priced in the same currency.',

  [ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK]: 'There is not enough stock for this item.',
  [ERROR_CODE.INVENTORY_NOT_RESERVED]: 'The stock for this order is not being held.',
  [ERROR_CODE.INVENTORY_NOT_FOUND]: 'We could not find this item.',
  [ERROR_CODE.INVENTORY_SKU_TAKEN]: 'An item with this SKU already exists.',
  [ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED]:
    'The quantity cannot be lower than the units already reserved for orders.',
  [ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK]:
    'This item has units reserved for orders and cannot be removed yet.',

  [ERROR_CODE.INVENTORY_CURRENCY_NOT_SUPPORTED]:
    'Items cannot be priced in this currency right now.',
  [ERROR_CODE.INVENTORY_NOT_PRICED]: 'This item has no price yet and cannot be ordered.',

  [ERROR_CODE.PAYMENT_FAILED]: 'The payment could not be completed.',
  [ERROR_CODE.PAYMENT_NOT_FOUND]: 'Payment not found.',
  [ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE]: 'This order cannot be paid.',
  [ERROR_CODE.PAYMENT_STOCK_CHANGED]: 'Stock changed while starting the payment. Please try again.',
  [ERROR_CODE.PAYMENT_EXPIRED]: 'The time to pay has run out. Please place the order again.',
  [ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE]:
    'The payment service is not available. Please try again.',
  [ERROR_CODE.PAYMENT_WEBHOOK_INVALID]: 'The payment notification could not be verified.',
};
