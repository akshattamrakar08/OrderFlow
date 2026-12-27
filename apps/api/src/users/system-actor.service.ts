import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, SYSTEM_COMPONENT } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';

/**
 * Every row records who created and changed it. When the API itself acts (registering a user,
 * who does not exist yet), the actor is the `API` system user seeded by migration 0007. Its
 * identity id is looked up once and kept.
 */
@Injectable()
export class SystemActorService {
  private apiActorId?: number;

  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async getApiActorId(): Promise<number> {
    this.apiActorId ??= await this.load(SYSTEM_COMPONENT.API);
    return this.apiActorId;
  }

  private async load(component: SYSTEM_COMPONENT): Promise<number> {
    const { systemUsers, userIdentityAssociations } = this.database.dao;
    const systemUser = await systemUsers.getByComponent(component);
    const link = systemUser
      ? await userIdentityAssociations.getByResource(BEHAVIOUR_TYPE.SYSTEM, systemUser.id)
      : undefined;
    if (!link) {
      throw new DomainError(ERROR_CODE.INTERNAL_ERROR, `No system identity for ${component}`);
    }
    return link.userIdentityId;
  }
}
