import { Controller, Patch, Get, Post, Body, Param, Query, UseGuards, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Rooms')
@Controller('rooms')
export class RoomsController {
    constructor(private roomsService: RoomsService) { }

    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Create a new room (Admin only)' })
    create(@Body() dto: CreateRoomDto) {
        return this.roomsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'Get all rooms' })
    @ApiQuery({ name: 'departmentId', required: false })
    findAll(@Query('departmentId') departmentId?: string) {
        return this.roomsService.findAll(departmentId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get room by ID' })
    findOne(@Param('id') id: string) {
        return this.roomsService.findOne(id);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @ApiBearerAuth()
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Soft delete (Admin only)' })
    remove(@Param('id') id: string) {
        return this.roomsService.remove(id);
    }

    @Patch(':id/restore')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @ApiBearerAuth()
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Restore a soft-deleted record (Admin only)' })
    restore(@Param('id') id: string) {
        return this.roomsService.restore(id);
    }
}
