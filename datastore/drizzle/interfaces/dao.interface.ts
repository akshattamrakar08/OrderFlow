import type {
  ADDRESS_RESOURCE_TYPE,
  ADDRESS_TYPE,
  BEHAVIOUR_TYPE,
  SYSTEM_COMPONENT,
} from '../../enums/database.enum';
import type {
  AddressAssociationRow,
  AddressRow,
  Changes,
  CustomerRow,
  InventoryRow,
  NewAddressAssociationRow,
  NewAddressRow,
  NewCustomerRow,
  NewInventoryRow,
  NewOrderItemRow,
  NewOrderRow,
  NewOutboxEventRow,
  NewUserIdentityAssociationRow,
  NewUserIdentityRow,
  OrderItemRow,
  OrderRow,
  SystemUserRow,
  UserIdentityAssociationRow,
  UserIdentityRow,
} from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface UserIdentitiesDao {
  add(row: NewUserIdentityRow, transaction?: Transaction): Promise<UserIdentityRow>;
  getById(id: number, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByCognitoSub(
    cognitoSub: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  getByEmail(email: string, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByPhoneNumber(
    phoneNumber: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  update(
    id: number,
    changes: Changes<NewUserIdentityRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface CustomersDao {
  add(row: NewCustomerRow, transaction?: Transaction): Promise<CustomerRow>;
  getById(id: number, transaction?: Transaction): Promise<CustomerRow | undefined>;
  update(
    id: number,
    changes: Changes<NewCustomerRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<CustomerRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface UserIdentityAssociationsDao {
  add(
    row: NewUserIdentityAssociationRow,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow>;
  getByIdentityAndType(
    userIdentityId: number,
    resourceType: BEHAVIOUR_TYPE,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  getByResource(
    resourceType: BEHAVIOUR_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface SystemUsersDao {
  getByComponent(
    component: SYSTEM_COMPONENT,
    transaction?: Transaction,
  ): Promise<SystemUserRow | undefined>;
  getAll(transaction?: Transaction): Promise<SystemUserRow[]>;
}

export interface AddressesDao {
  add(row: NewAddressRow, transaction?: Transaction): Promise<AddressRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<AddressRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface AddressAssociationsDao {
  add(row: NewAddressAssociationRow, transaction?: Transaction): Promise<AddressAssociationRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressAssociationRow | undefined>;
  getByResource(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressAssociationRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow | undefined>;
  getByAddressId(addressId: number, transaction?: Transaction): Promise<AddressAssociationRow[]>;
  updateDefaultOff(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    addressType: ADDRESS_TYPE,
    actorId: number,
    transaction?: Transaction,
  ): Promise<void>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export type InventoryDetailsChanges = Partial<
  Pick<NewInventoryRow, 'sku' | 'name' | 'description' | 'unitPrice'>
>;

export interface InventoryDao {
  add(row: NewInventoryRow, transaction?: Transaction): Promise<InventoryRow>;
  getById(id: number, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getBySku(sku: string, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<InventoryRow[]>;
  getAll(limit: number, offset: number, transaction?: Transaction): Promise<InventoryRow[]>;
  count(transaction?: Transaction): Promise<number>;
  update(
    id: number,
    changes: InventoryDetailsChanges,
    actorId: number,
    transaction?: Transaction,
  ): Promise<InventoryRow | undefined>;
  /** Sets the quantity and the available units in one statement; false if it would go below reserved. */
  updateQuantity(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface OrdersDao {
  add(row: NewOrderRow, transaction?: Transaction): Promise<OrderRow>;
  getById(id: number, transaction?: Transaction): Promise<OrderRow | undefined>;
  /** One user's live orders, newest first. */
  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<OrderRow[]>;
  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number>;
  /** Includes soft-deleted orders: a key is never used twice by one user. */
  getByIdempotencyKey(
    userIdentityId: number,
    idempotencyKey: string,
    transaction?: Transaction,
  ): Promise<OrderRow | undefined>;
}

export interface OrderItemsDao {
  addAll(rows: NewOrderItemRow[], transaction?: Transaction): Promise<void>;
  getByOrderId(orderId: number, transaction?: Transaction): Promise<OrderItemRow[]>;
}

export interface OutboxEventsDao {
  add(row: NewOutboxEventRow, transaction?: Transaction): Promise<void>;
}

export interface DataAccess {
  readonly userIdentities: UserIdentitiesDao;
  readonly customers: CustomersDao;
  readonly userIdentityAssociations: UserIdentityAssociationsDao;
  readonly systemUsers: SystemUsersDao;
  readonly addresses: AddressesDao;
  readonly addressAssociations: AddressAssociationsDao;
  readonly inventory: InventoryDao;
  readonly orders: OrdersDao;
  readonly orderItems: OrderItemsDao;
  readonly outboxEvents: OutboxEventsDao;
}
