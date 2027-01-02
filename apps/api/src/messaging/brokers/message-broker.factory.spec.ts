import { MESSAGE_BROKER } from '../enums/messaging.enum';
import { InMemoryMessageBroker } from './in-memory-message-broker';
import { createMessageBroker } from './message-broker.factory';
import { SqsMessageBroker } from './sqs-message-broker';

const SETTINGS = { region: 'us-east-1', endpoint: 'http://localhost:4566', queuePrefix: 'x-' };

describe('createMessageBroker', () => {
  it('builds the adapter the enum names', () => {
    const sqs = createMessageBroker(MESSAGE_BROKER.SQS, SETTINGS);
    expect(sqs).toBeInstanceOf(SqsMessageBroker);
    (sqs as SqsMessageBroker).close();
    expect(createMessageBroker(MESSAGE_BROKER.MEMORY, SETTINGS)).toBeInstanceOf(
      InMemoryMessageBroker,
    );
  });
});
