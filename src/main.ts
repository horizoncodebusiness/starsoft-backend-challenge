import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { WinstonModule } from 'nest-winston';
import { createLogger } from './logger/logger.config';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const isDevelopment =
    process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

  const app = await NestFactory.create(AppModule, {
    logger: isDevelopment
      ? WinstonModule.createLogger(createLogger())
      : undefined,
  });

  app.useGlobalFilters(new HttpExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  const config = new DocumentBuilder()
    .setTitle('Sistema de Venda de Ingressos - Cinema')
    .setDescription(
      'API RESTful para gestão de sessões, reservas e vendas de ingressos. Possui rate limiting por IP (resposta 429 ao exceder o limite).',
    )
    .setVersion('1.0')
    .addTag('sessions', 'Gestão de sessões de cinema')
    .addTag('seats', 'Gestão de assentos')
    .addTag('reservations', 'Reservas temporárias de assentos')
    .addTag('payments', 'Confirmação de pagamentos')
    .addTag('users', 'Gestão de usuários')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`🚀 Application is running on: http://localhost:${port}`);
  logger.log(`📚 Swagger documentation: http://localhost:${port}/api-docs`);
}

bootstrap();
