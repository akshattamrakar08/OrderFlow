import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { UsersService } from '../users/users.service';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { ConfirmCustomerRequestDto } from './dto/confirm-customer.request.dto';
import type { ResendConfirmationRequestDto } from './dto/resend-confirmation.request.dto';
import { CustomerResponseDto } from './dto/customer.response.dto';
import type { RegisterCustomerRequestDto } from './dto/register-customer.request.dto';
import type { UpdateCustomerRequestDto } from './dto/update-customer.request.dto';
import type { AuthenticatedCustomer } from './interfaces/customers.interface';

type Defined<T> = { [K in keyof T as T[K] extends undefined ? never : K]: T[K] };

function definedOnly<T extends object>(values: T): Defined<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Defined<T>;
}

@Injectable()
export class CustomersService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    private readonly users: UsersService,
  ) {}

  async register(request: RegisterCustomerRequestDto): Promise<number> {
    const { profileId } = await this.users.register(
      {
        persona: BEHAVIOUR_TYPE.CUSTOMER,
        email: request.email,
        phoneNumber: request.phoneNumber,
        password: request.password,
        fullName: request.fullName,
        dateOfBirth: request.dateOfBirth,
        locale: request.locale,
        currencyCode: request.currencyCode,
        timeZone: request.timeZone,
      },
      async (transaction, { actorId }) => {
        const customer = await this.database.dao.customers.add(
          {
            createdBy: actorId,
            updatedBy: actorId,
            marketingOptIn: request.marketingOptIn,
            notifyByEmail: request.notifyByEmail,
            notifyBySms: request.notifyBySms,
          },
          transaction,
        );
        return customer.id;
      },
    );
    return profileId;
  }

  confirm(request: ConfirmCustomerRequestDto): Promise<void> {
    return this.users.confirm(request.identifier, request.code);
  }

  resendConfirmation(request: ResendConfirmationRequestDto): Promise<void> {
    return this.users.resendConfirmation(request.identifier);
  }

  async get(session: AuthenticatedCustomer): Promise<CustomerResponseDto> {
    const identity = await this.users.getIdentity(session.identityId);
    const customer = await this.database.dao.customers.getById(session.customerId);
    if (!customer) {
      throw new DomainError(ERROR_CODE.CUSTOMER_NOT_FOUND, 'Customer not found');
    }
    return Object.assign(new CustomerResponseDto(), {
      id: customer.id,
      status: identity.status,
      email: identity.email,
      phoneNumber: identity.phoneNumber,
      fullName: identity.fullName,
      dateOfBirth: identity.dateOfBirth,
      locale: identity.locale,
      currencyCode: identity.currencyCode,
      timeZone: identity.timeZone,
      marketingOptIn: customer.marketingOptIn,
      notifyByEmail: customer.notifyByEmail,
      notifyBySms: customer.notifyBySms,
    });
  }

  async update(session: AuthenticatedCustomer, request: UpdateCustomerRequestDto): Promise<void> {
    const identityChanges = definedOnly({
      fullName: request.fullName,
      dateOfBirth: request.dateOfBirth,
      locale: request.locale,
      currencyCode: request.currencyCode,
      timeZone: request.timeZone,
    });
    const customerChanges = definedOnly({
      marketingOptIn: request.marketingOptIn,
      notifyByEmail: request.notifyByEmail,
      notifyBySms: request.notifyBySms,
    });
    await this.database.runInTransaction(async (transaction) => {
      await this.users.updateIdentity(
        session.identityId,
        identityChanges,
        session.identityId,
        transaction,
      );
      await this.database.dao.customers.update(
        session.customerId,
        customerChanges,
        session.identityId,
        transaction,
      );
    });
  }

  delete(session: AuthenticatedCustomer): Promise<void> {
    return this.users.delete(
      {
        identityId: session.identityId,
        cognitoSub: session.cognitoSub,
        persona: BEHAVIOUR_TYPE.CUSTOMER,
      },
      async (transaction) => {
        await this.database.dao.customers.delete(
          session.customerId,
          session.identityId,
          transaction,
        );
      },
    );
  }
}
