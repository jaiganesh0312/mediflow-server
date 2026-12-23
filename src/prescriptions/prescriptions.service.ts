import { assertOwn, AuthUser } from '../auth/ownership';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import { PaginationDto, createPaginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class PrescriptionsService {
    constructor(private prisma: PrismaService) { }

    async create(dto: CreatePrescriptionDto, actor: AuthUser) {
        const consultation = await this.prisma.consultation.findUnique({
            where: { id: dto.consultationId },
        });
        if (!consultation) throw new NotFoundException('Consultation not found');
        assertOwn(actor, consultation.userId);

        return this.prisma.prescription.create({
            data: dto,
            include: {
                consultation: {
                    select: { id: true, diagnosis: true, patient: { select: { name: true } } },
                },
            },
        });
    }

    async createBulk(consultationId: string, prescriptions: CreatePrescriptionDto[]) {
        const consultation = await this.prisma.consultation.findUnique({
            where: { id: consultationId },
        });
        if (!consultation) throw new NotFoundException('Consultation not found');

        const created = await this.prisma.prescription.createMany({
            data: prescriptions.map((p) => ({ ...p, consultationId })),
        });

        return this.prisma.prescription.findMany({
            where: { consultationId },
            orderBy: { createdAt: 'asc' },
        });
    }

    async findOne(id: string) {
        const prescription = await this.prisma.prescription.findUnique({
            where: { id },
            include: {
                consultation: {
                    include: {
                        patient: { select: { name: true, phone: true } },
                        user: { select: { name: true, specialization: true } },
                    },
                },
            },
        });
        if (!prescription) throw new NotFoundException('Prescription not found');
        return prescription;
    }

    async findByConsultation(consultationId: string) {
        return this.prisma.prescription.findMany({
            where: { consultationId },
            orderBy: { createdAt: 'asc' },
        });
    }

    async findByPatient(patientId: string, query: PaginationDto) {
        const { page = 1, limit = 20 } = query;
        const skip = (page - 1) * limit;

        const where = { consultation: { patientId } };

        const [data, total] = await Promise.all([
            this.prisma.prescription.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    consultation: {
                        select: {
                            id: true,
                            diagnosis: true,
                            createdAt: true,
                            user: { select: { name: true } },
                        },
                    },
                },
            }),
            this.prisma.prescription.count({ where }),
        ]);

        return createPaginatedResponse(data, total, page, limit);
    }
}
