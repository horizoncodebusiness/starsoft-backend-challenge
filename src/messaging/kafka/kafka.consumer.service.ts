import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer } from 'kafkajs';
import { KafkaProducerService } from './kafka.producer.service';
import { DlqMessagePayload } from '../events/dlq-message.interface';
import { sleep } from '../../common/utils/sleep';

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private consumer: Consumer;
  private kafka: Kafka;

  constructor(
    private configService: ConfigService,
    private kafkaProducer: KafkaProducerService,
  ) {}

  async onModuleInit() {
    const clientId = this.configService.get<string>('kafka.clientId') || process.env.KAFKA_CLIENT_ID || 'cinema-service';
    const brokersConfig = this.configService.get<string[]>('kafka.brokers');
    const brokersEnv = process.env.KAFKA_BROKERS ? process.env.KAFKA_BROKERS.split(',') : null;
    const brokers = brokersConfig || brokersEnv || ['localhost:9092'];
    const groupId = this.configService.get<string>('kafka.groupId') || process.env.KAFKA_GROUP_ID || 'cinema-group';

    this.logger.log(`Initializing Kafka consumer | brokers: ${brokers.join(', ')} | clientId: ${clientId} | groupId: ${groupId}`);

    this.kafka = new Kafka({
      clientId,
      brokers,
    });

    this.consumer = this.kafka.consumer({ groupId });
    await this.consumer.connect();

    this.logger.log('Kafka consumer connected');
  }

  async onModuleDestroy() {
    await this.consumer?.disconnect();
  }

  async subscribe(
    topic: string,
    handler: (message: unknown) => Promise<void>,
  ): Promise<void> {
    const retryAttempts = this.configService.get<number>('kafka.consumer.retryAttempts') ?? 4;
    const retryInitialDelayMs = this.configService.get<number>('kafka.consumer.retryInitialDelayMs') ?? 50;
    const retryMultiplier = this.configService.get<number>('kafka.consumer.retryMultiplier') ?? 2;
    const retryMaxDelayMs = this.configService.get<number>('kafka.consumer.retryMaxDelayMs') ?? 2000;
    const dlqTopic = this.configService.get<string>('kafka.dlqTopic') ?? 'cinema-dlq';

    await this.consumer.subscribe({ topic, fromBeginning: false });

    await this.consumer.run({
      eachMessage: async ({ topic: messageTopic, partition, message }) => {
        const value = JSON.parse(message.value?.toString() || '{}');
        let lastError: Error | null = null;
        let delayMs = retryInitialDelayMs;

        for (let attempt = 1; attempt <= retryAttempts; attempt++) {
          try {
            await handler(value);
            this.logger.debug(
              `Processed message from topic ${messageTopic}, partition ${partition}`,
            );
            return;
          } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            if (attempt < retryAttempts) {
              this.logger.warn(
                `Attempt ${attempt}/${retryAttempts} failed for topic ${messageTopic}, partition ${partition}. Retrying in ${delayMs}ms: ${lastError.message}`,
              );
              await sleep(delayMs);
              delayMs = Math.min(delayMs * retryMultiplier, retryMaxDelayMs);
            }
          }
        }

        this.logger.error(
          `All ${retryAttempts} attempts failed for topic ${messageTopic}, partition ${partition}. Sending to DLQ.`,
        );

        const dlqPayload: DlqMessagePayload = {
          originalTopic: messageTopic,
          originalPartition: partition,
          originalOffset: message.offset,
          originalKey: message.key?.toString() ?? null,
          originalValue: value,
          errorMessage: lastError?.message ?? 'Unknown error',
          errorStack: lastError?.stack,
          timestamp: new Date().toISOString(),
        };

        try {
          await this.kafkaProducer.publish(dlqTopic, dlqPayload);
          this.logger.log(
            `Message sent to DLQ topic ${dlqTopic} (original: ${messageTopic}, partition ${partition}, offset ${message.offset})`,
          );
        } catch (dlqError) {
          this.logger.error(
            `Failed to publish to DLQ: ${dlqError instanceof Error ? dlqError.message : String(dlqError)}. Re-throwing to avoid commit.`,
          );
          throw lastError;
        }
      },
    });
  }

  getConsumer(): Consumer {
    return this.consumer;
  }
}
