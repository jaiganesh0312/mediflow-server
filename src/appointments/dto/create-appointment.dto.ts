import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateFormat, IsFutureDate, IsTimeFormat } from '../../common/validators/custom-validators';

export class CreateAppointmentDto {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @IsUUID('4', { message: 'patientId must be a valid UUID' })
    @IsNotEmpty({ message: 'Patient ID is required' })
    patientId: string;

    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @IsUUID('4', { message: 'doctorId must be a valid UUID' })
    @IsNotEmpty({ message: 'Doctor ID is required' })
    doctorId: string;

    @ApiProperty({ example: '2026-03-10', description: 'YYYY-MM-DD, must not be in the past' })
    @IsDateFormat()
    @IsFutureDate()
    @IsNotEmpty({ message: 'Appointment date is required' })
    date: string;

    @ApiProperty({ example: '09:00', description: 'HH:mm format (00:00 - 23:59)' })
    @IsTimeFormat()
    @IsNotEmpty({ message: 'Start time is required' })
    startTime: string;

    @ApiProperty({ example: '09:15', description: 'HH:mm format (00:00 - 23:59)' })
    @IsTimeFormat()
    @IsNotEmpty({ message: 'End time is required' })
    endTime: string;

    @ApiProperty({ example: 'General checkup', required: false, description: 'Max 1000 chars' })
    @IsString({ message: 'Notes must be a string' })
    @IsOptional()
    @MaxLength(1000, { message: 'Notes must be at most 1000 characters' })
    @Transform(({ value }) => value?.trim())
    notes?: string;
}
