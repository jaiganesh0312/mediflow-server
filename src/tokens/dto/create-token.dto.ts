import { IsBoolean, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTokenDto {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @IsUUID('4', { message: 'patientId must be a valid UUID' })
    @IsNotEmpty({ message: 'Patient ID is required' })
    patientId: string;

    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @IsUUID('4', { message: 'doctorId must be a valid UUID' })
    @IsNotEmpty({ message: 'Doctor ID is required' })
    doctorId: string;

    @ApiProperty({ example: false, required: false, description: 'Flag for emergency walk-in' })
    @IsBoolean({ message: 'isEmergency must be true or false' })
    @IsOptional()
    isEmergency?: boolean;
}
