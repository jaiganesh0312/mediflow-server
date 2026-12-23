import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class PaginationDto {
    @ApiPropertyOptional({ example: 1, description: 'Page number (starts from 1)', default: 1 })
    @IsInt({ message: 'Page must be a whole number' })
    @Min(1, { message: 'Page must be at least 1' })
    @IsOptional()
    @Transform(({ value }) => parseInt(value, 10))
    page?: number = 1;

    @ApiPropertyOptional({ example: 20, description: 'Items per page (1-100)', default: 20 })
    @IsInt({ message: 'Limit must be a whole number' })
    @Min(1, { message: 'Limit must be at least 1' })
    @Max(100, { message: 'Limit must be at most 100' })
    @IsOptional()
    @Transform(({ value }) => parseInt(value, 10))
    limit?: number = 20;

    @ApiPropertyOptional({ example: 'createdAt', description: 'Field to sort by' })
    @IsIn(['createdAt', 'updatedAt', 'name', 'date'])
    @IsOptional()
    sortBy?: string = 'createdAt';

    @ApiPropertyOptional({ example: 'desc', enum: ['asc', 'desc'], default: 'desc' })
    @IsIn(['asc', 'desc'])
    @IsOptional()
    sortOrder?: 'asc' | 'desc' = 'desc';
}

export interface PaginatedResponse<T> {
    success: boolean;
    timestamp: string;
    data: T[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPrevPage: boolean;
    };
}

export function createPaginatedResponse<T>(
    data: T[],
    total: number,
    page: number,
    limit: number,
): PaginatedResponse<T> {
    const totalPages = Math.ceil(total / limit);
    return {
        success: true,
        timestamp: new Date().toISOString(),
        data,
        meta: {
            total,
            page,
            limit,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
        },
    };
}

/** Prisma arguments for a page. Falls back to createdAt when the model lacks the sort field. */
export function pageArgs(query: PaginationDto, sortable: string[] = []) {
    const { page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = query;
    const field = ['createdAt', 'updatedAt', ...sortable].includes(sortBy) ? sortBy : 'createdAt';
    return { page, limit, args: { skip: (page - 1) * limit, take: limit, orderBy: { [field]: sortOrder } } };
}
