import { assertOwn, AuthUser } from '../auth/ownership';
import { clinicDate } from '../common/clinic-time';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import { RedisService } from '../redis/redis.service';
import { CreateTokenDto } from './dto/create-token.dto';
import { QueueGateway } from '../gateway/queue.gateway';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TokensService {
    constructor(
        private prisma: PrismaService,
        private kafka: KafkaService,
        private redis: RedisService,
        private gateway: QueueGateway,
        private notifications: NotificationsService,
    ) { }

    async issueToken(dto: CreateTokenDto) {
        // Verify patient and doctor
        const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId, isDeleted: false } });
        if (!patient) throw new NotFoundException('Patient not found');

        const user = await this.prisma.user.findUnique({ where: { id: dto.userId, role: 'DOCTOR', isDeleted: false } });
        if (!user) throw new NotFoundException('Doctor not found');
        if (!user.isActive) throw new BadRequestException('Doctor is blocked and cannot take new tokens');

        const today = new Date(clinicDate());

        const token = await this.createNumberedToken(dto, today);

        // Update Redis queue
        await this.updateRedisQueue(dto.userId, today.toISOString().split('T')[0]);

        this.gateway.emitTokenIssued(this.toPublic(token));
        if (token.isEmergency) {
            this.gateway.emitEmergency(this.toPublic(token));
            await this.notifications.notify({
                userId: token.userId,
                type: 'EMERGENCY_ALERT',
                title: 'Emergency patient in queue',
                message: `${token.tokenNumber} (${token.patient.name}) is flagged as an emergency`,
                metadata: { tokenId: token.id },
            });
        }

        // Emit Kafka event
        await this.kafka.emit('token.issued', {
            id: token.id,
            tokenNumber: token.tokenNumber,
            patientId: token.patientId,
            userId: token.userId,

            patientName: token.patient.name,
            userName: token.user.name,
            isEmergency: token.isEmergency,
            timestamp: new Date().toISOString(),
        });

        if (dto.isEmergency) {
            await this.kafka.emit('emergency.flagged', {
                id: token.id,
                tokenNumber: token.tokenNumber,
                patientId: token.patientId,
                userId: token.userId,
                patientName: token.patient.name,
                userName: token.user.name,
                timestamp: new Date().toISOString(),
            });
        }

        return token;
    }

    async getQueue(userId: string, date?: string) {
        const dateStr = date || clinicDate();
        const dateObj = new Date(dateStr);

        // Try Redis cache first
        const cached = await this.redis.getQueue(userId, dateStr);
        if (cached) return cached;

        const tokens = await this.prisma.token.findMany({
            where: { userId, date: dateObj },
            include: {
                patient: { select: { name: true, phone: true } },
            },
            orderBy: [
                { isEmergency: 'desc' }, // Emergency first
                { createdAt: 'asc' },    // Then by creation time
            ],
        });

        // Cache in Redis
        await this.redis.setQueue(userId, dateStr, tokens);

        return tokens;
    }

    async callNext(tokenId: string, actor: AuthUser) {
        const token = await this.prisma.token.findUnique({
            where: { id: tokenId },
            include: { patient: { select: { name: true } }, user: { select: { name: true } } },
        });
        if (!token) throw new NotFoundException('Token not found');
        assertOwn(actor, token.userId);
        if (token.status !== 'WAITING') {
            throw new BadRequestException('Token is not in WAITING status');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'IN_PROGRESS', calledAt: new Date() },
            include: {
                patient: { select: { name: true, phone: true } },
                user: { select: { name: true, roomNumber: true } },
            },
        });

        // Update Redis - set currently serving
        await this.redis.setServing(token.userId, {
            tokenId: updated.id,
            tokenNumber: updated.tokenNumber,
            patientName: updated.patient.name,
        });

        // Update Redis queue
        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.userId, dateStr);

        this.gateway.emitTokenCalled(this.toPublic(updated));
        await this.notifications.notifyRole('RECEPTIONIST', {
            type: 'TOKEN_CALLED',
            title: `Token ${updated.tokenNumber} called`,
            message: `${updated.patient.name} to see ${updated.user.name}` +
                (updated.user.roomNumber ? ` in room ${updated.user.roomNumber}` : ''),
            metadata: { tokenId: updated.id },
        });

        // Emit Kafka event
        await this.kafka.emit('token.called', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientId: updated.patientId,
            userId: updated.userId,

            patientName: updated.patient.name,
            userName: updated.user.name,
            roomNumber: updated.user.roomNumber,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async completeToken(tokenId: string, actor: AuthUser) {
        const token = await this.prisma.token.findUnique({ where: { id: tokenId } });
        if (!token) throw new NotFoundException('Token not found');
        assertOwn(actor, token.userId);
        if (token.status !== 'IN_PROGRESS') {
            throw new BadRequestException('Token is not IN_PROGRESS');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'COMPLETED', completedAt: new Date() },
            include: {
                patient: { select: { name: true } },
                user: { select: { name: true } },
            },
        });

        // Calculate consultation duration and update avg time
        const durationMin = Math.round(
            (updated.completedAt!.getTime() - (token.calledAt ?? token.updatedAt).getTime()) / 60000,
        );
        await this.redis.updateAvgTime(token.userId, durationMin);

        // Clear serving
        await this.redis.clearServing(token.userId);

        // Update Redis queue
        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.userId, dateStr);

        this.gateway.emitTokenCompleted(this.toPublic(updated));

        await this.kafka.emit('token.completed', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientId: updated.patientId,
            userId: updated.userId,

            patientName: updated.patient.name,
            userName: updated.user.name,
            durationMin,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async skipToken(tokenId: string, actor: AuthUser) {
        const token = await this.prisma.token.findUnique({ where: { id: tokenId } });
        if (!token) throw new NotFoundException('Token not found');
        assertOwn(actor, token.userId);
        if (token.status !== 'WAITING' && token.status !== 'IN_PROGRESS') {
            throw new BadRequestException('Token cannot be skipped');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'SKIPPED' },
            include: {
                patient: { select: { name: true } },
                user: { select: { name: true } },
            },
        });

        if (token.status === 'IN_PROGRESS') {
            await this.redis.clearServing(token.userId);
        }

        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.userId, dateStr);

        this.gateway.emitTokenSkipped(this.toPublic(updated));

        await this.kafka.emit('token.skipped', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientId: updated.patientId,
            userId: updated.userId,

            patientName: updated.patient.name,
            userName: updated.user.name,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async getServing(userId: string) {
        return this.prisma.token.findFirst({
            where: { userId, status: 'IN_PROGRESS', date: new Date(clinicDate()) },
            include: { patient: { select: { name: true } } },
        });
    }

    async getStats(userId: string) {
        const today = new Date(clinicDate());

        const [total, waiting, completed, skipped, avgTime] = await Promise.all([
            this.prisma.token.count({ where: { userId, date: today } }),
            this.prisma.token.count({ where: { userId, date: today, status: 'WAITING' } }),
            this.prisma.token.count({ where: { userId, date: today, status: 'COMPLETED' } }),
            this.prisma.token.count({ where: { userId, date: today, status: 'SKIPPED' } }),
            this.redis.getAvgTime(userId),
        ]);

        return {
            total,
            waiting,
            inProgress: total - waiting - completed - skipped,
            completed,
            skipped,
            avgConsultationTimeMin: avgTime,
        };
    }

    private async updateRedisQueue(userId: string, dateStr: string) {
        const tokens = await this.prisma.token.findMany({
            where: { userId, date: new Date(dateStr) },
            include: { patient: { select: { name: true, phone: true } } },
            orderBy: [{ isEmergency: 'desc' }, { createdAt: 'asc' }],
        });
        await this.redis.setQueue(userId, dateStr, tokens);
        this.gateway.emitQueueUpdate(userId, tokens.map((t) => this.toPublic(t)));
    }

    // The socket is unauthenticated, so never broadcast patient details
    private toPublic(token: any) {
        const { id, tokenNumber, userId, status, isEmergency } = token;
        return { id, tokenNumber, userId, status, isEmergency, roomNumber: token.user?.roomNumber };
    }

    async callNextInQueue(userId: string, actor: AuthUser) {
        const today = new Date(clinicDate());
        const current = await this.prisma.token.findFirst({
            where: { userId, date: today, status: 'IN_PROGRESS' },
        });
        if (current) {
            throw new BadRequestException(`Complete or skip ${current.tokenNumber} first`);
        }
        const next = await this.prisma.token.findFirst({
            where: { userId, date: today, status: 'WAITING' },
            orderBy: [{ isEmergency: 'desc' }, { createdAt: 'asc' }],
        });
        if (!next) throw new NotFoundException('No patients waiting');
        return this.callNext(next.id, actor);
    }

    // The unique index rejects a number another request took first, so retry
    private async createNumberedToken(dto: CreateTokenDto, date: Date) {
        for (let attempt = 0; ; attempt++) {
            const numbers = await this.prisma.token.findMany({
                where: { userId: dto.userId, date },
                select: { tokenNumber: true },
            });
            const last = Math.max(0, ...numbers.map((t) => parseInt(t.tokenNumber.replace('T-', ''), 10)));
            try {
                return await this.prisma.token.create({
                    data: {
                        tokenNumber: `T-${String(last + 1).padStart(3, '0')}`,
                        patientId: dto.patientId,
                        userId: dto.userId,
                        date,
                        isEmergency: dto.isEmergency || false,
                    },
                    include: {
                        patient: { select: { name: true, phone: true } },
                        user: { select: { name: true, roomNumber: true } },
                    },
                });
            } catch (error) {
                if (error.code !== 'P2002' || attempt >= 20) throw error;
            }
        }
    }
}
