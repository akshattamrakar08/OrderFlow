import { CONSUMER, SYSTEM_COMPONENT } from '@datastore';
import { InMemoryMessageBroker } from './brokers/in-memory-message-broker';
import { QUEUE } from './enums/messaging.enum';
import type { MessageHandler } from './interfaces/messaging.interface';
import { MessageConsumer } from './message-consumer.service';

const TRANSACTION = { tx: true };

function setup() {
  const broker = new InMemoryMessageBroker();
  const dao = {
    outboxEvents: { getById: jest.fn().mockResolvedValue({ id: 5, type: 'X' }) },
    processedMessages: { add: jest.fn().mockResolvedValue(true) },
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (tx: unknown) => Promise<unknown>) => work(TRANSACTION)),
  };
  const actors = { getActorId: jest.fn().mockResolvedValue(77) };
  const config = { messaging: { publishIntervalSeconds: 1 } };
  const consumer = new MessageConsumer(broker, database as never, config as never, actors as never);
  const handler: MessageHandler & { handle: jest.Mock } = {
    queue: QUEUE.NOTIFICATION,
    consumer: CONSUMER.NOTIFICATION_WORKER,
    component: SYSTEM_COMPONENT.NOTIFICATION_WORKER,
    handle: jest.fn().mockResolvedValue(undefined),
  };
  consumer.register(handler);
  const send = (eventId = 5) =>
    broker.send(QUEUE.NOTIFICATION, JSON.stringify({ eventId, type: 'X' }));
  return { broker, dao, database, consumer, handler, send };
}

describe('MessageConsumer', () => {
  it('records the event and runs the handler in one transaction, then acknowledges', async () => {
    const { broker, dao, consumer, handler, send } = setup();
    await send();
    expect(await consumer.poll(handler)).toBe(1);
    expect(dao.processedMessages.add).toHaveBeenCalledWith(
      { consumer: CONSUMER.NOTIFICATION_WORKER, eventId: 5, createdBy: 77, updatedBy: 77 },
      TRANSACTION,
    );
    expect(handler.handle).toHaveBeenCalledWith(
      { id: 5, type: 'X' },
      { transaction: TRANSACTION, actorId: 77, attempt: 1, afterCommit: expect.any(Function) },
    );
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(0);
  });

  it('runs what the handler asked for only after the transaction committed', async () => {
    const { dao, consumer, handler, send } = setup();
    const order: string[] = [];
    dao.processedMessages.add.mockImplementation(() => {
      order.push('saved');
      return Promise.resolve(true);
    });
    handler.handle.mockImplementation(
      (_event: unknown, context: { afterCommit(t: () => void): void }) => {
        context.afterCommit(() => order.push('announced'));
        order.push('handled');
        return Promise.resolve();
      },
    );
    await send();
    await consumer.poll(handler);
    expect(order).toEqual(['saved', 'handled', 'announced']);
  });

  it('acknowledges a repeat without doing the work again', async () => {
    const { broker, dao, consumer, handler, send } = setup();
    dao.processedMessages.add.mockResolvedValue(false);
    await send();
    expect(await consumer.poll(handler)).toBe(0);
    expect(handler.handle).not.toHaveBeenCalled();
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(0);
  });

  it('keeps the message for another try when the handler throws', async () => {
    const { broker, consumer, handler, send } = setup();
    handler.handle.mockRejectedValueOnce(new Error('smtp down'));
    await send();
    expect(await consumer.poll(handler)).toBe(0);
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(1);
    broker.releaseAll(QUEUE.NOTIFICATION);
    expect(await consumer.poll(handler)).toBe(1);
    expect(handler.handle).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ attempt: 2 }),
    );
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(0);
  });

  it('drops a message whose event no longer exists', async () => {
    const { broker, dao, consumer, handler, send } = setup();
    dao.outboxEvents.getById.mockResolvedValue(undefined);
    await send();
    await consumer.poll(handler);
    expect(handler.handle).not.toHaveBeenCalled();
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(0);
  });

  it('keeps a message it cannot read for the dead-letter queue', async () => {
    const { broker, consumer, handler } = setup();
    await broker.send(QUEUE.NOTIFICATION, 'not json');
    await consumer.poll(handler);
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(1);
  });

  it('refuses two handlers with one consumer name', () => {
    const { consumer, handler } = setup();
    expect(() => consumer.register(handler)).toThrow(/NOTIFICATION_WORKER/);
  });
});
