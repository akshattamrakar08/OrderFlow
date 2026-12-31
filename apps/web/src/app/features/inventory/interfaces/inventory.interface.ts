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
