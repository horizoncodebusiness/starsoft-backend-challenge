import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import * as path from 'path';
import { getDatabaseConnectionParams } from './database-connection';

config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...getDatabaseConnectionParams(),
  entities: [path.join(__dirname, '../**/*.entity{.ts,.js}')],
  migrations: [path.join(__dirname, '../migrations/*{.ts,.js}')],
  synchronize: false,
  logging: true,
});
