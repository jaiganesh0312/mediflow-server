import { IsNotEmpty, IsUUID, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateFormat, IsFutureDate, IsPhoneNumber, IsTimeFormat, IsValidName } from '../common/validators/custom-validators';

export class PublicBookingDto {
    @ApiProperty() @IsValidName() @IsNotEmpty() @Transform(({ value }) => value?.trim())
    name: string;

    @ApiProperty({ example: '+919876543210' })
    @IsPhoneNumber() @Transform(({ value }) => value?.replace(/[\s\-().]/g, ''))
    phone: string;

    @ApiProperty() @IsUUID('4') userId: string;

    @ApiProperty({ example: '2027-01-10' }) @IsDateFormat() @IsFutureDate()
    date: string;

    @ApiProperty({ example: '09:00' }) @IsTimeFormat()
    startTime: string;

    @ApiProperty({ example: '123456' }) @Matches(/^\d{6}$/, { message: 'otp must be 6 digits' })
    otp: string;
}

export class SendOtpDto {
    @ApiProperty({ example: '+919876543210' })
    @IsPhoneNumber() @Transform(({ value }) => value?.replace(/[\s\-().]/g, ''))
    phone: string;
}
