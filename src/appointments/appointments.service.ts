import { clinicDate } from '../common/clinic-time';
import { assertOwn, AuthUser } from '../auth/ownership';
import { PaginationDto, createPaginatedResponse, pageArgs } from '../common/dto/pagination.dto';
import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { KafkaService } from '../kafka/kafka.service';
import { RedisService } from '../redis/redis.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { QueueGateway } from '../gateway/queue.gateway';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AppointmentsService {
    constructor(
        private prisma: PrismaService,
        private kafka: KafkaService,
        private redis: RedisService,
        private gateway: QueueGateway,
        private notifications: NotificationsService,
    ) { }

    async create(dto: CreateAppointmentDto) {
        // Verify user exists
        const user = await this.prisma.user.findUnique({ where: { id: dto.userId, role: 'DOCTOR', isDeleted: false } });
        if (!user) throw new NotFoundException('Doctor not found');
        if (!user.isActive) throw new BadRequestException('Doctor is blocked and cannot take new appointments');

        // Verify patient exists
        const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId, isDeleted: false } });
        if (!patient) throw new NotFoundException('Patient not found');

        if (dto.startTime >= dto.endTime) throw new BadRequestException('startTime must be before endTime');
        const dateObj = new Date(dto.date);
        if (isNaN(dateObj.getTime())) throw new BadRequestException('date must be YYYY-MM-DD');
        if (dto.date < clinicDate()) throw new BadRequestException('Cannot book an appointment in the past');

        const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
        const availability = await this.prisma.userAvailability.findUnique({
            where: { userId_dayOfWeek: { userId: dto.userId, dayOfWeek: dayNames[dateObj.getUTCDay()] as any } },
        });
        if (!availability || !availability.isActive) {
            throw new BadRequestException('Doctor is not available on this day');
        }
        if (dto.startTime < availability.startTime || dto.endTime > availability.endTime) {
            throw new BadRequestException(`Outside doctor's hours (${availability.startTime}-${availability.endTime})`);
        }

        // Serializable, so two requests can't take the same slot
        const appointment = await this.prisma.$transaction(async (tx) => {
            // Check for slot conflicts
            const conflicting = await tx.appointment.findFirst({
                where: {
                    userId: dto.userId,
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

            return await tx.appointment.create({
                data: {
                    patientId: dto.patientId,
                    userId: dto.userId,
                    date: dateObj,
                    startTime: dto.startTime,
                    endTime: dto.endTime,
                    notes: dto.notes,
                },
                include: {
                    patient: { select: { name: true, phone: true } },
                    user: { select: { name: true, specialization: true } },
                },
            });
        }, { isolationLevel: 'Serializable' }).catch((error) => {
            // Conflicts found at commit arrive as a raw adapter error, without P2034
            if (error.code === 'P2034' || error.cause?.kind === 'TransactionWriteConflict') throw new ConflictException('Slot was just taken, please retry');
            throw error;
        });

        // Invalidate slot cache
        await this.redis.invalidateSlots(dto.userId, dto.date);

        this.gateway.emitAppointmentBooked({
            id: appointment.id, userId: dto.userId, date: dto.date,
            startTime: dto.startTime, endTime: dto.endTime,
        });
        await this.notifications.notify({
            userId: dto.userId,
            type: 'APPOINTMENT_BOOKED',
            title: 'New appointment',
            message: `${appointment.patient.name} on ${dto.date} at ${dto.startTime}`,
            metadata: { appointmentId: appointment.id },
        });

        // Emit Kafka event
        await this.kafka.emit('appointment.booked', {
            id: appointment.id,
            patientId: dto.patientId,
            userId: dto.userId,
            patientName: appointment.patient.name,
            userName: appointment.user.name,
            date: dto.date,
            startTime: dto.startTime,
            endTime: dto.endTime,
            timestamp: new Date().toISOString(),
        });

        return appointment;
    }

    async findAll(query: PaginationDto & { userId?: string; date?: string; status?: string }) {
        const { userId, date, status } = query;
        const { page, limit, args } = pageArgs(query, ['date']);
        const options = {
            where: {
                ...(userId ? { userId } : {}),
                ...(date ? { date: new Date(date) } : {}),
                ...(status ? { status: status as any } : {}),
            },
            include: {
                patient: { select: { name: true, phone: true } },
                user: { select: { name: true, specialization: true } },
            },
        };
        const [data, total] = await Promise.all([
            this.prisma.appointment.findMany({ ...options, ...args }),
            this.prisma.appointment.count({ where: options.where }),
        ]);
        return createPaginatedResponse(data, total, page, limit);
    }

    async findOne(id: string) {
        const appointment = await this.prisma.appointment.findUnique({
            where: { id },
            include: {
                patient: true,
                user: { select: { id: true, name: true, specialization: true, roomNumber: true } },
            },
        });
        if (!appointment) throw new NotFoundException('Appointment not found');
        return appointment;
    }

    async cancel(id: string, actor: AuthUser) {
        const appointment = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appointment) throw new NotFoundException('Appointment not found');
        assertOwn(actor, appointment.userId);
        if (appointment.status !== 'BOOKED') {
            throw new BadRequestException('Only booked appointments can be cancelled');
        }

        const updated = await this.prisma.appointment.update({
            where: { id },
            data: { status: 'CANCELLED' },
            include: {
                patient: { select: { name: true } },
                user: { select: { name: true } },
            },
        });

        // Invalidate slot cache so the slot becomes available again
        await this.redis.invalidateSlots(appointment.userId, appointment.date.toISOString().split('T')[0]);

        const date = appointment.date.toISOString().split('T')[0];
        this.gateway.emitAppointmentCancelled({
            id, userId: appointment.userId, date, startTime: appointment.startTime,
        });
        await this.notifications.notify({
            userId: appointment.userId,
            type: 'APPOINTMENT_CANCELLED',
            title: 'Appointment cancelled',
            message: `${updated.patient.name} on ${date} at ${appointment.startTime}`,
            metadata: { appointmentId: id },
        });

        await this.kafka.emit('appointment.cancelled', {
            id: updated.id,
            patientId: updated.patientId,
            userId: updated.userId,
            patientName: updated.patient.name,
            userName: updated.user.name,
            date,
            startTime: updated.startTime,
            endTime: updated.endTime,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }

    async complete(id: string, actor: AuthUser) {
        const appointment = await this.prisma.appointment.findUnique({ where: { id } });
        if (!appointment) throw new NotFoundException('Appointment not found');
        assertOwn(actor, appointment.userId);
        if (appointment.status !== 'BOOKED') {
            throw new BadRequestException('Only booked appointments can be completed');
        }

        const updated = await this.prisma.appointment.update({
            where: { id },
            data: { status: 'COMPLETED' },
            include: {
                patient: { select: { name: true } },
                user: { select: { name: true } },
            },
        });

        await this.kafka.emit('appointment.completed', {
            id: updated.id,
            patientId: updated.patientId,
            userId: updated.userId,
            patientName: updated.patient.name,
            userName: updated.user.name,
            date: updated.date.toISOString().split('T')[0],
            startTime: updated.startTime,
            endTime: updated.endTime,
            timestamp: new Date().toISOString(),
        });

        return updated;
    }
}
