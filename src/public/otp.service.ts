import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SmsService } from '../sms/sms.service';

const TTL_MS = 5 * 60_000;
const RESEND_MS = 60_000;
const MAX_ATTEMPTS = 5;

const hash = (phone: string, code: string) => createHash('sha256').update(`${phone}:${code}`).digest('hex');

@Injectable()
export class OtpService {
    constructor(private prisma: PrismaService, private sms: SmsService) { }

    async send(phone: string) {
        const existing = await this.prisma.phoneOtp.findUnique({ where: { phone } });
        if (existing && Date.now() - existing.sentAt.getTime() < RESEND_MS) {
            throw new HttpException('Wait a minute before requesting another code', 429);
        }
        const code = String(randomInt(1_000_000)).padStart(6, '0');
        const data = { codeHash: hash(phone, code), attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + TTL_MS) };
        await this.sms.send(phone, `Your MediFlow booking code is ${code}. It expires in 5 minutes.`);
        await this.prisma.phoneOtp.upsert({ where: { phone }, create: { phone, ...data }, update: data });
        return { message: 'Code sent' };
    }

    /** Throws unless the code is right. Call consume() once the booking succeeds. */
    async verify(phone: string, code: string) {
        // Count the attempt atomically first, so parallel guesses can't exceed the limit
        const { count } = await this.prisma.phoneOtp.updateMany({
            where: { phone, expiresAt: { gt: new Date() }, attempts: { lt: MAX_ATTEMPTS } },
            data: { attempts: { increment: 1 } },
        });
        const record = count ? await this.prisma.phoneOtp.findUnique({ where: { phone } }) : null;
        if (!record || record.codeHash !== hash(phone, code)) {
            throw new BadRequestException('Invalid or expired code');
        }
    }

    async consume(phone: string) {
        await this.prisma.phoneOtp.deleteMany({ where: { phone } });
    }
}
