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
            throw new ConflictException(existing.isDeleted
                ? 'A deleted department already uses this name'
                : 'Department already exists');
        }

        return this.prisma.department.create({
            data: dto,
            include: { rooms: true },
        });
    }

    async findAll() {
        return this.prisma.department.findMany({
            where: { isDeleted: false },
            include: {
                rooms: { where: { isDeleted: false } },
                _count: { select: { users: { where: { isDeleted: false } } } },
            },
        });
    }

    async findOne(id: string) {
        const department = await this.prisma.department.findUnique({
            where: { id, isDeleted: false },
            include: {
                rooms: { where: { isDeleted: false } },
                users: {
                    where: { isDeleted: false },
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

    async remove(id: string) {
        await this.findOne(id);
        const [users, rooms] = await Promise.all([
            this.prisma.user.count({ where: { departmentId: id, isDeleted: false } }),
            this.prisma.room.count({ where: { departmentId: id, isDeleted: false } }),
        ]);
        if (users || rooms) {
            throw new ConflictException(`Department still has ${users} user(s) and ${rooms} room(s)`);
        }
        await this.prisma.department.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), isActive: false },
        });
        return { message: 'Department deleted' };
    }

    async restore(id: string) {
        const record = await this.prisma.department.findFirst({ where: { id, isDeleted: true } });
        if (!record) throw new NotFoundException('Deleted department not found');
        await this.prisma.department.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null, isActive: true },
        });
        return { message: 'Department restored' };
    }
}
