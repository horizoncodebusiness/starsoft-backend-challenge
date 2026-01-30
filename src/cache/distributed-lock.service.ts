import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CacheService } from './cache.service';

@Injectable()
export class DistributedLockService {
  private readonly logger = new Logger(DistributedLockService.name);

  constructor(private cacheService: CacheService) {}

  async tryLock(key: string, ttlSeconds: number): Promise<string | null> {
    const lockValue = uuidv4();
    const redis = this.cacheService.getClient();

    const result = await redis.set(key, lockValue, 'EX', ttlSeconds, 'NX');

    if (result === 'OK') {
      return lockValue;
    }

    return null;
  }

  async acquireLock(
    key: string,
    ttlSeconds: number,
    maxRetries: number = 3,
  ): Promise<string | null> {
    const delays = [50, 100, 200, 400, 800];

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const lockValue = await this.tryLock(key, ttlSeconds);

      if (lockValue) {
        return lockValue;
      }

      if (attempt < maxRetries - 1) {
        const delay = delays[Math.min(attempt, delays.length - 1)];
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    return null;
  }

  async releaseLock(key: string, lockValue: string): Promise<void> {
    const redis = this.cacheService.getClient();
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;

    await redis.eval(script, 1, key, lockValue);
  }
}
