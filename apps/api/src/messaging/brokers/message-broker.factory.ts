import { MESSAGE_BROKER } from '../enums/messaging.enum';
import type { MessageBroker } from '../interfaces/messaging.interface';
import { InMemoryMessageBroker } from './in-memory-message-broker';
import { SqsMessageBroker, type SqsBrokerSettings } from './sqs-message-broker';

/** The one place that knows which class each `MESSAGE_BROKER` value stands for. */
export function createMessageBroker(
  kind: MESSAGE_BROKER,
  settings: SqsBrokerSettings,
): MessageBroker {
  const brokers: Record<MESSAGE_BROKER, () => MessageBroker> = {
    [MESSAGE_BROKER.SQS]: () => new SqsMessageBroker(settings),
    [MESSAGE_BROKER.MEMORY]: () => new InMemoryMessageBroker(),
  };
  return brokers[kind]();
}
