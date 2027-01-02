process.env.LOG_LEVEL = 'silent';
process.env.AWS_ACCESS_KEY_ID ??= 'test';
process.env.AWS_SECRET_ACCESS_KEY ??= 'test';

import { SqsMessageBroker } from '../src/messaging/brokers/sqs-message-broker';
import { QUEUE } from '../src/messaging/enums/messaging.enum';

const ENDPOINT =
  process.env.SQS_ENDPOINT ?? process.env.COGNITO_ENDPOINT ?? 'http://localhost:4566';

describe('SqsMessageBroker (Floci)', () => {
  const broker = new SqsMessageBroker({
    region: process.env.AWS_REGION ?? 'us-east-1',
    endpoint: ENDPOINT,
    queuePrefix: process.env.SQS_QUEUE_PREFIX ?? 'orderflow-',
  });

  afterAll(() => broker.close());

  it('sends, receives with a count and acknowledges', async () => {
    const body = `probe-${Date.now()}`;
    await broker.send(QUEUE.WORKFLOW, body);
    const found = [];
    for (let tries = 0; tries < 5 && found.length === 0; tries++) {
      const messages = await broker.receive(QUEUE.WORKFLOW, { maxMessages: 10, waitSeconds: 2 });
      found.push(...messages.filter((message) => message.body === body));
    }
    expect(found).toHaveLength(1);
    expect(found[0].receiveCount).toBe(1);
    await broker.ack(QUEUE.WORKFLOW, found[0].receipt);
  });

  it('holds a delayed message back', async () => {
    const body = `later-${Date.now()}`;
    await broker.send(QUEUE.WORKFLOW, body, { delaySeconds: 3 });
    const early = await broker.receive(QUEUE.WORKFLOW, { maxMessages: 10, waitSeconds: 0 });
    expect(early.some((message) => message.body === body)).toBe(false);
    const late = await broker.receive(QUEUE.WORKFLOW, { maxMessages: 10, waitSeconds: 5 });
    const mine = late.find((message) => message.body === body);
    expect(mine).toBeDefined();
    await broker.ack(QUEUE.WORKFLOW, (mine as { receipt: string }).receipt);
  });
});
