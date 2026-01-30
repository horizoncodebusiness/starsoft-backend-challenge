import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { KafkaConsumerService } from './kafka.consumer.service';
import { KafkaProducerService } from './kafka.producer.service';

describe('KafkaConsumerService', () => {
  let service: KafkaConsumerService;

  const mockConfigService = {
    get: jest.fn((key: string) => {
      const config: Record<string, unknown> = {
        'kafka.clientId': 'cinema-service',
        'kafka.brokers': ['localhost:9092'],
        'kafka.groupId': 'cinema-group',
        'kafka.dlqTopic': 'cinema-dlq',
        'kafka.consumer.retryAttempts': 4,
        'kafka.consumer.retryInitialDelayMs': 50,
        'kafka.consumer.retryMultiplier': 2,
        'kafka.consumer.retryMaxDelayMs': 2000,
      };
      return config[key];
    }),
  };

  const mockKafkaProducer = {
    publish: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KafkaConsumerService,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: KafkaProducerService, useValue: mockKafkaProducer },
      ],
    }).compile();

    service = module.get<KafkaConsumerService>(KafkaConsumerService);
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });
});
