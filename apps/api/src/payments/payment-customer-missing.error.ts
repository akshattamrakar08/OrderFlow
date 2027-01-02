/** The provider no longer has the customer we stored for a user, for example after it was deleted there. */
export class PaymentCustomerMissingError extends Error {
  constructor() {
    super('The customer is missing at the payment provider');
  }
}
