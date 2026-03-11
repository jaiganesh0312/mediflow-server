import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
    constructor(
        private prisma: PrismaService,
        private redis: RedisService,
    ) { }

    @Get()
    @ApiOperation({ summary: 'System health check' })
    async check() {
        const checks: Record<string, { status: string; message?: string; latencyMs?: number }> = {};

        // Database check
        const dbStart = Date.now();
        try {
            await this.prisma.$queryRaw`SELECT 1`;
            checks.database = { status: 'healthy', latencyMs: Date.now() - dbStart };
        } catch (error) {
            checks.database = { status: 'unhealthy', message: error.message };
        }

        // Redis check
        const redisStart = Date.now();
        try {
            const serving = await this.redis.getServing('health-check');
            checks.redis = { status: 'healthy', latencyMs: Date.now() - redisStart };
        } catch (error) {
            checks.redis = { status: 'unhealthy', message: error.message };
        }

        const allHealthy = Object.values(checks).every((c) => c.status === 'healthy');

        return {
            status: allHealthy ? 'healthy' : 'degraded',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            checks,
        };
    }
}
