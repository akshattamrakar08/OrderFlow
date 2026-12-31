/** An order line with its price taken from inventory. */
export interface PricedItem {
  productId: number;
  quantity: number;
  unitPrice: number;
  currencyId: number;
}
