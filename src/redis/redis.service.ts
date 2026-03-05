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

    // ─── Queue Operations ───────────────────────────────────────────

    async setQueue(doctorId: string, date: string, tokens: any[]): Promise<void> {
        if (!this.isConnected) return;
        const key = `queue:doctor:${doctorId}:${date}`;
        await this.client.set(key, JSON.stringify(tokens), 'EX', 86400); // 24h TTL
    }

    async getQueue(doctorId: string, date: string): Promise<any[] | null> {
        if (!this.isConnected) return null;
        const key = `queue:doctor:${doctorId}:${date}`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    // ─── Currently Serving ──────────────────────────────────────────

    async setServing(doctorId: string, tokenData: any): Promise<void> {
        if (!this.isConnected) return;
        const key = `doctor:${doctorId}:serving`;
        await this.client.set(key, JSON.stringify(tokenData), 'EX', 86400);
    }

    async getServing(doctorId: string): Promise<any | null> {
        if (!this.isConnected) return null;
        const key = `doctor:${doctorId}:serving`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    async clearServing(doctorId: string): Promise<void> {
        if (!this.isConnected) return;
        await this.client.del(`doctor:${doctorId}:serving`);
    }

    // ─── Average Consultation Time ──────────────────────────────────

    async updateAvgTime(doctorId: string, durationMin: number): Promise<void> {
        if (!this.isConnected) return;
        const key = `doctor:${doctorId}:avg_time`;
        const current = await this.client.get(key);
        if (current) {
            const { total, count } = JSON.parse(current);
            const newAvg = { total: total + durationMin, count: count + 1 };
            await this.client.set(key, JSON.stringify(newAvg));
        } else {
            await this.client.set(key, JSON.stringify({ total: durationMin, count: 1 }));
        }
    }

    async getAvgTime(doctorId: string): Promise<number | null> {
        if (!this.isConnected) return null;
        const key = `doctor:${doctorId}:avg_time`;
        const data = await this.client.get(key);
        if (!data) return null;
        const { total, count } = JSON.parse(data);
        return Math.round(total / count);
    }

    // ─── Slot Cache ─────────────────────────────────────────────────

    async cacheSlots(doctorId: string, date: string, slots: any[]): Promise<void> {
        if (!this.isConnected) return;
        const key = `slot:doctor:${doctorId}:${date}`;
        await this.client.set(key, JSON.stringify(slots), 'EX', 3600); // 1h TTL
    }

    async getCachedSlots(doctorId: string, date: string): Promise<any[] | null> {
        if (!this.isConnected) return null;
        const key = `slot:doctor:${doctorId}:${date}`;
        const data = await this.client.get(key);
        return data ? JSON.parse(data) : null;
    }

    async invalidateSlots(doctorId: string, date: string): Promise<void> {
        if (!this.isConnected) return;
        await this.client.del(`slot:doctor:${doctorId}:${date}`);
    }
}
