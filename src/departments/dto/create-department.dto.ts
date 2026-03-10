import { IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class CreateDepartmentDto {
    @ApiProperty({ example: 'Cardiology', description: 'Unique department name, 2-100 chars' })
    @IsString({ message: 'Name must be a string' })
    @IsNotEmpty({ message: 'Department name is required' })
    @MinLength(2, { message: 'Department name must be at least 2 characters' })
    @MaxLength(100, { message: 'Department name must be at most 100 characters' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @ApiProperty({ example: 'Heart and cardiovascular care', required: false, description: 'Max 500 chars' })
    @IsString({ message: 'Description must be a string' })
    @IsOptional()
    @MaxLength(500, { message: 'Description must be at most 500 characters' })
    @Transform(({ value }) => value?.trim())
    description?: string;
}
