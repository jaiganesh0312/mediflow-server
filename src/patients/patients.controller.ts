import { PatientQueryDto } from '../common/dto/list-queries.dto';
import { Controller, Patch, Get, Post, Body, Param, Query, UseGuards, Delete } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PatientsService } from './patients.service';
import { CreatePatientDto } from './dto/create-patient.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Patients')
@Controller('patients')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PatientsController {
    constructor(private patientsService: PatientsService) { }

    @Post()
    @Roles('RECEPTIONIST', 'ADMIN')
    @ApiOperation({ summary: 'Register a new patient (Receptionist/Admin)' })
    create(@Body() dto: CreatePatientDto) {
        return this.patientsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'Get all patients' })
    findAll(@Query() query: PatientQueryDto) {
        return this.patientsService.findAll(query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get patient by ID with history' })
    findOne(@Param('id') id: string) {
        return this.patientsService.findOne(id);
    }

    @Delete(':id')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Soft delete (Admin only)' })
    remove(@Param('id') id: string) {
        return this.patientsService.remove(id);
    }

    @Patch(':id/restore')
    @Roles('ADMIN')
    @ApiOperation({ summary: 'Restore a soft-deleted record (Admin only)' })
    restore(@Param('id') id: string) {
        return this.patientsService.restore(id);
    }
}
