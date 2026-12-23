import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SmsService } from '../sms/sms.service';
import { clinicDate } from '../common/clinic-time';

const INTERVAL_MS = 15 * 60_000;

/** Reminds the doctor and patient the day before an appointment. */
@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(RemindersService.name);
    private timer?: NodeJS.Timeout;

    constructor(
        private prisma: PrismaService,
        private notifications: NotificationsService,
        private sms: SmsService,
    ) { }

    onModuleInit() {
        const run = () => this.sendDue().catch((e) => this.logger.error(`Reminders failed: ${e.message}`));
        this.timer = setInterval(run, INTERVAL_MS);
        void run();
    }

    onModuleDestroy() {
        clearInterval(this.timer);
    }

    async sendDue() {
        const tomorrow = clinicDate(new Date(Date.now() + 86400000));
        const due = await this.prisma.appointment.findMany({
            where: { date: new Date(tomorrow), status: 'BOOKED', reminderSentAt: null },
            include: { patient: true, user: { select: { name: true } } },
        });
        for (const a of due) {
            // Claim first, so two server instances don't both send
            const { count } = await this.prisma.appointment.updateMany({
                where: { id: a.id, reminderSentAt: null },
                data: { reminderSentAt: new Date() },
            });
            if (!count) continue;
            await this.notifications.notify({
                userId: a.userId,
                type: 'APPOINTMENT_REMINDER',
                title: 'Appointment tomorrow',
                message: `${a.patient.name} at ${a.startTime}`,
                metadata: { appointmentId: a.id },
            });
            await this.sms
                .send(a.patient.phone, `Reminder: your appointment with ${a.user.name} is on ${tomorrow} at ${a.startTime}.`)
                .catch((e) => this.logger.warn(`Reminder SMS failed: ${e.message}`));
        }
        return due.length;
    }
}
