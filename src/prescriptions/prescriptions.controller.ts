import { assertOwn, AuthUser } from '../auth/ownership';
import { Controller, Get, Post, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PrescriptionsService } from './prescriptions.service';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Prescriptions')
@Controller('prescriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('DOCTOR', 'ADMIN')
@ApiBearerAuth()
export class PrescriptionsController {
    constructor(private prescriptionsService: PrescriptionsService) { }

    @Post()
    @Roles('DOCTOR', 'ADMIN')
    @ApiOperation({ summary: 'Create prescription (User/Admin only)' })
    create(@Body() dto: CreatePrescriptionDto, @Req() req: { user: AuthUser }) {
        return this.prescriptionsService.create(dto, req.user);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get prescription details' })
    findOne(@Param('id') id: string) {
        return this.prescriptionsService.findOne(id);
    }

    @Get('consultation/:consultationId')
    @ApiOperation({ summary: 'Get prescriptions by consultation' })
    findByConsultation(@Param('consultationId') consultationId: string) {
        return this.prescriptionsService.findByConsultation(consultationId);
    }

    @Get('patient/:patientId')
    @ApiOperation({ summary: 'Get patient prescription history' })
    findByPatient(@Param('patientId') patientId: string, @Query() pagination: PaginationDto) {
        return this.prescriptionsService.findByPatient(patientId, pagination);
    }
}
