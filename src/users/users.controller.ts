import { Controller, Get, Patch, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserAvailabilityDto } from './dto/create-availability.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Users')
@Controller('users')
export class UsersController {
    constructor(private usersService: UsersService) { }

    @Get()
    @ApiOperation({ summary: 'Get all doctors (users with role=DOCTOR by default, pass role=ALL for all staff)' })
    @ApiQuery({ name: 'departmentId', required: false })
    @ApiQuery({ name: 'role', required: false, enum: [...Object.values(UserRole), 'ALL'], description: 'Filter by role. Defaults to DOCTOR.' })
    findAll(
        @Query('departmentId') departmentId?: string,
        @Query('role') role?: string,
    ) {
        return this.usersService.findAll(departmentId, role);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get doctor by ID' })
    findOne(@Param('id') id: string) {
        return this.usersService.findOne(id);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update doctor profile (Admin/Doctor)' })
    update(@Param('id') id: string, @Body() data: { roomNumber?: string; specialization?: string; isActive?: boolean }) {
        return this.usersService.update(id, data);
    }

    @Post(':id/availability')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'DOCTOR')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Set doctor availability schedule (Admin/Doctor)' })
    setAvailability(@Param('id') id: string, @Body() dto: CreateUserAvailabilityDto) {
        return this.usersService.setAvailability(id, dto);
    }

    @Get(':id/availability')
    @ApiOperation({ summary: 'Get doctor weekly availability schedule' })
    getAvailability(@Param('id') id: string) {
        return this.usersService.getAvailability(id);
    }

    @Get(':id/slots')
    @ApiOperation({ summary: 'Get available appointment slots for a doctor on a given date' })
    @ApiQuery({ name: 'date', required: true, example: '2026-03-10' })
    getSlots(@Param('id') id: string, @Query('date') date: string) {
        return this.usersService.getAvailableSlots(id, date);
    }
}
