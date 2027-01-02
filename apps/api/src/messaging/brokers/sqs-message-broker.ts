import {
  DeleteMessageCommand,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import type { QUEUE } from '../enums/messaging.enum';
import {
  MessageBroker,
  type ReceiveOptions,
  type ReceivedMessage,
  type SendOptions,
} from '../interfaces/messaging.interface';

const RECEIVE_COUNT_ATTRIBUTE = 'ApproximateReceiveCount';

export interface SqsBrokerSettings {
  region: string;
  endpoint?: string;
  queuePrefix: string;
}

/** Amazon SQS, or Floci's copy of it. A queue's URL is looked up by its name once and kept. */
export class SqsMessageBroker extends MessageBroker {
  private readonly client: SQSClient;
  private readonly urls = new Map<QUEUE, Promise<string>>();

  constructor(private readonly settings: SqsBrokerSettings) {
    super();
    this.client = new SQSClient({ region: settings.region, endpoint: settings.endpoint });
  }

  async send(queue: QUEUE, body: string, options: SendOptions = {}): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: await this.urlOf(queue),
        MessageBody: body,
        DelaySeconds: options.delaySeconds,
      }),
    );
  }

  async receive(queue: QUEUE, options: ReceiveOptions): Promise<ReceivedMessage[]> {
    const { Messages = [] } = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: await this.urlOf(queue),
        MaxNumberOfMessages: options.maxMessages,
        WaitTimeSeconds: options.waitSeconds,
        MessageSystemAttributeNames: [RECEIVE_COUNT_ATTRIBUTE],
      }),
    );
    return Messages.flatMap((message) =>
      message.ReceiptHandle && message.Body !== undefined
        ? [
            {
              receipt: message.ReceiptHandle,
              body: message.Body,
              receiveCount: Number(message.Attributes?.[RECEIVE_COUNT_ATTRIBUTE] ?? 1),
            },
          ]
        : [],
    );
  }

  async ack(queue: QUEUE, receipt: string): Promise<void> {
    await this.client.send(
      new DeleteMessageCommand({ QueueUrl: await this.urlOf(queue), ReceiptHandle: receipt }),
    );
  }

  close(): void {
    this.client.destroy();
  }

  private urlOf(queue: QUEUE): Promise<string> {
    let url = this.urls.get(queue);
    if (!url) {
      url = this.client
        .send(new GetQueueUrlCommand({ QueueName: `${this.settings.queuePrefix}${queue}` }))
        .then(({ QueueUrl }) => {
          if (!QueueUrl) {
            throw new Error(`Queue ${queue} has no URL`);
          }
          return QueueUrl;
        })
        .catch((error: unknown) => {
          this.urls.delete(queue);
          throw error;
        });
      this.urls.set(queue, url);
    }
    return url;
  }
}
