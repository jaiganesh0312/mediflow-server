import { IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class CreateRoomDto {
    @ApiProperty({ example: 'R-101', description: 'Room number, alphanumeric with hyphens, 1-20 chars' })
    @IsString({ message: 'Room number must be a string' })
    @IsNotEmpty({ message: 'Room number is required' })
    @MaxLength(20, { message: 'Room number must be at most 20 characters' })
    @Matches(/^[A-Za-z0-9\-]+$/, { message: 'Room number must contain only letters, numbers, and hyphens' })
    @Transform(({ value }) => value?.trim().toUpperCase())
    number: string;

    @ApiProperty({ example: 'dept-uuid' })
    @IsUUID('4', { message: 'departmentId must be a valid UUID' })
    @IsNotEmpty({ message: 'Department ID is required' })
    departmentId: string;

    @ApiProperty({ example: '1', description: 'Floor number, optional' })
    @IsString({ message: 'Floor must be a string' })
    @IsOptional()
    @Transform(({ value }) => value?.trim())
    floor?: string;
}
