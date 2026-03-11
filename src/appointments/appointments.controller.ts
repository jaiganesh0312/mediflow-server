import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Appointments')
@Controller('appointments')
export class AppointmentsController {
    constructor(private appointmentsService: AppointmentsService) { }

    @Post()
    @ApiOperation({ summary: 'Book a new appointment' })
    create(@Body() dto: CreateAppointmentDto) {
        return this.appointmentsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List appointments' })
    @ApiQuery({ name: 'doctorId', required: false })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-10' })
    @ApiQuery({ name: 'status', required: false, enum: ['BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'] })
    findAll(
        @Query('doctorId') doctorId?: string,
        @Query('date') date?: string,
        @Query('status') status?: string,
    ) {
        return this.appointmentsService.findAll(doctorId, date, status);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get appointment details' })
    findOne(@Param('id') id: string) {
        return this.appointmentsService.findOne(id);
    }

    @Patch(':id/cancel')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'RECEPTIONIST', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Cancel an appointment' })
    cancel(@Param('id') id: string) {
        return this.appointmentsService.cancel(id);
    }

    @Patch(':id/complete')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Mark appointment as completed (Doctor/Admin)' })
    complete(@Param('id') id: string) {
        return this.appointmentsService.complete(id);
    }
}
