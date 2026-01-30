import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer } from 'kafkajs';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private producer: Producer;
  private kafka: Kafka;
  private isConnected = false;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    const clientId = this.configService.get<string>('kafka.clientId') || process.env.KAFKA_CLIENT_ID || 'cinema-service';
    const brokersConfig = this.configService.get<string[]>('kafka.brokers');
    const brokersEnv = process.env.KAFKA_BROKERS ? process.env.KAFKA_BROKERS.split(',') : null;
    const brokers = brokersConfig || brokersEnv || ['localhost:9092'];

    this.logger.log(`Initializing Kafka producer | brokers: ${brokers.join(', ')} | clientId: ${clientId}`);

    this.kafka = new Kafka({
      clientId,
      brokers,
      retry: {
        retries: 5,
        initialRetryTime: 100,
        multiplier: 2,
        maxRetryTime: 30000,
      },
    });

    this.producer = this.kafka.producer();
    
    try {
      await this.producer.connect();
      this.isConnected = true;
      this.logger.log('Kafka producer connected');
    } catch (error) {
      this.isConnected = false;
      this.logger.warn(`Kafka producer connection failed: ${error.message}. Will retry on first publish.`);
    }
  }

  async onModuleDestroy() {
    await this.producer?.disconnect();
  }

  async publish(topic: string, message: unknown): Promise<void> {
    try {
      if (!this.isConnected || !this.producer) {
        if (!this.kafka) {
          const clientId = this.configService.get<string>('kafka.clientId') || process.env.KAFKA_CLIENT_ID || 'cinema-service';
          const brokersConfig = this.configService.get<string[]>('kafka.brokers');
          const brokersEnv = process.env.KAFKA_BROKERS ? process.env.KAFKA_BROKERS.split(',') : null;
          const brokers = brokersConfig || brokersEnv || ['localhost:9092'];
          this.kafka = new Kafka({
            clientId,
            brokers,
            retry: {
              retries: 5,
              initialRetryTime: 100,
              multiplier: 2,
              maxRetryTime: 30000,
            },
          });
        }
        if (!this.producer) {
          this.producer = this.kafka.producer();
        }
        await this.producer.connect();
        this.isConnected = true;
        this.logger.log('Kafka producer connected');
      }

      await this.producer.send({
        topic,
        messages: [
          {
            value: JSON.stringify(message),
            timestamp: Date.now().toString(),
          },
        ],
      });

      const messagePreview = typeof message === 'object' && message !== null
        ? JSON.stringify(message).substring(0, 100)
        : String(message).substring(0, 100);
      this.logger.debug(
        `Kafka message published | topic: ${topic} | preview: ${messagePreview}${messagePreview.length >= 100 ? '...' : ''}`,
      );
    } catch (error) {
      const errorMessage = error.message || String(error);
      
      if (errorMessage.includes('leader') || errorMessage.includes('election')) {
        this.logger.warn(
          `Kafka topic ${topic} not ready yet (leader election). Message will be lost. Consider running ./scripts/start.sh script.`,
        );
      } else {
        this.logger.error(`Failed to publish message to topic ${topic}: ${errorMessage}`);
      }
    }
  }
}
