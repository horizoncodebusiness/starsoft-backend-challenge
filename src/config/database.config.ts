import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { getDatabaseConnectionParams } from './database-connection';

const isDevelopment =
  !process.env.NODE_ENV || process.env.NODE_ENV === 'development';

export const databaseConfig: TypeOrmModuleOptions = {
  type: 'postgres',
  ...getDatabaseConnectionParams(),
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/../migrations/*{.ts,.js}'],
  synchronize: isDevelopment,
  logging: isDevelopment ? ['error', 'warn', 'schema'] : false,
  logger: isDevelopment ? 'advanced-console' : 'simple-console',
  extra: {
    max: 20,
    connectionTimeoutMillis: 5000,
  },
};
