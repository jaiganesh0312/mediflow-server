import { ApiProperty } from '@nestjs/swagger';
import { IsStrongPassword } from '../../common/validators/custom-validators';

export class ResetPasswordDto {
    @ApiProperty({ example: 'P@ssw0rd!' })
    @IsStrongPassword()
    newPassword: string;
}
