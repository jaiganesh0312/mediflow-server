import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from './pagination.dto';
import { IsDateFormat } from '../validators/custom-validators';

export class RoomQueryDto extends PaginationDto {
    @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
}

export class UserQueryDto extends RoomQueryDto {
    @ApiPropertyOptional({ enum: ['DOCTOR', 'RECEPTIONIST', 'ADMIN', 'ALL'] })
    @IsOptional() @IsIn(['DOCTOR', 'RECEPTIONIST', 'ADMIN', 'ALL']) role?: string;
}

export class PatientQueryDto extends PaginationDto {
    @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
}

export class AppointmentQueryDto extends PaginationDto {
    @ApiPropertyOptional() @IsOptional() @IsString() userId?: string;
    @ApiPropertyOptional() @IsOptional() @IsDateFormat() date?: string;
    @ApiPropertyOptional()
    @IsOptional() @IsIn(['BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']) status?: string;
}

export class ConsultationQueryDto extends PaginationDto {
    @ApiPropertyOptional() @IsOptional() @IsString() patientId?: string;
    @ApiPropertyOptional() @IsOptional() @IsString() userId?: string;
}

export class NotificationQueryDto extends PaginationDto {
    // Read from the raw object: implicit conversion would turn "false" into true
    @ApiPropertyOptional()
    @IsOptional()
    @Transform(({ obj }) => obj.unreadOnly === 'true' || obj.unreadOnly === true)
    @IsBoolean()
    unreadOnly?: boolean;
}

export class AuditQueryDto extends PaginationDto {
    @ApiPropertyOptional() @IsOptional() @IsString() userId?: string;
    @ApiPropertyOptional() @IsOptional() @IsString() entity?: string;
    @ApiPropertyOptional() @IsOptional() @IsString() action?: string;
    @ApiPropertyOptional() @IsOptional() @IsDateFormat() startDate?: string;
    @ApiPropertyOptional() @IsOptional() @IsDateFormat() endDate?: string;
}
