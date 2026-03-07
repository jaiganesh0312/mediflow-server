import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
    @ApiProperty({ example: 'Dr. Smith' })
    @IsString()
    @IsNotEmpty()
    name: string;

    @ApiProperty({ example: 'dr.smith@mediflow.com' })
    @IsEmail()
    email: string;

    @ApiProperty({ example: 'password123', minLength: 6 })
    @IsString()
    @MinLength(6)
    password: string;

    @ApiProperty({ example: 'dept-uuid' })
    @IsString()
    @IsNotEmpty()
    departmentId: string;

    @ApiProperty({ example: 'Cardiology', required: false })
    @IsString()
    specialization?: string;
}

export class LoginDto {
    @ApiProperty({ example: 'dr.smith@mediflow.com' })
    @IsEmail()
    email: string;

    @ApiProperty({ example: 'password123' })
    @IsString()
    @IsNotEmpty()
    password: string;
}
