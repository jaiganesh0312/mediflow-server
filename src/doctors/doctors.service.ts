import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateDoctorAvailabilityDto } from './dto/create-availability.dto';

@Injectable()
export class DoctorsService {
    constructor(
        private prisma: PrismaService,
        private redis: RedisService,
    ) { }

    async findAll(departmentId?: string) {
        return this.prisma.doctor.findMany({
            where: {
                ...(departmentId ? { departmentId } : {}),
                isActive: true,
            },
            select: {
                id: true,
                name: true,
                email: true,
                specialization: true,
                roomNumber: true,
                isActive: true,
                department: { select: { id: true, name: true } },
            },
        });
    }

    async findOne(id: string) {
        const doctor = await this.prisma.doctor.findUnique({
            where: { id },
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
        if (!doctor) {
            throw new NotFoundException('Doctor not found');
        }
        return doctor;
    }

    async update(id: string, data: { roomNumber?: string; specialization?: string; isActive?: boolean }) {
        const doctor = await this.prisma.doctor.findUnique({ where: { id } });
        if (!doctor) {
            throw new NotFoundException('Doctor not found');
        }
        return this.prisma.doctor.update({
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

    async setAvailability(doctorId: string, dto: CreateDoctorAvailabilityDto) {
        const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId } });
        if (!doctor) {
            throw new NotFoundException('Doctor not found');
        }

        return this.prisma.doctorAvailability.upsert({
            where: {
                doctorId_dayOfWeek: {
                    doctorId,
                    dayOfWeek: dto.dayOfWeek as any,
                },
            },
            update: {
                startTime: dto.startTime,
                endTime: dto.endTime,
                slotDurationMin: dto.slotDurationMin,
            },
            create: {
                doctorId,
                dayOfWeek: dto.dayOfWeek as any,
                startTime: dto.startTime,
                endTime: dto.endTime,
                slotDurationMin: dto.slotDurationMin,
            },
        });
    }

    async getAvailability(doctorId: string) {
        return this.prisma.doctorAvailability.findMany({
            where: { doctorId },
            orderBy: { dayOfWeek: 'asc' },
        });
    }

    // ─── Slot Generation ───────────────────────────────────────────

    async getAvailableSlots(doctorId: string, date: string) {
        // Check Redis cache first
        const cached = await this.redis.getCachedSlots(doctorId, date);
        if (cached) return cached;

        const dateObj = new Date(date);
        const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
        const dayOfWeek = dayNames[dateObj.getUTCDay()];

        const availability = await this.prisma.doctorAvailability.findUnique({
            where: {
                doctorId_dayOfWeek: {
                    doctorId,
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

        // Get booked appointments for this doctor on this date
        const bookedAppointments = await this.prisma.appointment.findMany({
            where: {
                doctorId,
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
        await this.redis.cacheSlots(doctorId, date, slots);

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
}
