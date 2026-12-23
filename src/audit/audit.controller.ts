import { AuditQueryDto } from '../common/dto/list-queries.dto';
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
    findAll(@Query() query: AuditQueryDto) {
        return this.auditService.findAll(query);
    }

    @Get(':entity/:entityId')
    @ApiOperation({ summary: 'Get change history for a specific entity' })
    getEntityHistory(@Param('entity') entity: string, @Param('entityId') entityId: string) {
        return this.auditService.getEntityHistory(entity, entityId);
    }
}
