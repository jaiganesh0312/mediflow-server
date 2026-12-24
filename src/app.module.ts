import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

// Infrastructure modules
import { PrismaModule } from './prisma/prisma.module';
import { KafkaModule } from './kafka/kafka.module';
import { RedisModule } from './redis/redis.module';
import { GatewayModule } from './gateway/gateway.module';

// Auth
import { AuthModule } from './auth/auth.module';

// Feature modules
import { DepartmentsModule } from './departments/departments.module';
import { RoomsModule } from './rooms/rooms.module';
import { UsersModule } from './users/users.module';
import { PatientsModule } from './patients/patients.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { TokensModule } from './tokens/tokens.module';

// Enterprise modules
import { ConsultationsModule } from './consultations/consultations.module';
import { PrescriptionsModule } from './prescriptions/prescriptions.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { HealthModule } from './health/health.module';
import { SmsModule } from './sms/sms.module';
import { RemindersModule } from './reminders/reminders.module';
import { PublicModule } from './public/public.module';
import { EventsModule } from './events/events.module';
import { SeederModule } from './seeder/seeder.module';

@Module({
  imports: [
    // Config
    ConfigModule.forRoot({ isGlobal: true }),

    // Rate Limiting: 100 requests per 60 seconds per IP
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100,
    }]),

    // Infrastructure
    PrismaModule,
    KafkaModule,
    RedisModule,
    GatewayModule,

    // Auth
    AuthModule,

    // Features
    DepartmentsModule,
    RoomsModule,
    UsersModule,
    PatientsModule,
    AppointmentsModule,
    TokensModule,

    // Enterprise
    ConsultationsModule,
    PrescriptionsModule,
    AnalyticsModule,
    NotificationsModule,
    AuditModule,
    HealthModule,
    SeederModule,
    PublicModule,
    SmsModule,
    RemindersModule,
    EventsModule,
  ],
  providers: [
    // Global rate limiting guard
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule { }
