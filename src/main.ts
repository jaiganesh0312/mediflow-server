import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { PrismaService } from './prisma/prisma.service';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  // Global prefix
  app.setGlobalPrefix('api');

  // Enable CORS
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      stopAtFirstError: false,
    }),
  );

  // Global exception filter
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Global interceptors
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ResponseInterceptor(),
    // Last, so it sees the raw handler result
    new AuditInterceptor(app.get(PrismaService)),
  );

  // Swagger setup
  const config = new DocumentBuilder()
    .setTitle('MediFlow API')
    .setDescription(
      'Clinical Appointment & Patient Flow Management System\n\n' +
      '## Authentication\n' +
      'Use the `/api/auth/login` endpoint to get a JWT token, then click "Authorize" and enter `Bearer <token>`.\n\n' +
      '## Roles\n' +
      '- **ADMIN**: Full access to all endpoints\n' +
      '- **DOCTOR**: Manage consultations, tokens, availability\n' +
      '- **RECEPTIONIST**: Register patients, issue tokens, manage appointments'
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Auth', 'Authentication & Registration')
    .addTag('Departments', 'Department management')
    .addTag('Rooms', 'Room management')
    .addTag('Users', 'User profiles & availability')
    .addTag('Patients', 'Patient registration & lookup')
    .addTag('Appointments', 'Appointment booking & management')
    .addTag('Tokens', 'Token queue management')
    .addTag('Consultations', 'Consultation notes & diagnosis')
    .addTag('Prescriptions', 'Prescription management')
    .addTag('Analytics', 'Reports & analytics')
    .addTag('Notifications', 'User notifications')
    .addTag('Audit', 'Audit trail')
    .addTag('Health', 'System health checks')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`\n🏥 MediFlow API running on http://localhost:${port}`);
  console.log(`📄 Swagger Docs: http://localhost:${port}/api/docs`);
  console.log(`🔐 Auth: POST http://localhost:${port}/api/auth/login\n`);
}
bootstrap();
