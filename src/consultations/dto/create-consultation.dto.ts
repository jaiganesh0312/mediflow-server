import { IsNotEmpty, IsOptional, IsString, IsUUID, IsArray, MaxLength, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateFormat } from '../../common/validators/custom-validators';

export class CreateConsultationDto {
    @ApiProperty({ example: 'appointment-uuid', required: false })
    @IsUUID('4', { message: 'appointmentId must be a valid UUID' })
    @IsOptional()
    appointmentId?: string;

    @ApiProperty({ example: 'token-uuid', required: false })
    @IsUUID('4', { message: 'tokenId must be a valid UUID' })
    @IsOptional()
    tokenId?: string;

    @ApiProperty({ example: 'patient-uuid' })
    @IsUUID('4', { message: 'patientId must be a valid UUID' })
    @IsNotEmpty({ message: 'Patient ID is required' })
    patientId: string;

    @ApiProperty({ example: 'doctor-uuid' })
    @IsUUID('4', { message: 'doctorId must be a valid UUID' })
    @IsNotEmpty({ message: 'Doctor ID is required' })
    doctorId: string;

    @ApiPropertyOptional({ example: 'Acute bronchitis' })
    @IsString()
    @IsOptional()
    @MaxLength(500, { message: 'Diagnosis must be at most 500 characters' })
    @Transform(({ value }) => value?.trim())
    diagnosis?: string;

    @ApiPropertyOptional({ example: ['Cough', 'Fever', 'Body ache'] })
    @IsArray({ message: 'Symptoms must be an array of strings' })
    @IsString({ each: true })
    @IsOptional()
    symptoms?: string[];

    @ApiPropertyOptional({ example: 'Patient presented with persistent cough for 3 days' })
    @IsString()
    @IsOptional()
    @MaxLength(2000, { message: 'Notes must be at most 2000 characters' })
    @Transform(({ value }) => value?.trim())
    notes?: string;

    @ApiPropertyOptional({ example: '2026-03-15', description: 'YYYY-MM-DD format' })
    @IsDateFormat()
    @IsOptional()
    followUpDate?: string;

    @ApiPropertyOptional({
        example: { bp: '120/80', pulse: 72, temp: 98.6, weight: 70, height: 175, spo2: 98 },
        description: 'Patient vitals',
    })
    @IsObject({ message: 'Vitals must be an object' })
    @IsOptional()
    vitals?: Record<string, any>;
}
