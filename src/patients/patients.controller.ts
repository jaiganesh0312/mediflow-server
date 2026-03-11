import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { PatientsService } from './patients.service';
import { CreatePatientDto } from './dto/create-patient.dto';

@ApiTags('Patients')
@Controller('patients')
export class PatientsController {
    constructor(private patientsService: PatientsService) { }

    @Post()
    @ApiOperation({ summary: 'Register a new patient' })
    create(@Body() dto: CreatePatientDto) {
        return this.patientsService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'Get all patients' })
    @ApiQuery({ name: 'search', required: false })
    findAll(@Query('search') search?: string) {
        return this.patientsService.findAll(search);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get patient by ID with history' })
    findOne(@Param('id') id: string) {
        return this.patientsService.findOne(id);
    }
}
