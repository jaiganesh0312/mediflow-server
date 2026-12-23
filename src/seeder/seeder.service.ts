import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SeederService implements OnModuleInit {
  private readonly logger = new Logger(SeederService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('运行应用种子数据加载 (Running application seeders)...');
    await this.seedAdminUser();
    await this.retireDefaultPassword();
  }

  private async seedAdminUser() {
    const email = this.configService.get<string>('ADMIN_EMAIL') || 'admin@mediflow.com';
    const password = this.configService.get<string>('ADMIN_PASSWORD');
    const name = this.configService.get<string>('ADMIN_NAME') || 'System Administrator';

    try {
      const existingAdmin = await this.prisma.user.findUnique({
        where: { email },
      });

      if (existingAdmin) {
        this.logger.log(`Admin user ${email} already exists.`);
        return;
      }

      let department = await this.prisma.department.findUnique({
        where: { name: 'Administration' },
      });

      if (!department) {
        department = await this.prisma.department.create({
          data: {
            name: 'Administration',
            description: 'System Administration',
          },
        });
        this.logger.log(`Created Administration department: ${department.id}`);
      }

      if (!password) {
        this.logger.warn('ADMIN_PASSWORD is not set, so no admin user was created');
        return;
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const admin = await this.prisma.user.create({
        data: {
          name,
          email,
          password: hashedPassword,
          role: UserRole.ADMIN,
          departmentId: department.id,
          isActive: true,
        },
      });

      this.logger.log(`Successfully created admin user: ${admin.email}`);
    } catch (error) {
      this.logger.error('Failed to seed admin user', error);
    }
  }

  // Earlier versions created admins with a publicly known password
  private async retireDefaultPassword() {
    const replacement = this.configService.get<string>('ADMIN_PASSWORD');
    const admins = await this.prisma.user.findMany({ where: { role: UserRole.ADMIN } });
    for (const admin of admins) {
      if (!(await bcrypt.compare('admin123', admin.password))) continue;
      if (!replacement || replacement === 'admin123') {
        this.logger.error(`${admin.email} still uses the default password. Set ADMIN_PASSWORD and restart.`);
        continue;
      }
      await this.prisma.user.update({
        where: { id: admin.id },
        data: { password: await bcrypt.hash(replacement, 10) },
      });
      this.logger.warn(`Replaced the default password of ${admin.email} with ADMIN_PASSWORD`);
    }
  }
}
