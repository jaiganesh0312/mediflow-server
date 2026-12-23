import { assertOwn, AuthUser } from '../auth/ownership';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { PaginationDto } from '../common/dto/pagination.dto';
import { UserQueryDto } from '../common/dto/list-queries.dto';
import { Controller, Get, Patch, Post, Body, Param, Query, UseGuards, Delete, Req, ForbiddenException } from '@nestjs/common';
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
    findAllAdmin(@Query() query: PaginationDto) {
        return this.usersService.findAllAdmin(query);
    }

    @Patch(':id/reset-password')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Reset a user\'s password (Admin only)' })
    resetPassword(@Param('id') id: string, @Body() body: ResetPasswordDto) {
        return this.usersService.adminChangePassword(id, body.newPassword);
    }

    @Patch(':id/toggle-active')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Block/unblock a user (Admin only)' })
    toggleActive(@Param('id') id: string, @Req() req: { user: AuthUser }) {
        if (id === req.user.id) throw new ForbiddenException('You cannot block your own account');
        return this.usersService.toggleUserActive(id);
    }

    // ─── General Endpoints ──────────────────────────────────────────

    @Get()
    @ApiOperation({ summary: 'Get all doctors (users with role=DOCTOR by default, pass role=ALL for all staff)' })
    findAll(@Query() query: UserQueryDto) {
        return this.usersService.findAll(query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get doctor by ID' })
    findOne(@Param('id') id: string) {
        return this.usersService.findOne(id);
    }

    @Patch(':id')
    @Roles('ADMIN', 'DOCTOR')
    @ApiOperation({ summary: 'Update doctor profile (Admin/Doctor)' })
    update(@Param('id') id: string, @Body() data: UpdateUserDto, @Req() req: { user: AuthUser }) {
        assertOwn(req.user, id);
        if (data.isActive === false && id === req.user.id) {
            throw new ForbiddenException('You cannot block your own account');
        }
        if (data.isActive !== undefined && req.user.role !== 'ADMIN') {
            throw new ForbiddenException('Only an admin can activate or deactivate accounts');
        }
        return this.usersService.update(id, data);
    }

    @Post(':id/availability')
    @Roles('ADMIN', 'DOCTOR')
    @ApiOperation({ summary: 'Set doctor availability schedule (Admin/Doctor)' })
    setAvailability(@Param('id') id: string, @Body() dto: CreateUserAvailabilityDto, @Req() req: { user: AuthUser }) {
        assertOwn(req.user, id);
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
