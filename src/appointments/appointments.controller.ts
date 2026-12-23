import { assertOwn, AuthUser } from '../auth/ownership';
import { AppointmentQueryDto } from '../common/dto/list-queries.dto';
import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Appointments')
@Controller('appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AppointmentsController {
    constructor(private appointmentsService: AppointmentsService) { }

    @Post()
    @Roles('RECEPTIONIST', 'ADMIN')
    @ApiOperation({ summary: 'Book a new appointment (Receptionist/Admin)' })
    create(@Body() dto: CreateAppointmentDto) {
        return this.appointmentsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List appointments' })
    findAll(@Query() query: AppointmentQueryDto) {
        return this.appointmentsService.findAll(query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get appointment details' })
    findOne(@Param('id') id: string) {
        return this.appointmentsService.findOne(id);
    }

    @Patch(':id/cancel')
    @Roles('ADMIN', 'RECEPTIONIST', 'DOCTOR')
    @ApiOperation({ summary: 'Cancel an appointment' })
    cancel(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        return this.appointmentsService.cancel(id, req.user);
    }

    @Patch(':id/complete')
    @Roles('ADMIN', 'DOCTOR')
    @ApiOperation({ summary: 'Mark appointment as completed (Doctor/Admin)' })
    complete(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        return this.appointmentsService.complete(id, req.user);
    }
}
