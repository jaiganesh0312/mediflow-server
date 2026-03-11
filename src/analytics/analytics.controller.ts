import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Analytics')
@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DOCTOR')
@ApiBearerAuth()
export class AnalyticsController {
    constructor(private analyticsService: AnalyticsService) { }

    @Get('wait-times')
    @ApiOperation({ summary: 'Get wait time analytics' })
    @ApiQuery({ name: 'doctorId', required: false })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getWaitTimes(@Query('doctorId') doctorId?: string, @Query('date') date?: string) {
        return this.analyticsService.getWaitTimeAnalytics(doctorId, date);
    }

    @Get('doctor-load')
    @ApiOperation({ summary: 'Get doctor load distribution' })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getDoctorLoad(@Query('date') date?: string) {
        return this.analyticsService.getDoctorLoad(date);
    }

    @Get('peak-hours')
    @ApiOperation({ summary: 'Get peak hours analysis' })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getPeakHours(@Query('date') date?: string) {
        return this.analyticsService.getPeakHours(date);
    }

    @Get('daily-report')
    @ApiOperation({ summary: 'Get comprehensive daily report' })
    @ApiQuery({ name: 'date', required: false, example: '2026-03-08' })
    getDailyReport(@Query('date') date?: string) {
        return this.analyticsService.getDailyReport(date);
    }
}
