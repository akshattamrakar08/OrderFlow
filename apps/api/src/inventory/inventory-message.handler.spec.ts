import { OUTBOX_EVENT_TYPE } from '@datastore';
import { InventoryMessageHandler } from './inventory-message.handler';

const CONTEXT = { transaction: { tx: true }, actorId: 77, attempt: 1 } as never;

function setup() {
  const outboxEvents = { add: jest.fn().mockResolvedValue(undefined) };
  const reservations = {
    commit: jest.fn().mockResolvedValue(undefined),
    release: jest.fn().mockResolvedValue(undefined),
  };
  const consumers = { register: jest.fn() };
  const handler = new InventoryMessageHandler(
    { dao: { outboxEvents } } as never,
    reservations as never,
    consumers as never,
  );
  return { outboxEvents, reservations, consumers, handler };
}

describe('InventoryMessageHandler', () => {
  it('registers itself on start', () => {
    const { handler, consumers } = setup();
    handler.onModuleInit();
    expect(consumers.register).toHaveBeenCalledWith(handler);
  });

  it.each([
    [OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED, 'commit', OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED],
    [
      OUTBOX_EVENT_TYPE.INVENTORY_RELEASE_REQUESTED,
      'release',
      OUTBOX_EVENT_TYPE.INVENTORY_RELEASED,
    ],
  ] as const)('on %s it calls %s and reports %s', async (type, method, reported) => {
    const { handler, reservations, outboxEvents } = setup();
    await handler.handle({ type, resourceId: 5 } as never, CONTEXT);
    expect(reservations[method]).toHaveBeenCalledWith(5, 77, { tx: true });
    expect(outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({ type: reported, resourceId: 5, payload: { orderId: '5' } }),
      { tx: true },
    );
  });

  it('does not report a result when the stock step fails', async () => {
    const { handler, reservations, outboxEvents } = setup();
    reservations.commit.mockRejectedValue(new Error('not held'));
    await expect(
      handler.handle(
        { type: OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED, resourceId: 5 } as never,
        CONTEXT,
      ),
    ).rejects.toThrow('not held');
    expect(outboxEvents.add).not.toHaveBeenCalled();
  });

  it('ignores events that are not for it', async () => {
    const { handler, reservations, outboxEvents } = setup();
    await handler.handle(
      { type: OUTBOX_EVENT_TYPE.ORDER_CREATED, resourceId: 5 } as never,
      CONTEXT,
    );
    expect(reservations.commit).not.toHaveBeenCalled();
    expect(outboxEvents.add).not.toHaveBeenCalled();
  });
});
