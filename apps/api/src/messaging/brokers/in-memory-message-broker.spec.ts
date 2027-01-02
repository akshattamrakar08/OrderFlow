import { QUEUE } from '../enums/messaging.enum';
import { InMemoryMessageBroker } from './in-memory-message-broker';

const ONE = { maxMessages: 10, waitSeconds: 0 };

describe('InMemoryMessageBroker', () => {
  it('delivers a message once until its visibility timeout passes', async () => {
    const broker = new InMemoryMessageBroker();
    await broker.send(QUEUE.NOTIFICATION, 'a');
    const [first] = await broker.receive(QUEUE.NOTIFICATION, ONE);
    expect(first).toMatchObject({ body: 'a', receiveCount: 1 });
    expect(await broker.receive(QUEUE.NOTIFICATION, ONE)).toEqual([]);
    broker.releaseAll(QUEUE.NOTIFICATION);
    const [again] = await broker.receive(QUEUE.NOTIFICATION, ONE);
    expect(again.receiveCount).toBe(2);
  });

  it('removes a message when it is acknowledged', async () => {
    const broker = new InMemoryMessageBroker();
    await broker.send(QUEUE.NOTIFICATION, 'a');
    const [message] = await broker.receive(QUEUE.NOTIFICATION, ONE);
    await broker.ack(QUEUE.NOTIFICATION, message.receipt);
    expect(broker.size(QUEUE.NOTIFICATION)).toBe(0);
  });

  it('keeps queues apart', async () => {
    const broker = new InMemoryMessageBroker();
    await broker.send(QUEUE.PAYMENT, 'p');
    expect(await broker.receive(QUEUE.INVENTORY, ONE)).toEqual([]);
    expect(await broker.receive(QUEUE.PAYMENT, ONE)).toHaveLength(1);
  });

  it('hides a delayed message until its time', async () => {
    let now = 1_000;
    const broker = new InMemoryMessageBroker(30, () => now);
    await broker.send(QUEUE.WORKFLOW, 'later', { delaySeconds: 60 });
    expect(await broker.receive(QUEUE.WORKFLOW, ONE)).toEqual([]);
    now += 60_000;
    expect(await broker.receive(QUEUE.WORKFLOW, ONE)).toHaveLength(1);
  });

  it('hands out at most the number asked for', async () => {
    const broker = new InMemoryMessageBroker();
    for (const body of ['a', 'b', 'c']) {
      await broker.send(QUEUE.NOTIFICATION, body);
    }
    expect(
      await broker.receive(QUEUE.NOTIFICATION, { maxMessages: 2, waitSeconds: 0 }),
    ).toHaveLength(2);
  });
});
