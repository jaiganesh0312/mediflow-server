import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Audit')
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AuditController {
    constructor(private auditService: AuditService) { }

    @Get()
    @ApiOperation({ summary: 'Search audit logs (Admin only)' })
    @ApiQuery({ name: 'userId', required: false })
    @ApiQuery({ name: 'entity', required: false })
    @ApiQuery({ name: 'action', required: false, enum: ['CREATE', 'UPDATE', 'DELETE'] })
    @ApiQuery({ name: 'startDate', required: false, example: '2026-03-01' })
    @ApiQuery({ name: 'endDate', required: false, example: '2026-03-08' })
    findAll(
        @Query() pagination: PaginationDto,
        @Query('userId') userId?: string,
        @Query('entity') entity?: string,
        @Query('action') action?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
    ) {
        return this.auditService.findAll({ ...pagination, userId, entity, action, startDate, endDate });
    }

    @Get(':entity/:entityId')
    @ApiOperation({ summary: 'Get change history for a specific entity' })
    getEntityHistory(@Param('entity') entity: string, @Param('entityId') entityId: string) {
        return this.auditService.getEntityHistory(entity, entityId);
    }
}
