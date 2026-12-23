import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoomDto } from './dto/create-room.dto';

@Injectable()
export class RoomsService {
    constructor(private prisma: PrismaService) { }

    async create(dto: CreateRoomDto) {
        const existing = await this.prisma.room.findUnique({
            where: {
                number_departmentId: {
                    number: dto.number,
                    departmentId: dto.departmentId,
                },
            },
        });
        if (existing) {
            throw new ConflictException(existing.isDeleted
                ? 'A deleted room already uses this number'
                : 'Room already exists in this department');
        }

        const department = await this.prisma.department.findUnique({
            where: { id: dto.departmentId, isDeleted: false },
        });
        if (!department) throw new NotFoundException('Department not found');

        return this.prisma.room.create({
            data: dto,
            include: { department: true },
        });
    }

    async findAll(departmentId?: string) {
        return this.prisma.room.findMany({
            where: { isDeleted: false, ...(departmentId ? { departmentId } : {}) },
            include: { department: true },
        });
    }

    async findOne(id: string) {
        const room = await this.prisma.room.findUnique({
            where: { id, isDeleted: false },
            include: { department: true },
        });
        if (!room) {
            throw new NotFoundException('Room not found');
        }
        return room;
    }

    async remove(id: string) {
        await this.findOne(id);
        await this.prisma.room.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), isActive: false },
        });
        return { message: 'Room deleted' };
    }

    async restore(id: string) {
        const record = await this.prisma.room.findFirst({ where: { id, isDeleted: true } });
        if (!record) throw new NotFoundException('Deleted room not found');
        const department = await this.prisma.department.findUnique({
            where: { id: record.departmentId, isDeleted: false },
        });
        if (!department) throw new ConflictException('Restore its department first');
        await this.prisma.room.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null, isActive: true },
        });
        return { message: 'Room restored' };
    }
}
