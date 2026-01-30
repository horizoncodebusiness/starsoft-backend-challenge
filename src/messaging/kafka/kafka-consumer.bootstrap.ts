import { Injectable } from '@nestjs/common';
import { KafkaConsumerService } from './kafka.consumer.service';

/**
 * Provider que existe apenas para forçar a instanciação do KafkaConsumerService.
 * O Nest não instancia providers que não são injetados por ninguém; ao injetar
 * o consumer aqui, o onModuleInit() do consumer roda e o consumo de mensagens inicia.
 */
@Injectable()
export class KafkaConsumerBootstrap {
  constructor(private readonly kafkaConsumer: KafkaConsumerService) {}
}
