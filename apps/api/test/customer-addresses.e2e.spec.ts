import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ADDRESS_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { AddressesService } from '../src/addresses/addresses.service';
import { AddressResponseDto } from '../src/addresses/dto/address.response.dto';
import { createTestApp } from './support/create-test-app';
import { SIGNED_IN_COOKIE, SIGNED_IN_USER, signedInOverrides } from './support/signed-in';

const BASE = '/customers/me/addresses';
const OWNER = {
  resourceType: 'CUSTOMER',
  resourceId: SIGNED_IN_USER.profileId,
  actorId: SIGNED_IN_USER.identityId,
};
const VALID = {
  recipientName: 'Ada King',
  line1: '1 Market Street',
  city: 'San Francisco',
  countryCode: 'US',
  addressType: ADDRESS_TYPE.SHIPPING,
};

describe('Customer addresses over HTTP', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const addresses = {
    add: jest.fn(),
    list: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeAll(async () => {
    const testApp = await createTestApp({
      overrides: [...signedInOverrides(), { provide: AddressesService, useValue: addresses }],
    });
    app = testApp.app;
    server = app.getHttpServer();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.resetAllMocks());

  it('requires a signed-in customer', async () => {
    await request(server).get(BASE).expect(401);
    expect(addresses.list).not.toHaveBeenCalled();
  });

  it('adds an address and answers with its id only', async () => {
    addresses.add.mockResolvedValue(10_000_000_000_007);
    const response = await request(server)
      .post(BASE)
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(VALID)
      .expect(201);
    expect(response.body).toEqual({ id: '10000000000007', status: true });
    expect(addresses.add).toHaveBeenCalledWith(OWNER, expect.objectContaining(VALID));
  });

  it.each([
    ['a missing line1', { ...VALID, line1: undefined }],
    ['a bad country', { ...VALID, countryCode: 'USA' }],
    ['a bad address type', { ...VALID, addressType: 'HOME' }],
    ['an unknown field', { ...VALID, ownerId: 1 }],
  ])('rejects %s', async (_name, body) => {
    await request(server).post(BASE).set('Cookie', SIGNED_IN_COOKIE).send(body).expect(400);
    expect(addresses.add).not.toHaveBeenCalled();
  });

  it('lists addresses', async () => {
    addresses.list.mockResolvedValue([
      Object.assign(new AddressResponseDto(), { id: 1, ...VALID, isDefault: true }),
    ]);
    const response = await request(server).get(BASE).set('Cookie', SIGNED_IN_COOKIE).expect(200);
    expect(response.body).toEqual([expect.objectContaining({ id: '1', isDefault: true })]);
    expect(addresses.list).toHaveBeenCalledWith(OWNER);
  });

  it('gets one address by its id', async () => {
    addresses.get.mockResolvedValue({ id: 5, ...VALID, isDefault: false });
    await request(server).get(`${BASE}/5`).set('Cookie', SIGNED_IN_COOKIE).expect(200);
    expect(addresses.get).toHaveBeenCalledWith(OWNER, 5);
  });

  it('rejects an id that is not a number', async () => {
    await request(server).get(`${BASE}/abc`).set('Cookie', SIGNED_IN_COOKIE).expect(400);
    expect(addresses.get).not.toHaveBeenCalled();
  });

  it('answers 404 with the error code when the address is not the customer’s', async () => {
    addresses.get.mockRejectedValue(new DomainError(ERROR_CODE.ADDRESS_NOT_FOUND, 'nope'));
    const response = await request(server)
      .get(`${BASE}/5`)
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(404);
    expect(response.body.code).toBe(ERROR_CODE.ADDRESS_NOT_FOUND);
  });

  it('answers 409 at the limit', async () => {
    addresses.add.mockRejectedValue(new DomainError(ERROR_CODE.ADDRESS_LIMIT_REACHED, 'limit'));
    const response = await request(server)
      .post(BASE)
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(VALID)
      .expect(409);
    expect(response.body.code).toBe(ERROR_CODE.ADDRESS_LIMIT_REACHED);
  });

  it('updates and deletes with the standard status body', async () => {
    addresses.update.mockResolvedValue(undefined);
    addresses.delete.mockResolvedValue(undefined);
    const patched = await request(server)
      .post(`${BASE}/update/5`)
      .set('Cookie', SIGNED_IN_COOKIE)
      .send({ city: 'Oakland', isDefault: true })
      .expect(200);
    expect(patched.body).toEqual({ status: true });
    expect(addresses.update).toHaveBeenCalledWith(OWNER, 5, {
      city: 'Oakland',
      isDefault: true,
    });
    const removed = await request(server)
      .post(`${BASE}/delete/5`)
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(removed.body).toEqual({ status: true });
    expect(addresses.delete).toHaveBeenCalledWith(OWNER, 5);
  });
});
