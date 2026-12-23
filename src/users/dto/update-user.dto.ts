import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateUserDto {
    @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) roomNumber?: string;
    @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) specialization?: string;
    @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
