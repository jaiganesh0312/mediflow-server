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
            throw new ConflictException('Room already exists in this department');
        }

        return this.prisma.room.create({
            data: dto,
            include: { department: true },
        });
    }

    async findAll(departmentId?: string) {
        return this.prisma.room.findMany({
            where: departmentId ? { departmentId } : undefined,
            include: { department: true },
        });
    }

    async findOne(id: string) {
        const room = await this.prisma.room.findUnique({
            where: { id },
            include: { department: true },
        });
        if (!room) {
            throw new NotFoundException('Room not found');
        }
        return room;
    }
}
