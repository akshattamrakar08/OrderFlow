import type { ADDRESS_RESOURCE_TYPE } from '@datastore';

export interface AddressOwner {
  resourceType: ADDRESS_RESOURCE_TYPE;
  resourceId: number;
  actorId: number;
}
