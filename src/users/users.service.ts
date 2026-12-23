import { clinicDate } from '../common/clinic-time';
import { PaginationDto, createPaginatedResponse, pageArgs } from '../common/dto/pagination.dto';
import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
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

    async findAll(query: PaginationDto & { departmentId?: string; role?: string }) {
        const { departmentId, role } = query;
        // Default to DOCTOR role - doctors are the primary user type exposed via this endpoint
        const roleFilter = role || 'DOCTOR';
        const { page, limit, args } = pageArgs(query, ['name']);
        const options = {
            where: {
                ...(role === 'ALL' ? {} : { role: roleFilter as any }),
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
        };
        const [data, total] = await Promise.all([
            this.prisma.user.findMany({ ...options, ...args }),
            this.prisma.user.count({ where: options.where }),
        ]);
        return createPaginatedResponse(data, total, page, limit);
    }

    async findOne(id: string) {
        const user = await this.prisma.user.findUnique({
            where: { id, isDeleted: false },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                phone: true,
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
        if (dto.startTime >= dto.endTime) throw new BadRequestException('startTime must be before endTime');

        const user = await this.prisma.user.findUnique({ where: { id: userId, isDeleted: false } });
        if (!user) {
            throw new NotFoundException('Doctor not found');
        }

        const saved = await this.prisma.userAvailability.upsert({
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
        await this.redis.invalidateAllSlots(userId);
        return saved;
    }

    async getAvailability(userId: string) {
        await this.findOne(userId);
        return this.prisma.userAvailability.findMany({
            where: { userId },
            orderBy: { dayOfWeek: 'asc' },
        });
    }

    // ─── Admin Methods ──────────────────────────────────────────────

    async findAllAdmin(query: PaginationDto) {
        const { page, limit, args } = pageArgs(query, ['name']);
        const options = {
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
        };
        const [data, total] = await Promise.all([
            this.prisma.user.findMany({ ...options, ...args }),
            this.prisma.user.count({ where: options.where }),
        ]);
        return createPaginatedResponse(data, total, page, limit);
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

        const dateObj = new Date(date);
        if (isNaN(dateObj.getTime())) throw new BadRequestException('date must be YYYY-MM-DD');
        const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
        const dayOfWeek = dayNames[dateObj.getUTCDay()];

        const today = clinicDate();
        if (date < today) {
            return { date, dayOfWeek, slots: [], message: 'Date is in the past' };
        }

        // Check Redis cache first
        const cached = await this.redis.getCachedSlots(userId, date);
        if (cached) return { date, dayOfWeek, slots: cached };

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

        const nowMinutes = (() => {
            if (date !== today) return -1;
            const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: process.env.CLINIC_TIMEZONE || 'Asia/Kolkata', hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(new Date());
            const [h, m] = hhmm.split(':').map(Number);
            return h * 60 + m;
        })();
        const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

        const slots = allSlots.map((slot) => ({
            ...slot,
            available: toMin(slot.startTime) > nowMinutes && !bookedAppointments.some((a) => a.startTime < slot.endTime && a.endTime > slot.startTime),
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
