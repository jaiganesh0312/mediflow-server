import { IsEnum, IsInt, IsNotEmpty, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsTimeFormat } from '../../common/validators/custom-validators';

export class CreateDoctorAvailabilityDto {
    @ApiProperty({
        example: 'MONDAY',
        enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
    })
    @IsEnum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'], {
        message: 'dayOfWeek must be a valid day (MONDAY-SUNDAY)',
    })
    @IsNotEmpty({ message: 'Day of week is required' })
    dayOfWeek: string;

    @ApiProperty({ example: '09:00', description: 'HH:mm format (00:00 - 23:59)' })
    @IsTimeFormat()
    @IsNotEmpty({ message: 'Start time is required' })
    startTime: string;

    @ApiProperty({ example: '17:00', description: 'HH:mm format (00:00 - 23:59)' })
    @IsTimeFormat()
    @IsNotEmpty({ message: 'End time is required' })
    endTime: string;

    @ApiProperty({ example: 15, description: 'Slot duration in minutes (5-120)' })
    @IsInt({ message: 'Slot duration must be a whole number' })
    @Min(5, { message: 'Slot duration must be at least 5 minutes' })
    @Max(120, { message: 'Slot duration must be at most 120 minutes' })
    slotDurationMin: number;
}
