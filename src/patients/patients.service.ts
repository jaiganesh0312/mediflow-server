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
            throw new ConflictException('Patient with this phone already exists');
        }

        if (dto.email) {
            const existingEmail = await this.prisma.patient.findUnique({
                where: { email: dto.email },
            });
            if (existingEmail) {
                throw new ConflictException('Patient with this email already exists');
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

    async findAll(search?: string) {
        return this.prisma.patient.findMany({
            where: search
                ? {
                    OR: [
                        { name: { contains: search, mode: 'insensitive' } },
                        { phone: { contains: search } },
                        { email: { contains: search, mode: 'insensitive' } },
                    ],
                }
                : undefined,
            orderBy: { createdAt: 'desc' },
        });
    }

    async findOne(id: string) {
        const patient = await this.prisma.patient.findUnique({
            where: { id },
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
}
