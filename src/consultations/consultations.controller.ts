import { assertOwn, AuthUser } from '../auth/ownership';
import { ConsultationQueryDto } from '../common/dto/list-queries.dto';
import { Controller, Get, Post, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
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
@Roles('DOCTOR', 'ADMIN')
@ApiBearerAuth()
export class ConsultationsController {
    constructor(private consultationsService: ConsultationsService) { }

    @Post()
    @Roles('DOCTOR', 'ADMIN')
    @ApiOperation({ summary: 'Create consultation (User/Admin only)' })
    create(@Body() dto: CreateConsultationDto, @Req() req: { user: AuthUser }) {
        return this.consultationsService.create(dto, req.user);
    }

    @Get()
    @ApiOperation({ summary: 'List consultations with pagination' })
    findAll(@Query() query: ConsultationQueryDto) {
        return this.consultationsService.findAll(query);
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
