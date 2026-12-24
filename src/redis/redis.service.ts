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
            password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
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

    // ─── Queue Operations ───────────────────────────────────────────

    async setQueue(userId: string, date: string, tokens: any[]): Promise<void> {
        if (!this.isConnected) return;
        const key = `queue:user:${userId}:${date}`;
        await this.client.set(key, JSON.stringify(tokens), 'EX', 86400); // 24h TTL
    }

    async getQueue(userId: string, date: string): Promise<any[] | null> {
        if (!this.isConnected) return null;
        const key = `queue:user:${userId}:${date}`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    // ─── Currently Serving ──────────────────────────────────────────

    async setServing(userId: string, tokenData: any): Promise<void> {
        if (!this.isConnected) return;
        const key = `user:${userId}:serving`;
        await this.client.set(key, JSON.stringify(tokenData), 'EX', 86400);
    }

    async getServing(userId: string): Promise<any | null> {
        if (!this.isConnected) return null;
        const key = `user:${userId}:serving`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    async clearServing(userId: string): Promise<void> {
        if (!this.isConnected) return;
        await this.client.del(`user:${userId}:serving`);
    }

    // ─── Average Consultation Time ──────────────────────────────────

    async updateAvgTime(userId: string, durationMin: number): Promise<void> {
        if (!this.isConnected) return;
        const key = `user:${userId}:avg_time`;
        const current = await this.client.get(key);
        if (current) {
            const { total, count } = JSON.parse(current);
            const newAvg = { total: total + durationMin, count: count + 1 };
            await this.client.set(key, JSON.stringify(newAvg));
        } else {
            await this.client.set(key, JSON.stringify({ total: durationMin, count: 1 }));
        }
    }

    async getAvgTime(userId: string): Promise<number | null> {
        if (!this.isConnected) return null;
        const key = `user:${userId}:avg_time`;
        const data = await this.client.get(key);
        if (!data) return null;
        const { total, count } = JSON.parse(data);
        return Math.round(total / count);
    }

    // ─── Slot Cache ─────────────────────────────────────────────────

    async cacheSlots(userId: string, date: string, slots: any[]): Promise<void> {
        if (!this.isConnected) return;
        const key = `slot:user:${userId}:${date}`;
        await this.client.set(key, JSON.stringify(slots), 'EX', 3600); // 1h TTL
    }

    async getCachedSlots(userId: string, date: string): Promise<any[] | null> {
        if (!this.isConnected) return null;
        const key = `slot:user:${userId}:${date}`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    async invalidateSlots(userId: string, date: string): Promise<void> {
        if (!this.isConnected) return;
        await this.client.del(`slot:user:${userId}:${date}`);
    }

    async invalidateAllSlots(userId: string): Promise<void> {
        if (!this.isConnected) return;
        const keys = await this.client.keys(`slot:user:${userId}:*`);
        if (keys.length) await this.client.del(...keys);
    }

    async ping(): Promise<void> {
        if (!this.isConnected) throw new Error('Redis is not connected');
        await this.client.ping();
    }
}
