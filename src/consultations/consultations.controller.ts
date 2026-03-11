import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ConsultationsService } from './consultations.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Consultations')
@Controller('consultations')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ConsultationsController {
    constructor(private consultationsService: ConsultationsService) { }

    @Post()
    @Roles('DOCTOR', 'ADMIN')
    @ApiOperation({ summary: 'Create consultation (Doctor/Admin only)' })
    create(@Body() dto: CreateConsultationDto) {
        return this.consultationsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List consultations with pagination' })
    @ApiQuery({ name: 'patientId', required: false })
    @ApiQuery({ name: 'doctorId', required: false })
    findAll(
        @Query() pagination: PaginationDto,
        @Query('patientId') patientId?: string,
        @Query('doctorId') doctorId?: string,
    ) {
        return this.consultationsService.findAll({ ...pagination, patientId, doctorId });
    }

    @Get('patient/:patientId/history')
    @ApiOperation({ summary: 'Get patient consultation history' })
    getPatientHistory(@Param('patientId') patientId: string, @Query() pagination: PaginationDto) {
        return this.consultationsService.getPatientHistory(patientId, pagination);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get consultation details' })
    findOne(@Param('id') id: string) {
        return this.consultationsService.findOne(id);
    }
}
