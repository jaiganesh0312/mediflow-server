import { IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsPhoneNumber, IsValidName, IsDateFormat } from '../../common/validators/custom-validators';

export class CreatePatientDto {
    @ApiProperty({ example: 'John Doe', description: '2-100 chars, letters/spaces/dots/hyphens' })
    @IsValidName()
    @IsNotEmpty({ message: 'Patient name is required' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @ApiProperty({ example: 'john@email.com', required: false })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsOptional()
    @Transform(({ value }) => value?.toLowerCase().trim())
    email?: string;

    @ApiProperty({ example: '+919876543210', description: 'International phone format (E.164)' })
    @IsPhoneNumber()
    @IsNotEmpty({ message: 'Phone number is required' })
    @Transform(({ value }) => value?.replace(/[\s\-().]/g, ''))
    phone: string;

    @ApiProperty({ example: '1990-05-15', required: false, description: 'YYYY-MM-DD format' })
    @IsDateFormat()
    @IsOptional()
    dateOfBirth?: string;

    @ApiProperty({ example: 'A+', required: false, description: 'Blood group' })
    @IsString()
    @IsOptional()
    @MaxLength(5, { message: 'Blood group must be at most 5 characters' })
    bloodGroup?: string;

    @ApiProperty({ example: 'Male', required: false, enum: ['Male', 'Female', 'Other'] })
    @IsString()
    @IsOptional()
    gender?: string;

    @ApiProperty({ example: '123, Main St, City', required: false })
    @IsString()
    @IsOptional()
    @MaxLength(500, { message: 'Address must be at most 500 characters' })
    @Transform(({ value }) => value?.trim())
    address?: string;
}
