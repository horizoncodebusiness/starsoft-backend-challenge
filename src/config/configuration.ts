import { getDatabaseConnectionParams } from './database-connection';

export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  database: getDatabaseConnectionParams(),
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  kafka: {
    clientId: process.env.KAFKA_CLIENT_ID || 'cinema-service',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    groupId: process.env.KAFKA_GROUP_ID || 'cinema-group',
    dlqTopic: process.env.KAFKA_DLQ_TOPIC || 'cinema-dlq',
    consumer: {
      retryAttempts: parseInt(process.env.KAFKA_CONSUMER_RETRY_ATTEMPTS || '4', 10),
      retryInitialDelayMs: parseInt(process.env.KAFKA_CONSUMER_RETRY_INITIAL_DELAY_MS || '50', 10),
      retryMultiplier: parseInt(process.env.KAFKA_CONSUMER_RETRY_MULTIPLIER || '2', 10),
      retryMaxDelayMs: parseInt(process.env.KAFKA_CONSUMER_RETRY_MAX_DELAY_MS || '2000', 10),
    },
  },
  reservation: {
    expirationSeconds: parseInt(process.env.RESERVATION_EXPIRATION_SECONDS || '30', 10),
    lockTtlSeconds: parseInt(process.env.RESERVATION_LOCK_TTL_SECONDS || '10', 10),
    lockMaxRetries: parseInt(process.env.RESERVATION_LOCK_MAX_RETRIES || '5', 10),
  },
  throttle: {
    ttl: parseInt(process.env.THROTTLE_TTL || '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT || '1000', 10),
  },
});
