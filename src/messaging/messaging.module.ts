import { Module } from '@nestjs/common';
import { KafkaProducerService } from './kafka/kafka.producer.service';
import { KafkaConsumerService } from './kafka/kafka.consumer.service';
import { KafkaConsumerBootstrap } from './kafka/kafka-consumer.bootstrap';

@Module({
  providers: [KafkaProducerService, KafkaConsumerService, KafkaConsumerBootstrap],
  exports: [KafkaProducerService, KafkaConsumerService],
})
export class MessagingModule {}
