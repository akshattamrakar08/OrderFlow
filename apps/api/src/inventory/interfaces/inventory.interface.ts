import type { InventoryResponseDto } from '../dto/inventory.response.dto';

export interface InventoryPage {
  items: InventoryResponseDto[];
  total: number;
  limit: number;
  offset: number;
}
