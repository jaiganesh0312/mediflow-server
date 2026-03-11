import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import { RedisService } from '../redis/redis.service';
import { CreateTokenDto } from './dto/create-token.dto';

@Injectable()
export class TokensService {
    constructor(
        private prisma: PrismaService,
        private kafka: KafkaService,
        private redis: RedisService,
    ) { }

    async issueToken(dto: CreateTokenDto) {
        // Verify patient and doctor
        const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
        if (!patient) throw new NotFoundException('Patient not found');

        const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId } });
        if (!doctor) throw new NotFoundException('Doctor not found');

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Get the last token number for this doctor today
        const lastToken = await this.prisma.token.findFirst({
            where: { doctorId: dto.doctorId, date: today },
            orderBy: { createdAt: 'desc' },
        });

        const tokenCount = lastToken
            ? parseInt(lastToken.tokenNumber.replace('T-', ''), 10) + 1
            : 1;
        const tokenNumber = `T-${String(tokenCount).padStart(3, '0')}`;

        const token = await this.prisma.token.create({
            data: {
                tokenNumber,
                patientId: dto.patientId,
                doctorId: dto.doctorId,
                date: today,
                isEmergency: dto.isEmergency || false,
            },
            include: {
                patient: { select: { name: true, phone: true } },
                doctor: { select: { name: true, roomNumber: true } },
            },
        });

        // Update Redis queue
        await this.updateRedisQueue(dto.doctorId, today.toISOString().split('T')[0]);

        // Emit Kafka event
        await this.kafka.emit('token.issued', {
            id: token.id,
            tokenNumber: token.tokenNumber,
            patientName: token.patient.name,
            doctorName: token.doctor.name,
            isEmergency: token.isEmergency,
            timestamp: new Date().toISOString(),
        });

        if (dto.isEmergency) {
            await this.kafka.emit('emergency.flagged', {
                tokenId: token.id,
                tokenNumber: token.tokenNumber,
                patientName: token.patient.name,
                doctorName: token.doctor.name,
                timestamp: new Date().toISOString(),
            });
        }

        return token;
    }

    async getQueue(doctorId: string, date?: string) {
        const dateStr = date || new Date().toISOString().split('T')[0];
        const dateObj = new Date(dateStr);

        // Try Redis cache first
        const cached = await this.redis.getQueue(doctorId, dateStr);
        if (cached) return cached;

        const tokens = await this.prisma.token.findMany({
            where: { doctorId, date: dateObj },
            include: {
                patient: { select: { name: true, phone: true } },
            },
            orderBy: [
                { isEmergency: 'desc' }, // Emergency first
                { createdAt: 'asc' },    // Then by creation time
            ],
        });

        // Cache in Redis
        await this.redis.setQueue(doctorId, dateStr, tokens);

        return tokens;
    }

    async callNext(tokenId: string) {
        const token = await this.prisma.token.findUnique({
            where: { id: tokenId },
            include: { patient: { select: { name: true } }, doctor: { select: { name: true } } },
        });
        if (!token) throw new NotFoundException('Token not found');
        if (token.status !== 'WAITING') {
            throw new BadRequestException('Token is not in WAITING status');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'IN_PROGRESS' },
            include: {
                patient: { select: { name: true, phone: true } },
                doctor: { select: { name: true, roomNumber: true } },
            },
        });

        // Update Redis - set currently serving
        await this.redis.setServing(token.doctorId, {
            tokenId: updated.id,
            tokenNumber: updated.tokenNumber,
            patientName: updated.patient.name,
        });

        // Update Redis queue
        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.doctorId, dateStr);

        // Emit Kafka event
        await this.kafka.emit('token.called', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientName: updated.patient.name,
            doctorName: updated.doctor.name,
            roomNumber: updated.doctor.roomNumber,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async completeToken(tokenId: string) {
        const token = await this.prisma.token.findUnique({ where: { id: tokenId } });
        if (!token) throw new NotFoundException('Token not found');
        if (token.status !== 'IN_PROGRESS') {
            throw new BadRequestException('Token is not IN_PROGRESS');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'COMPLETED' },
            include: {
                patient: { select: { name: true } },
                doctor: { select: { name: true } },
            },
        });

        // Calculate consultation duration and update avg time
        const durationMin = Math.round(
            (new Date().getTime() - token.updatedAt.getTime()) / 60000,
        );
        await this.redis.updateAvgTime(token.doctorId, durationMin);

        // Clear serving
        await this.redis.clearServing(token.doctorId);

        // Update Redis queue
        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.doctorId, dateStr);

        await this.kafka.emit('token.completed', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientName: updated.patient.name,
            doctorName: updated.doctor.name,
            durationMin,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async skipToken(tokenId: string) {
        const token = await this.prisma.token.findUnique({ where: { id: tokenId } });
        if (!token) throw new NotFoundException('Token not found');
        if (token.status !== 'WAITING' && token.status !== 'IN_PROGRESS') {
            throw new BadRequestException('Token cannot be skipped');
        }

        const updated = await this.prisma.token.update({
            where: { id: tokenId },
            data: { status: 'SKIPPED' },
            include: {
                patient: { select: { name: true } },
                doctor: { select: { name: true } },
            },
        });

        if (token.status === 'IN_PROGRESS') {
            await this.redis.clearServing(token.doctorId);
        }

        const dateStr = token.date.toISOString().split('T')[0];
        await this.updateRedisQueue(token.doctorId, dateStr);

        await this.kafka.emit('token.skipped', {
            id: updated.id,
            tokenNumber: updated.tokenNumber,
            patientName: updated.patient.name,
            doctorName: updated.doctor.name,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async getServing(doctorId: string) {
        const cached = await this.redis.getServing(doctorId);
        if (cached) return cached;

        // Fallback to DB
        const serving = await this.prisma.token.findFirst({
            where: {
                doctorId,
                status: 'IN_PROGRESS',
                date: new Date(new Date().toISOString().split('T')[0]),
            },
            include: { patient: { select: { name: true } } },
        });

        return serving;
    }

    async getStats(doctorId: string) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [total, waiting, completed, skipped, avgTime] = await Promise.all([
            this.prisma.token.count({ where: { doctorId, date: today } }),
            this.prisma.token.count({ where: { doctorId, date: today, status: 'WAITING' } }),
            this.prisma.token.count({ where: { doctorId, date: today, status: 'COMPLETED' } }),
            this.prisma.token.count({ where: { doctorId, date: today, status: 'SKIPPED' } }),
            this.redis.getAvgTime(doctorId),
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

    private async updateRedisQueue(doctorId: string, dateStr: string) {
        const tokens = await this.prisma.token.findMany({
            where: { doctorId, date: new Date(dateStr) },
            include: { patient: { select: { name: true, phone: true } } },
            orderBy: [{ isEmergency: 'desc' }, { createdAt: 'asc' }],
        });
        await this.redis.setQueue(doctorId, dateStr, tokens);
    }
}
