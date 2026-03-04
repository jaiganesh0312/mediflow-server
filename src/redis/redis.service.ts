import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);
    private client: Redis;
    private isConnected = false;

    constructor(private configService: ConfigService) {
        this.client = new Redis({
            host: this.configService.get<string>('REDIS_HOST'),
            port: this.configService.get<number>('REDIS_PORT'),
            retryStrategy: (times) => {
                if (times > 3) {
                    this.logger.warn('Redis connection failed — running without Redis');
                    return null; // Stop retrying
                }
                return Math.min(times * 1000, 3000);
            },
        });

        this.client.on('connect', () => {
            this.isConnected = true;
            this.logger.log('Redis connected');
        });

        this.client.on('error', (err) => {
            this.isConnected = false;
            this.logger.warn(`Redis error: ${err.message}`);
        });
    }

    async onModuleDestroy() {
        await this.client.quit();
    }
}
