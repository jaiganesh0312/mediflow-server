import { Controller, Get, Patch, Post, Body, Param, Query, UseGuards, Delete, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserAvailabilityDto } from './dto/create-availability.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '@prisma/client';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
    constructor(private usersService: UsersService) { }

    // ─── Admin-Only Endpoints ───────────────────────────────────────

    @Get('admin/all')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Get all users including inactive (Admin only)' })
    findAllAdmin() {
        return this.usersService.findAllAdmin();
    }

    @Patch(':id/reset-password')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Reset a user\'s password (Admin only)' })
    resetPassword(@Param('id') id: string, @Body() body: { newPassword: string }) {
        return this.usersService.adminChangePassword(id, body.newPassword);
    }

    @Patch(':id/toggle-active')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Block/unblock a user (Admin only)' })
    toggleActive(@Param('id') id: string) {
        return this.usersService.toggleUserActive(id);
    }

    // ─── General Endpoints ──────────────────────────────────────────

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
    @Roles('ADMIN', 'DOCTOR')
    @ApiOperation({ summary: 'Update doctor profile (Admin/Doctor)' })
    update(@Param('id') id: string, @Body() data: { roomNumber?: string; specialization?: string; isActive?: boolean }) {
        return this.usersService.update(id, data);
    }

    @Post(':id/availability')
    @Roles('ADMIN', 'DOCTOR')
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

    @Delete(':id')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Soft delete (Admin only)' })
    remove(@Param('id') id: string, @Req() req: any) {
        return this.usersService.remove(id, req.user.id);
    }

    @Patch(':id/restore')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Restore a soft-deleted record (Admin only)' })
    restore(@Param('id') id: string) {
        return this.usersService.restore(id);
    }
}
