import { PaginationDto, createPaginatedResponse, pageArgs } from '../common/dto/pagination.dto';
import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePatientDto } from './dto/create-patient.dto';

@Injectable()
export class PatientsService {
    constructor(private prisma: PrismaService) { }

    async create(dto: CreatePatientDto) {
        const existingPhone = await this.prisma.patient.findUnique({
            where: { phone: dto.phone },
        });
        if (existingPhone) {
            throw new ConflictException(existingPhone.isDeleted ? 'A deleted patient already uses this phone' : 'Patient with this phone already exists');
        }

        if (dto.email) {
            const existingEmail = await this.prisma.patient.findUnique({
                where: { email: dto.email },
            });
            if (existingEmail) {
                throw new ConflictException(existingEmail.isDeleted ? 'A deleted patient already uses this email' : 'Patient with this email already exists');
            }
        }

        return this.prisma.patient.create({
            data: {
                name: dto.name,
                email: dto.email,
                phone: dto.phone,
                dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
                gender: dto.gender,
                bloodGroup: dto.bloodGroup,
                address: dto.address,
            },
        });
    }

    async findAll(query: PaginationDto & { search?: string }) {
        const { search } = query;
        const { page, limit, args } = pageArgs(query, ['name']);
        const options = {
            where: {
                isDeleted: false,
                ...(search ? {
                    OR: [
                        { name: { contains: search, mode: 'insensitive' as const } },
                        { phone: { contains: search } },
                        { email: { contains: search, mode: 'insensitive' as const } },
                    ],
                } : {}),
            },
        };
        const [data, total] = await Promise.all([
            this.prisma.patient.findMany({ ...options, ...args }),
            this.prisma.patient.count({ where: options.where }),
        ]);
        return createPaginatedResponse(data, total, page, limit);
    }

    async findOne(id: string) {
        const patient = await this.prisma.patient.findUnique({
            where: { id, isDeleted: false },
            include: {
                appointments: {
                    orderBy: { date: 'desc' },
                    take: 10,
                    include: {
                        user: { select: { name: true, specialization: true } },
                    },
                },
                tokens: {
                    orderBy: { createdAt: 'desc' },
                    take: 10,
                },
            },
        });
        if (!patient) {
            throw new NotFoundException('Patient not found');
        }
        return patient;
    }

    async remove(id: string) {
        await this.findOne(id);
        const [booked, queued] = await Promise.all([
            this.prisma.appointment.count({ where: { patientId: id, status: 'BOOKED' } }),
            this.prisma.token.count({ where: { patientId: id, status: { in: ['WAITING', 'IN_PROGRESS'] } } }),
        ]);
        if (booked || queued) {
            throw new ConflictException('Patient has booked appointments or active tokens');
        }
        await this.prisma.patient.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date() },
        });
        return { message: 'Patient deleted' };
    }

    async restore(id: string) {
        const record = await this.prisma.patient.findFirst({ where: { id, isDeleted: true } });
        if (!record) throw new NotFoundException('Deleted patient not found');
        await this.prisma.patient.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null },
        });
        return { message: 'Patient restored' };
    }
}
