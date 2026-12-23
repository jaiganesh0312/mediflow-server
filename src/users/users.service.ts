import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateUserAvailabilityDto } from './dto/create-availability.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
    constructor(
        private prisma: PrismaService,
        private redis: RedisService,
    ) { }

    async findAll(departmentId?: string, role?: string) {
        // Default to DOCTOR role - doctors are the primary user type exposed via this endpoint
        const roleFilter = role && role !== 'ALL' ? role : 'DOCTOR';
        return this.prisma.user.findMany({
            where: {
                role: roleFilter as any,
                isDeleted: false,
                ...(departmentId ? { departmentId } : {}),
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                specialization: true,
                qualification: true,
                experience: true,
                roomNumber: true,
                phone: true,
                isActive: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
            },
        });
    }

    async findOne(id: string) {
        const user = await this.prisma.user.findUnique({
            where: { id, isDeleted: false },
            select: {
                id: true,
                name: true,
                email: true,
                specialization: true,
                roomNumber: true,
                isActive: true,
                department: { select: { id: true, name: true } },
                availability: true,
            },
        });
        if (!user) {
            throw new NotFoundException('Doctor not found');
        }
        return user;
    }

    async update(id: string, data: { roomNumber?: string; specialization?: string; isActive?: boolean }) {
        const user = await this.prisma.user.findUnique({ where: { id, isDeleted: false } });
        if (!user) {
            throw new NotFoundException('Doctor not found');
        }
        return this.prisma.user.update({
            where: { id },
            data,
            select: {
                id: true,
                name: true,
                email: true,
                specialization: true,
                roomNumber: true,
                isActive: true,
            },
        });
    }

    // ─── Availability ───────────────────────────────────────────────

    async setAvailability(userId: string, dto: CreateUserAvailabilityDto) {
        const user = await this.prisma.user.findUnique({ where: { id: userId, isDeleted: false } });
        if (!user) {
            throw new NotFoundException('Doctor not found');
        }

        return this.prisma.userAvailability.upsert({
            where: {
                userId_dayOfWeek: {
                    userId,
                    dayOfWeek: dto.dayOfWeek as any,
                },
            },
            update: {
                startTime: dto.startTime,
                endTime: dto.endTime,
                slotDurationMin: dto.slotDurationMin,
            },
            create: {
                userId,
                dayOfWeek: dto.dayOfWeek as any,
                startTime: dto.startTime,
                endTime: dto.endTime,
                slotDurationMin: dto.slotDurationMin,
            },
        });
    }

    async getAvailability(userId: string) {
        await this.findOne(userId);
        return this.prisma.userAvailability.findMany({
            where: { userId },
            orderBy: { dayOfWeek: 'asc' },
        });
    }

    // ─── Admin Methods ──────────────────────────────────────────────

    async findAllAdmin() {
        return this.prisma.user.findMany({
            where: { isDeleted: false },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                specialization: true,
                phone: true,
                isActive: true,
                departmentId: true,
                department: { select: { id: true, name: true } },
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async adminChangePassword(userId: string, newPassword: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId, isDeleted: false } });
        if (!user) {
            throw new NotFoundException('User not found');
        }
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await this.prisma.user.update({
            where: { id: userId },
            data: { password: hashedPassword },
        });
        return { message: 'Password updated successfully' };
    }

    async toggleUserActive(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId, isDeleted: false } });
        if (!user) {
            throw new NotFoundException('User not found');
        }
        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: { isActive: !user.isActive },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
            },
        });
        return updated;
    }

    // ─── Slot Generation ───────────────────────────────────────────

    async getAvailableSlots(userId: string, date: string) {
        await this.findOne(userId);

        // Check Redis cache first
        const cached = await this.redis.getCachedSlots(userId, date);
        if (cached) return cached;

        const dateObj = new Date(date);
        const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
        const dayOfWeek = dayNames[dateObj.getUTCDay()];

        const availability = await this.prisma.userAvailability.findUnique({
            where: {
                userId_dayOfWeek: {
                    userId,
                    dayOfWeek: dayOfWeek as any,
                },
            },
        });

        if (!availability) {
            return { date, dayOfWeek, slots: [], message: 'Doctor not available on this day' };
        }

        // Generate all possible slots
        const allSlots = this.generateTimeSlots(
            availability.startTime,
            availability.endTime,
            availability.slotDurationMin,
        );

        // Get booked appointments for this user on this date
        const bookedAppointments = await this.prisma.appointment.findMany({
            where: {
                userId,
                date: dateObj,
                status: 'BOOKED',
            },
            select: { startTime: true, endTime: true },
        });

        const bookedTimes = new Set(bookedAppointments.map((a) => a.startTime));

        const slots = allSlots.map((slot) => ({
            ...slot,
            available: !bookedTimes.has(slot.startTime),
        }));

        // Cache in Redis
        await this.redis.cacheSlots(userId, date, slots);

        return { date, dayOfWeek, slots };
    }

    private generateTimeSlots(startTime: string, endTime: string, durationMin: number) {
        const slots: { startTime: string; endTime: string }[] = [];
        const [startH, startM] = startTime.split(':').map(Number);
        const [endH, endM] = endTime.split(':').map(Number);

        let currentMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        while (currentMinutes + durationMin <= endMinutes) {
            const slotStart = `${String(Math.floor(currentMinutes / 60)).padStart(2, '0')}:${String(currentMinutes % 60).padStart(2, '0')}`;
            currentMinutes += durationMin;
            const slotEnd = `${String(Math.floor(currentMinutes / 60)).padStart(2, '0')}:${String(currentMinutes % 60).padStart(2, '0')}`;
            slots.push({ startTime: slotStart, endTime: slotEnd });
        }

        return slots;
    }

    async remove(id: string, requesterId: string) {
        if (id === requesterId) throw new ConflictException('You cannot delete your own account');
        await this.findOne(id);
        const [booked, queued] = await Promise.all([
            this.prisma.appointment.count({ where: { userId: id, status: 'BOOKED' } }),
            this.prisma.token.count({ where: { userId: id, status: { in: ['WAITING', 'IN_PROGRESS'] } } }),
        ]);
        if (booked || queued) {
            throw new ConflictException('User has booked appointments or active tokens');
        }
        await this.prisma.user.update({
            where: { id },
            data: { isDeleted: true, deletedAt: new Date(), isActive: false },
        });
        return { message: 'User deleted' };
    }

    async restore(id: string) {
        const record = await this.prisma.user.findFirst({ where: { id, isDeleted: true } });
        if (!record) throw new NotFoundException('Deleted user not found');
        const department = await this.prisma.department.findUnique({
            where: { id: record.departmentId, isDeleted: false },
        });
        if (!department) throw new ConflictException('Restore its department first');
        await this.prisma.user.update({
            where: { id },
            data: { isDeleted: false, deletedAt: null, isActive: true },
        });
        return { message: 'User restored' };
    }
}
