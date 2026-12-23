import { clinicDayRange } from '../common/clinic-time';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationDto, createPaginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class AuditService {
    constructor(private prisma: PrismaService) { }

    async findAll(query: PaginationDto & {
        userId?: string;
        entity?: string;
        action?: string;
        startDate?: string;
        endDate?: string;
    }) {
        const { page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc', userId, entity, action, startDate, endDate } = query;
        const skip = (page - 1) * limit;

        const where: any = {};
        if (userId) where.userId = userId;
        if (entity) where.entity = entity;
        if (action) where.action = action;
        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) where.createdAt.gte = clinicDayRange(startDate).gte;
            if (endDate) where.createdAt.lt = clinicDayRange(endDate).lt;
        }

        const [data, total] = await Promise.all([
            this.prisma.auditLog.findMany({
                where,
                skip,
                take: limit,
                orderBy: { [['createdAt', 'updatedAt'].includes(sortBy) ? sortBy : 'createdAt']: sortOrder },
            }),
            this.prisma.auditLog.count({ where }),
        ]);

        return createPaginatedResponse(data, total, page, limit);
    }

    async getEntityHistory(entity: string, entityId: string) {
        return this.prisma.auditLog.findMany({
            where: { entity, entityId },
            orderBy: { createdAt: 'desc' },
        });
    }
}
