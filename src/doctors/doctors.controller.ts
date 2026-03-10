import { Controller, Get, Patch, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DoctorsService } from './doctors.service';
import { CreateDoctorAvailabilityDto } from './dto/create-availability.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Doctors')
@Controller('doctors')
export class DoctorsController {
    constructor(private doctorsService: DoctorsService) { }

    @Get()
    @ApiOperation({ summary: 'Get all doctors' })
    @ApiQuery({ name: 'departmentId', required: false })
    findAll(@Query('departmentId') departmentId?: string) {
        return this.doctorsService.findAll(departmentId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get doctor by ID' })
    findOne(@Param('id') id: string) {
        return this.doctorsService.findOne(id);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update doctor info (Admin/Doctor)' })
    update(@Param('id') id: string, @Body() data: { roomNumber?: string; specialization?: string; isActive?: boolean }) {
        return this.doctorsService.update(id, data);
    }

    @Post(':id/availability')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Set doctor availability (Admin/Doctor)' })
    setAvailability(@Param('id') id: string, @Body() dto: CreateDoctorAvailabilityDto) {
        return this.doctorsService.setAvailability(id, dto);
    }

    @Get(':id/availability')
    @ApiOperation({ summary: 'Get doctor weekly availability' })
    getAvailability(@Param('id') id: string) {
        return this.doctorsService.getAvailability(id);
    }

    @Get(':id/slots')
    @ApiOperation({ summary: 'Get available slots for a date' })
    @ApiQuery({ name: 'date', required: true, example: '2026-03-10' })
    getSlots(@Param('id') id: string, @Query('date') date: string) {
        return this.doctorsService.getAvailableSlots(id, date);
    }
}
