import { Module, Global } from '@nestjs/common';
import { WinstonModule } from 'nest-winston';
import { createLogger } from './logger.config';

@Global()
@Module({
  imports: [WinstonModule.forRoot(createLogger())],
  exports: [WinstonModule],
})
export class LoggerModule {}
