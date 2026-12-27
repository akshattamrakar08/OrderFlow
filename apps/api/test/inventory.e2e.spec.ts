import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { InventoryResponseDto } from '../src/inventory/dto/inventory.response.dto';
import { InventoryService } from '../src/inventory/inventory.service';
import { createTestApp } from './support/create-test-app';
import { SIGNED_IN_COOKIE, SIGNED_IN_USER, signedInOverrides } from './support/signed-in';

const VALID = { sku: 'TSHIRT-M', name: 'T-shirt', description: 'Cotton', quantity: 25 };

describe('Inventory over HTTP', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const inventory = {
    add: jest.fn(),
    list: jest.fn(),
    get: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeAll(async () => {
    const testApp = await createTestApp({
      overrides: [...signedInOverrides(), { provide: InventoryService, useValue: inventory }],
    });
    app = testApp.app;
    server = app.getHttpServer();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.resetAllMocks());

  const item = (id: number) =>
    Object.assign(new InventoryResponseDto(), {
      id,
      sku: `SKU-${id}`,
      name: 'T-shirt',
      description: null,
      quantity: 25,
      available: 25,
      reserved: 0,
      createdAt: new Date('2026-12-27T10:00:00Z'),
    });

  it('needs a signed-in user', async () => {
    await request(server).get('/inventory').expect(401);
    await request(server).post('/inventory').send(VALID).expect(401);
    expect(inventory.list).not.toHaveBeenCalled();
  });

  it('adds an item and answers with its id only', async () => {
    inventory.add.mockResolvedValue(30_000_000_000_007);
    const response = await request(server)
      .post('/inventory')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(VALID)
      .expect(201);
    expect(response.body).toEqual({ id: '30000000000007', status: true });
    expect(inventory.add).toHaveBeenCalledWith(SIGNED_IN_USER.identityId, VALID);
  });

  it.each([
    ['a missing name', { ...VALID, name: undefined }],
    ['a blank name', { ...VALID, name: '   ' }],
    ['a SKU with spaces', { ...VALID, sku: 'T SHIRT' }],
    ['a negative quantity', { ...VALID, quantity: -1 }],
    ['a fractional quantity', { ...VALID, quantity: 1.5 }],
    ['a quantity that is not a number', { ...VALID, quantity: '5' }],
    ['an unknown field', { ...VALID, image: 'x.png' }],
  ])('rejects %s', async (_name, body) => {
    await request(server).post('/inventory').set('Cookie', SIGNED_IN_COOKIE).send(body).expect(400);
    expect(inventory.add).not.toHaveBeenCalled();
  });

  it('trims the SKU and name', async () => {
    inventory.add.mockResolvedValue(1);
    await request(server)
      .post('/inventory')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send({ ...VALID, sku: '  TSHIRT-M ', name: ' T-shirt ' })
      .expect(201);
    expect(inventory.add).toHaveBeenCalledWith(
      SIGNED_IN_USER.identityId,
      expect.objectContaining({ sku: 'TSHIRT-M', name: 'T-shirt' }),
    );
  });

  it('answers 409 when the SKU is taken', async () => {
    inventory.add.mockRejectedValue(new DomainError(ERROR_CODE.INVENTORY_SKU_TAKEN, 'taken'));
    const response = await request(server)
      .post('/inventory')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(VALID)
      .expect(409);
    expect(response.body.code).toBe(ERROR_CODE.INVENTORY_SKU_TAKEN);
  });

  it('lists a page with string ids', async () => {
    inventory.list.mockResolvedValue({ items: [item(2), item(1)], total: 2, limit: 50, offset: 0 });
    const response = await request(server)
      .get('/inventory')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(response.body.total).toBe(2);
    expect(response.body.items.map((entry: { id: string }) => entry.id)).toEqual(['2', '1']);
  });

  it('passes the page query on and rejects a bad one', async () => {
    inventory.list.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 20 });
    await request(server)
      .get('/inventory?limit=10&offset=20')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(inventory.list).toHaveBeenCalledWith(10, 20);

    await request(server).get('/inventory?limit=0').set('Cookie', SIGNED_IN_COOKIE).expect(400);
    await request(server).get('/inventory?limit=101').set('Cookie', SIGNED_IN_COOKIE).expect(400);
    await request(server).get('/inventory?offset=-1').set('Cookie', SIGNED_IN_COOKIE).expect(400);
  });

  it('shows one item', async () => {
    inventory.get.mockResolvedValue(item(5));
    const response = await request(server)
      .get('/inventory/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(response.body).toMatchObject({ id: '5', quantity: 25, available: 25, reserved: 0 });
    expect(inventory.get).toHaveBeenCalledWith(5);
  });

  it('rejects an id that is not a number', async () => {
    await request(server).get('/inventory/abc').set('Cookie', SIGNED_IN_COOKIE).expect(400);
    expect(inventory.get).not.toHaveBeenCalled();
  });

  it('answers 404 with the code for a missing item', async () => {
    inventory.get.mockRejectedValue(new DomainError(ERROR_CODE.INVENTORY_NOT_FOUND, 'nope'));
    const response = await request(server)
      .get('/inventory/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(404);
    expect(response.body.code).toBe(ERROR_CODE.INVENTORY_NOT_FOUND);
  });

  it('updates with the standard status body and only the fields that were sent', async () => {
    inventory.update.mockResolvedValue(undefined);
    const response = await request(server)
      .post('/inventory/update/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send({ name: ' New name ', quantity: 40 })
      .expect(200);
    expect(response.body).toEqual({ status: true });
    expect(inventory.update).toHaveBeenCalledWith(5, SIGNED_IN_USER.identityId, {
      name: 'New name',
      quantity: 40,
    });
  });

  it.each([
    ['a negative quantity', { quantity: -1 }],
    ['a blank name', { name: ' ' }],
    ['a SKU with spaces', { sku: 'A B' }],
    ['an unknown field', { reserved: 3 }],
  ])('rejects an update with %s', async (_name, body) => {
    await request(server)
      .post('/inventory/update/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(body)
      .expect(400);
    expect(inventory.update).not.toHaveBeenCalled();
  });

  it('answers 409 when the quantity is below the reserved units', async () => {
    inventory.update.mockRejectedValue(
      new DomainError(ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED, 'low'),
    );
    const response = await request(server)
      .post('/inventory/update/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send({ quantity: 1 })
      .expect(409);
    expect(response.body.code).toBe(ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED);
  });

  it('needs a signed-in user to update', async () => {
    await request(server).post('/inventory/update/5').send({ name: 'x' }).expect(401);
  });

  it('removes an item with the standard status body', async () => {
    inventory.delete.mockResolvedValue(undefined);
    const response = await request(server)
      .post('/inventory/delete/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(response.body).toEqual({ status: true });
    expect(inventory.delete).toHaveBeenCalledWith(5, SIGNED_IN_USER.identityId);
  });

  it('answers 409 when units are reserved', async () => {
    inventory.delete.mockRejectedValue(
      new DomainError(ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK, 'reserved'),
    );
    const response = await request(server)
      .post('/inventory/delete/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(409);
    expect(response.body.code).toBe(ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK);
  });
});
