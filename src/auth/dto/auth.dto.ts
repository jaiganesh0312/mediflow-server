import { IsEmail, IsNotEmpty, IsString, IsOptional, IsUUID, MaxLength, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsStrongPassword, IsValidName } from '../../common/validators/custom-validators';
import { UserRole } from 'generated/prisma';

export class RegisterDto {
    @ApiProperty({ example: 'Dr. Smith', description: '2-100 chars, letters/spaces/dots/hyphens' })
    @IsValidName()
    @IsNotEmpty({ message: 'Name is required' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @ApiProperty({ example: 'dr.smith@mediflow.com' })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsNotEmpty({ message: 'Email is required' })
    @Transform(({ value }) => value?.toLowerCase().trim())
    email: string;

    @ApiProperty({
        example: 'P@ssw0rd!',
        description: 'Min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 symbol',
    })
    @IsStrongPassword()
    @IsNotEmpty({ message: 'Password is required' })
    password: string;

    @ApiProperty({ example: 'dept-uuid' })
    @IsUUID('4', { message: 'departmentId must be a valid UUID' })
    @IsNotEmpty({ message: 'Department ID is required' })
    departmentId: string;

    @ApiProperty({ example: 'Cardiology', required: false })
    @IsString()
    @IsOptional()
    @MaxLength(100, { message: 'Specialization must be at most 100 characters' })
    @Transform(({ value }) => value?.trim())
    specialization?: string;

    @ApiProperty({ example: 'DOCTOR', enum: ['DOCTOR', 'RECEPTIONIST'], required: false })
    @IsEnum(['DOCTOR', 'RECEPTIONIST'], { message: 'Role must be DOCTOR, RECEPTIONIST' })
    @IsOptional()
    role: UserRole;
}

export class LoginDto {
    @ApiProperty({ example: 'dr.smith@mediflow.com' })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    @IsNotEmpty({ message: 'Email is required' })
    @Transform(({ value }) => value?.toLowerCase().trim())
    email: string;

    @ApiProperty({ example: 'P@ssw0rd!' })
    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    password: string;
}
