import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { KafkaService } from '../kafka/kafka.service';
import { Topics } from '../kafka/topics';
import { PrismaService } from '../prisma/prisma.service';
import { SmsService } from '../sms/sms.service';
import { NotificationsService } from '../notifications/notifications.service';

/** Texts the patient when their appointment or token status changes. */
@Injectable()
export class PatientSmsConsumer implements OnModuleInit {
    private readonly logger = new Logger(PatientSmsConsumer.name);

    constructor(private kafka: KafkaService, private prisma: PrismaService, private sms: SmsService) { }

    onModuleInit() {
        this.kafka.on(Topics.APPOINTMENT_BOOKED, (e) =>
            this.text(e.patientId, `Your appointment with ${e.userName} is confirmed for ${e.date} at ${e.startTime}.`));
        this.kafka.on(Topics.APPOINTMENT_CANCELLED, (e) =>
            this.text(e.patientId, `Your appointment with ${e.userName} on ${e.date} at ${e.startTime} was cancelled.`));
        this.kafka.on(Topics.TOKEN_CALLED, (e) =>
            this.text(e.patientId, `Token ${e.tokenNumber}: please proceed to ${e.userName}` +
                (e.roomNumber ? `, room ${e.roomNumber}.` : '.')));
    }

    private async text(patientId: string, message: string) {
        const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { phone: true } });
        if (!patient) return;
        await this.sms.send(patient.phone, message).catch((e) => this.logger.warn(`SMS failed: ${e.message}`));
    }
}

/** Alerts front-desk staff and admins about emergencies, not just the doctor. */
@Injectable()
export class EmergencyAlertConsumer implements OnModuleInit {
    constructor(private kafka: KafkaService, private notifications: NotificationsService) { }

    onModuleInit() {
        this.kafka.on(Topics.EMERGENCY_FLAGGED, async (e) => {
            const data = {
                type: 'EMERGENCY_ALERT',
                title: 'Emergency patient in queue',
                message: `${e.tokenNumber} (${e.patientName}) is waiting for ${e.userName}`,
                metadata: { tokenId: e.id },
            };
            await Promise.all([
                this.notifications.notifyRole('RECEPTIONIST', data),
                this.notifications.notifyRole('ADMIN', data),
            ]);
        });
    }
}
