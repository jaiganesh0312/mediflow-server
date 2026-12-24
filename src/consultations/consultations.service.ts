import { assertOwn, AuthUser } from '../auth/ownership';
import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { KafkaService } from '../kafka/kafka.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { PaginationDto, createPaginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class ConsultationsService {
    constructor(private prisma: PrismaService, private kafka: KafkaService) { }

    async create(dto: CreateConsultationDto, actor: AuthUser) {
        assertOwn(actor, dto.userId);
        // Verify patient exists
        const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId, isDeleted: false } });
        if (!patient) throw new NotFoundException('Patient not found');

        // Verify doctor exists
        const user = await this.prisma.user.findUnique({ where: { id: dto.userId, role: 'DOCTOR', isDeleted: false } });
        if (!user) throw new NotFoundException('Doctor not found');

        if (dto.tokenId) {
            const token = await this.prisma.token.findUnique({ where: { id: dto.tokenId } });
            if (!token) throw new NotFoundException('Token not found');
            if (token.patientId !== dto.patientId || token.userId !== dto.userId) {
                throw new BadRequestException('Token does not belong to this patient and doctor');
            }
        }
        if (dto.appointmentId) {
            const appt = await this.prisma.appointment.findUnique({ where: { id: dto.appointmentId } });
            if (!appt) throw new NotFoundException('Appointment not found');
            if (appt.patientId !== dto.patientId || appt.userId !== dto.userId) {
                throw new BadRequestException('Appointment does not belong to this patient and doctor');
            }
        }
        for (const [field, id] of [['tokenId', dto.tokenId], ['appointmentId', dto.appointmentId]] as const) {
            if (id && await this.prisma.consultation.findFirst({ where: { [field]: id } })) {
                throw new ConflictException('A consultation already exists for this ' + (field === 'tokenId' ? 'token' : 'appointment'));
            }
        }

        const created = await this.prisma.consultation.create({
            data: {
                appointmentId: dto.appointmentId,
                tokenId: dto.tokenId,
                patientId: dto.patientId,
                userId: dto.userId,
                diagnosis: dto.diagnosis,
                symptoms: dto.symptoms || [],
                notes: dto.notes,
                followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null,
                vitals: dto.vitals || undefined,
            },
            include: {
                patient: { select: { name: true, phone: true } },
                user: { select: { name: true, specialization: true } },
                prescriptions: true,
            },
        });

        await this.kafka.emit('consultation.created', {
            id: created.id,
            patientId: created.patientId,
            userId: created.userId,
            appointmentId: created.appointmentId,
            tokenId: created.tokenId,
            timestamp: new Date().toISOString(),
        });

        return created;
    }

    async findAll(query: PaginationDto & { patientId?: string; userId?: string }) {
        const { page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc', patientId, userId } = query;
        const skip = (page - 1) * limit;

        const where = {
            ...(patientId ? { patientId } : {}),
            ...(userId ? { userId } : {}),
        };

        const [data, total] = await Promise.all([
            this.prisma.consultation.findMany({
                where,
                skip,
                take: limit,
                orderBy: { [['createdAt', 'updatedAt'].includes(sortBy) ? sortBy : 'createdAt']: sortOrder },
                include: {
                    patient: { select: { name: true, phone: true } },
                    user: { select: { name: true, specialization: true } },
                    prescriptions: true,
                },
            }),
            this.prisma.consultation.count({ where }),
        ]);

        return createPaginatedResponse(data, total, page, limit);
    }

    async findOne(id: string) {
        const consultation = await this.prisma.consultation.findUnique({
            where: { id },
            include: {
                patient: true,
                user: { select: { id: true, name: true, specialization: true } },
                appointment: true,
                token: true,
                prescriptions: true,
            },
        });
        if (!consultation) throw new NotFoundException('Consultation not found');
        return consultation;
    }

    async getPatientHistory(patientId: string, query: PaginationDto) {
        const { page = 1, limit = 20 } = query;
        const skip = (page - 1) * limit;

        const where = { patientId };

        const [data, total] = await Promise.all([
            this.prisma.consultation.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    user: { select: { name: true, specialization: true } },
                    prescriptions: true,
                },
            }),
            this.prisma.consultation.count({ where }),
        ]);

        return createPaginatedResponse(data, total, page, limit);
    }
}
