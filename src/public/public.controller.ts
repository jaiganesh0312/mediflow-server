import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { startOfClinicDay } from '../common/clinic-time';
import { OtpService } from './otp.service';
import { PublicBookingDto, SendOtpDto } from './public-booking.dto';

const DOCTOR = { role: 'DOCTOR', isActive: true, isDeleted: false } as const;

// No login here: never return staff contact details or patient records
@ApiTags('Public')
@Controller('public')
export class PublicController {
    constructor(
        private prisma: PrismaService,
        private users: UsersService,
        private appointments: AppointmentsService,
        private otp: OtpService,
    ) { }

    @Get('doctors')
    @ApiOperation({ summary: 'List doctors' })
    doctors() {
        return this.prisma.user.findMany({
            where: DOCTOR,
            select: { id: true, name: true, specialization: true, department: { select: { id: true, name: true } } },
            orderBy: { name: 'asc' },
        });
    }

    @Get('doctors/:id/slots')
    @ApiOperation({ summary: 'Slots for a doctor on a date' })
    async slots(@Param('id') id: string, @Query('date') date: string) {
        await this.requireDoctor(id);
        return this.users.getAvailableSlots(id, date);
    }

    @Post('otp')
    @Throttle({ default: { limit: 3, ttl: 60000 } })
    @ApiOperation({ summary: 'Text a booking code to a phone' })
    sendOtp(@Body() dto: SendOtpDto) {
        return this.otp.send(dto.phone);
    }

    @Post('appointments')
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    @ApiOperation({ summary: 'Book an appointment as a patient' })
    async book(@Body() dto: PublicBookingDto) {
        await this.requireDoctor(dto.userId);
        await this.otp.verify(dto.phone, dto.otp);

        const { slots } = (await this.users.getAvailableSlots(dto.userId, dto.date)) as any;
        const slot = slots.find((s: any) => s.startTime === dto.startTime && s.available);
        const [h, m] = dto.startTime.split(':').map(Number);
        const startsAt = startOfClinicDay(dto.date).getTime() + (h * 60 + m) * 60000;
        if (!slot || startsAt <= Date.now()) throw new BadRequestException('Slot is not available');

        // An existing record is reused by phone and never overwritten
        const patient = await this.prisma.patient.upsert({
            where: { phone: dto.phone },
            update: {},
            create: { name: dto.name, phone: dto.phone },
        });
        if (patient.isDeleted) throw new BadRequestException('Please contact reception to book');

        const { id } = await this.appointments.create({
            patientId: patient.id, userId: dto.userId, date: dto.date,
            startTime: slot.startTime, endTime: slot.endTime,
        });
        await this.otp.consume(dto.phone);
        return { id, date: dto.date, startTime: slot.startTime, endTime: slot.endTime };
    }

    private async requireDoctor(id: string) {
        const doctor = await this.prisma.user.findFirst({ where: { id, ...DOCTOR } });
        if (!doctor) throw new NotFoundException('Doctor not found');
    }
}
