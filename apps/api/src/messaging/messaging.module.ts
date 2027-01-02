import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { SystemActorService } from '../users/system-actor.service';
import { createMessageBroker } from './brokers/message-broker.factory';
import { SqsMessageBroker } from './brokers/sqs-message-broker';
import { MESSAGING_TOKEN } from './enums/messaging.enum';
import { MessageConsumer } from './message-consumer.service';
import { MessageBroker } from './interfaces/messaging.interface';

/**
 * The way messages move between parts of the system. Import it, inject `MESSAGING_TOKEN.BROKER`
 * to send, or inject `MessageConsumer` and `register` a handler to receive.
 */
@Module({
  imports: [ConfigModule, DatastoreModule],
  providers: [
    {
      provide: MESSAGING_TOKEN.BROKER,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: ({ messaging }: AppConfig): MessageBroker =>
        createMessageBroker(messaging.broker, messaging),
    },
    SystemActorService,
    MessageConsumer,
  ],
  exports: [MESSAGING_TOKEN.BROKER, MessageConsumer],
})
export class MessagingModule implements OnApplicationShutdown {
  constructor(@Inject(MESSAGING_TOKEN.BROKER) private readonly broker: MessageBroker) {}

  onApplicationShutdown(): void {
    if (this.broker instanceof SqsMessageBroker) {
      this.broker.close();
    }
  }
}
