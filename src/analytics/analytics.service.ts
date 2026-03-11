import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AnalyticsService {
    constructor(
        private prisma: PrismaService,
        private redis: RedisService,
    ) { }

    async getWaitTimeAnalytics(doctorId?: string, date?: string) {
        const dateObj = date ? new Date(date) : new Date();
        dateObj.setHours(0, 0, 0, 0);

        const where = {
            date: dateObj,
            status: 'COMPLETED' as const,
            calledAt: { not: null },
            ...(doctorId ? { doctorId } : {}),
        };

        const tokens = await this.prisma.token.findMany({
            where,
            select: {
                createdAt: true,
                calledAt: true,
                completedAt: true,
                doctorId: true,
                doctor: { select: { name: true } },
            },
        });

        if (tokens.length === 0) {
            return { date: dateObj, totalPatients: 0, avgWaitMin: 0, minWaitMin: 0, maxWaitMin: 0, avgConsultMin: 0 };
        }

        const waitTimes = tokens
            .filter((t) => t.calledAt)
            .map((t) => Math.round((t.calledAt!.getTime() - t.createdAt.getTime()) / 60000));

        const consultTimes = tokens
            .filter((t) => t.calledAt && t.completedAt)
            .map((t) => Math.round((t.completedAt!.getTime() - t.calledAt!.getTime()) / 60000));

        return {
            date: dateObj,
            totalPatients: tokens.length,
            avgWaitMin: waitTimes.length ? Math.round(waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length) : 0,
            minWaitMin: waitTimes.length ? Math.min(...waitTimes) : 0,
            maxWaitMin: waitTimes.length ? Math.max(...waitTimes) : 0,
            avgConsultMin: consultTimes.length ? Math.round(consultTimes.reduce((a, b) => a + b, 0) / consultTimes.length) : 0,
        };
    }

    async getDoctorLoad(date?: string) {
        const dateObj = date ? new Date(date) : new Date();
        dateObj.setHours(0, 0, 0, 0);

        const doctors = await this.prisma.doctor.findMany({
            where: { isActive: true, isDeleted: false },
            select: {
                id: true,
                name: true,
                specialization: true,
                _count: {
                    select: {
                        appointments: { where: { date: dateObj } },
                        tokens: { where: { date: dateObj } },
                    },
                },
            },
        });

        const results = await Promise.all(
            doctors.map(async (doctor) => {
                const avgTime = await this.redis.getAvgTime(doctor.id);
                const completed = await this.prisma.token.count({
                    where: { doctorId: doctor.id, date: dateObj, status: 'COMPLETED' },
                });
                const waiting = await this.prisma.token.count({
                    where: { doctorId: doctor.id, date: dateObj, status: 'WAITING' },
                });

                return {
                    doctorId: doctor.id,
                    name: doctor.name,
                    specialization: doctor.specialization,
                    appointments: doctor._count.appointments,
                    totalTokens: doctor._count.tokens,
                    completed,
                    waiting,
                    avgConsultationMin: avgTime,
                };
            }),
        );

        return { date: dateObj, doctors: results };
    }

    async getPeakHours(date?: string) {
        const dateObj = date ? new Date(date) : new Date();
        dateObj.setHours(0, 0, 0, 0);

        const tokens = await this.prisma.token.findMany({
            where: { date: dateObj },
            select: { createdAt: true },
        });

        const appointments = await this.prisma.appointment.findMany({
            where: { date: dateObj },
            select: { startTime: true },
        });

        // Count by hour
        const hourlyDistribution: Record<number, { tokens: number; appointments: number }> = {};

        for (let h = 0; h < 24; h++) {
            hourlyDistribution[h] = { tokens: 0, appointments: 0 };
        }

        tokens.forEach((t) => {
            const hour = t.createdAt.getHours();
            hourlyDistribution[hour].tokens++;
        });

        appointments.forEach((a) => {
            const hour = parseInt(a.startTime.split(':')[0], 10);
            hourlyDistribution[hour].appointments++;
        });

        const hourly = Object.entries(hourlyDistribution)
            .map(([hour, counts]) => ({
                hour: parseInt(hour, 10),
                timeSlot: `${String(hour).padStart(2, '0')}:00 - ${String(hour).padStart(2, '0')}:59`,
                ...counts,
                total: counts.tokens + counts.appointments,
            }))
            .filter((h) => h.total > 0);

        const peakHour = hourly.reduce(
            (max, h) => (h.total > max.total ? h : max),
            { hour: 0, timeSlot: '', tokens: 0, appointments: 0, total: 0 },
        );

        return { date: dateObj, peakHour, hourlyDistribution: hourly };
    }

    async getDailyReport(date?: string) {
        const dateObj = date ? new Date(date) : new Date();
        dateObj.setHours(0, 0, 0, 0);

        const [
            totalAppointments,
            bookedAppointments,
            completedAppointments,
            cancelledAppointments,
            totalTokens,
            completedTokens,
            skippedTokens,
            waitingTokens,
            newPatients,
            emergencies,
            consultations,
        ] = await Promise.all([
            this.prisma.appointment.count({ where: { date: dateObj } }),
            this.prisma.appointment.count({ where: { date: dateObj, status: 'BOOKED' } }),
            this.prisma.appointment.count({ where: { date: dateObj, status: 'COMPLETED' } }),
            this.prisma.appointment.count({ where: { date: dateObj, status: 'CANCELLED' } }),
            this.prisma.token.count({ where: { date: dateObj } }),
            this.prisma.token.count({ where: { date: dateObj, status: 'COMPLETED' } }),
            this.prisma.token.count({ where: { date: dateObj, status: 'SKIPPED' } }),
            this.prisma.token.count({ where: { date: dateObj, status: 'WAITING' } }),
            this.prisma.patient.count({
                where: {
                    createdAt: {
                        gte: dateObj,
                        lt: new Date(dateObj.getTime() + 24 * 60 * 60 * 1000),
                    },
                },
            }),
            this.prisma.token.count({ where: { date: dateObj, isEmergency: true } }),
            this.prisma.consultation.count({
                where: {
                    createdAt: {
                        gte: dateObj,
                        lt: new Date(dateObj.getTime() + 24 * 60 * 60 * 1000),
                    },
                },
            }),
        ]);

        const waitTimes = await this.getWaitTimeAnalytics(undefined, date);
        const peakHours = await this.getPeakHours(date);

        return {
            date: dateObj,
            summary: {
                appointments: {
                    total: totalAppointments,
                    booked: bookedAppointments,
                    completed: completedAppointments,
                    cancelled: cancelledAppointments,
                },
                tokens: {
                    total: totalTokens,
                    completed: completedTokens,
                    skipped: skippedTokens,
                    waiting: waitingTokens,
                },
                newPatients,
                emergencies,
                consultations,
            },
            waitTimes,
            peakHour: peakHours.peakHour,
        };
    }
}
