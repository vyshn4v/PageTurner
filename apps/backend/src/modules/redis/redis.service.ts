import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private memoryStore = new Map<string, { value: string; expiresAt?: number }>();
  private isConnected = false;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);
    const password = this.configService.get<string>('REDIS_PASSWORD');

    try {
      this.client = new Redis({
        host,
        port,
        password: password || undefined,
        retryStrategy: (times) => {
          if (times > 3) {
            this.logger.warn('Redis connection failed, falling back to in-memory store for OTP/rate limits');
            return null;
          }
          return Math.min(times * 100, 2000);
        },
        lazyConnect: true,
      });

      this.client.connect().then(() => {
        this.isConnected = true;
        this.logger.log(`Connected to Redis at ${host}:${port}`);
      }).catch((err) => {
        this.logger.warn(`Could not connect to Redis (${err.message}), using safe in-memory fallback`);
        this.isConnected = false;
      });
    } catch {
      this.logger.warn('Redis init error, using in-memory store');
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.isConnected && this.client) {
      try {
        return await this.client.get(key);
      } catch (err) {
        this.logger.warn(`Redis get failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const item = this.memoryStore.get(key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isConnected && this.client) {
      try {
        if (ttlSeconds) {
          await this.client.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch (err) {
        this.logger.warn(`Redis set failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.memoryStore.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async del(key: string): Promise<void> {
    if (this.isConnected && this.client) {
      try {
        await this.client.del(key);
        return;
      } catch (err) {
        this.logger.warn(`Redis del failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    this.memoryStore.delete(key);
  }

  // Helper for 5-minute email verification OTP
  async setVerifyOtp(email: string, otp: string): Promise<void> {
    await this.set(`otp:verify:${email.toLowerCase()}`, otp, 300); // 5 min TTL
  }

  async getVerifyOtp(email: string): Promise<string | null> {
    return this.get(`otp:verify:${email.toLowerCase()}`);
  }

  async deleteVerifyOtp(email: string): Promise<void> {
    await this.del(`otp:verify:${email.toLowerCase()}`);
  }

  // Helper for 15-minute password reset OTP
  async setResetOtp(email: string, otp: string): Promise<void> {
    await this.set(`otp:reset:${email.toLowerCase()}`, otp, 900); // 15 min TTL
  }

  async getResetOtp(email: string): Promise<string | null> {
    return this.get(`otp:reset:${email.toLowerCase()}`);
  }

  async deleteResetOtp(email: string): Promise<void> {
    await this.del(`otp:reset:${email.toLowerCase()}`);
  }

  getClient(): Redis | null {
    return this.client;
  }

  onModuleDestroy() {
    if (this.client) {
      this.client.disconnect();
    }
  }
}
