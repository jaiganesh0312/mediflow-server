import { Module } from '@nestjs/common';
import { PublicController } from './public.controller';
import { UsersModule } from '../users/users.module';
import { AppointmentsModule } from '../appointments/appointments.module';

@Module({
    imports: [UsersModule, AppointmentsModule],
    controllers: [PublicController],
})
export class PublicModule { }
