import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';

@Injectable()
export class DepartmentsService {
    constructor(private prisma: PrismaService) { }

    async create(dto: CreateDepartmentDto) {
        const existing = await this.prisma.department.findUnique({
            where: { name: dto.name },
        });
        if (existing) {
            throw new ConflictException('Department already exists');
        }

        return this.prisma.department.create({
            data: dto,
            include: { rooms: true },
        });
    }

    async findAll() {
        return this.prisma.department.findMany({
            include: {
                rooms: true,
                _count: { select: { doctors: true } },
            },
        });
    }

    async findOne(id: string) {
        const department = await this.prisma.department.findUnique({
            where: { id },
            include: {
                rooms: true,
                doctors: {
                    select: {
                        id: true,
                        name: true,
                        specialization: true,
                        isActive: true,
                    },
                },
            },
        });
        if (!department) {
            throw new NotFoundException('Department not found');
        }
        return department;
    }
}
