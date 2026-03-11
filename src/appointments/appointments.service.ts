import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import { RedisService } from '../redis/redis.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';

@Injectable()
export class AppointmentsService {
    constructor(
        private prisma: PrismaService,
        private kafka: KafkaService,
        private redis: RedisService,
    ) { }

    async create(dto: CreateAppointmentDto) {
        // Verify doctor exists
        const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId } });
        if (!doctor) throw new NotFoundException('Doctor not found');

        // Verify patient exists
        const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
        if (!patient) throw new NotFoundException('Patient not found');

        const dateObj = new Date(dto.date);

        // Check for slot conflicts
        const conflicting = await this.prisma.appointment.findFirst({
            where: {
                doctorId: dto.doctorId,
                date: dateObj,
                status: 'BOOKED',
                OR: [
                    {
                        // New appointment starts during existing one
                        startTime: { lte: dto.startTime },
                        endTime: { gt: dto.startTime },
                    },
                    {
                        // New appointment ends during existing one
                        startTime: { lt: dto.endTime },
                        endTime: { gte: dto.endTime },
                    },
                    {
                        // New appointment completely contains existing one
                        startTime: { gte: dto.startTime },
                        endTime: { lte: dto.endTime },
                    },
                ],
            },
        });

        if (conflicting) {
            throw new ConflictException(
                `Slot conflict: Doctor already has an appointment from ${conflicting.startTime} to ${conflicting.endTime}`,
            );
        }

        const appointment = await this.prisma.appointment.create({
            data: {
                patientId: dto.patientId,
                doctorId: dto.doctorId,
                date: dateObj,
                startTime: dto.startTime,
                endTime: dto.endTime,
                notes: dto.notes,
            },
            include: {
                patient: { select: { name: true, phone: true } },
                doctor: { select: { name: true, specialization: true } },
            },
        });

        // Invalidate slot cache
        await this.redis.invalidateSlots(dto.doctorId, dto.date);

        // Emit Kafka event
        await this.kafka.emit('appointment.booked', {
            id: appointment.id,
            patientName: appointment.patient.name,
            doctorName: appointment.doctor.name,
            date: dto.date,
            startTime: dto.startTime,
            endTime: dto.endTime,
            timestamp: new Date().toISOString(),
        });

        return appointment;
    }

    async findAll(doctorId?: string, date?: string, status?: string) {
        return this.prisma.appointment.findMany({
            where: {
                ...(doctorId ? { doctorId } : {}),
                ...(date ? { date: new Date(date) } : {}),
                ...(status ? { status: status as any } : {}),
            },
            include: {
                patient: { select: { name: true, phone: true } },
                doctor: { select: { name: true, specialization: true } },
            },
            orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        });
    }

    async findOne(id: string) {
        const appointment = await this.prisma.appointment.findUnique({
            where: { id },
            include: {
                patient: true,
                doctor: { select: { id: true, name: true, specialization: true, roomNumber: true } },
            },
        });
        if (!appointment) throw new NotFoundException('Appointment not found');
        return appointment;
    }

    async cancel(id: string) {
        const appointment = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appointment) throw new NotFoundException('Appointment not found');
        if (appointment.status !== 'BOOKED') {
            throw new BadRequestException('Only booked appointments can be cancelled');
        }

        const updated = await this.prisma.appointment.update({
            where: { id },
            data: { status: 'CANCELLED' },
            include: {
                patient: { select: { name: true } },
                doctor: { select: { name: true } },
            },
        });

        // Invalidate slot cache so the slot becomes available again
        await this.redis.invalidateSlots(appointment.doctorId, appointment.date.toISOString().split('T')[0]);

        await this.kafka.emit('appointment.cancelled', {
            id: updated.id,
            patientName: updated.patient.name,
            doctorName: updated.doctor.name,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async complete(id: string) {
        const appointment = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appointment) throw new NotFoundException('Appointment not found');
        if (appointment.status !== 'BOOKED') {
            throw new BadRequestException('Only booked appointments can be completed');
        }

        return this.prisma.appointment.update({
            where: { id },
            data: { status: 'COMPLETED' },
        });
    }
}
