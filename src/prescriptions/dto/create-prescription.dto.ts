import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class CreatePrescriptionDto {
    @ApiProperty({ example: 'consultation-uuid' })
    @IsUUID('4', { message: 'consultationId must be a valid UUID' })
    @IsNotEmpty({ message: 'Consultation ID is required' })
    consultationId: string;

    @ApiProperty({ example: 'Amoxicillin' })
    @IsString({ message: 'Medicine name must be a string' })
    @IsNotEmpty({ message: 'Medicine name is required' })
    @MaxLength(200, { message: 'Medicine name must be at most 200 characters' })
    @Transform(({ value }) => value?.trim())
    medicineName: string;

    @ApiProperty({ example: '500mg' })
    @IsString({ message: 'Dosage must be a string' })
    @IsNotEmpty({ message: 'Dosage is required' })
    @MaxLength(100, { message: 'Dosage must be at most 100 characters' })
    dosage: string;

    @ApiProperty({ example: '3 times a day' })
    @IsString({ message: 'Frequency must be a string' })
    @IsNotEmpty({ message: 'Frequency is required' })
    @MaxLength(200, { message: 'Frequency must be at most 200 characters' })
    frequency: string;

    @ApiProperty({ example: '7 days' })
    @IsString({ message: 'Duration must be a string' })
    @IsNotEmpty({ message: 'Duration is required' })
    @MaxLength(100, { message: 'Duration must be at most 100 characters' })
    duration: string;

    @ApiPropertyOptional({ example: 'Take after meals with water' })
    @IsString()
    @IsOptional()
    @MaxLength(500, { message: 'Instructions must be at most 500 characters' })
    @Transform(({ value }) => value?.trim())
    instructions?: string;
}
