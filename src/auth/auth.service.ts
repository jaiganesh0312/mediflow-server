import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
    ) { }

    async register(dto: RegisterDto) {
        const existing = await this.prisma.doctor.findUnique({
            where: { email: dto.email },
        });
        if (existing) {
            throw new ConflictException('Email already registered');
        }

        const hashedPassword = await bcrypt.hash(dto.password, 10);

        const doctor = await this.prisma.doctor.create({
            data: {
                name: dto.name,
                email: dto.email,
                password: hashedPassword,
                departmentId: dto.departmentId,
                specialization: dto.specialization,
                role: dto.role,
            },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                departmentId: true,
                specialization: true,
            },
        });

        const token = this.jwtService.sign({
            sub: doctor.id,
            email: doctor.email,
            role: doctor.role,
        });

        return { user: doctor, accessToken: token };
    }

    async login(dto: LoginDto) {
        const doctor = await this.prisma.doctor.findUnique({
            where: { email: dto.email },
        });
        if (!doctor) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const passwordValid = await bcrypt.compare(dto.password, doctor.password);
        if (!passwordValid) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const token = this.jwtService.sign({
            sub: doctor.id,
            email: doctor.email,
            role: doctor.role,
        });

        return {
            user: {
                id: doctor.id,
                name: doctor.name,
                email: doctor.email,
                role: doctor.role,
            },
            accessToken: token,
        };
    }
}
