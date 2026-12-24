/** Every Kafka topic the app produces, with the shape of its payload. */
export const Topics = {
    TOKEN_ISSUED: 'token.issued',
    TOKEN_CALLED: 'token.called',
    TOKEN_COMPLETED: 'token.completed',
    TOKEN_SKIPPED: 'token.skipped',
    EMERGENCY_FLAGGED: 'emergency.flagged',
    APPOINTMENT_BOOKED: 'appointment.booked',
    APPOINTMENT_CANCELLED: 'appointment.cancelled',
    APPOINTMENT_COMPLETED: 'appointment.completed',
    CONSULTATION_CREATED: 'consultation.created',
} as const;

export type Topic = (typeof Topics)[keyof typeof Topics];

interface Base { id: string; timestamp: string }
interface TokenEvent extends Base {
    tokenNumber: string; patientId: string; userId: string; patientName: string; userName: string;
}
interface AppointmentEvent extends Base {
    patientId: string; userId: string; patientName: string; userName: string;
    date: string; startTime: string; endTime?: string;
}

export interface TopicPayloads {
    'token.issued': TokenEvent & { isEmergency: boolean };
    'token.called': TokenEvent & { roomNumber?: string | null };
    'token.completed': TokenEvent & { durationMin?: number | null };
    'token.skipped': TokenEvent;
    'emergency.flagged': TokenEvent;
    'appointment.booked': AppointmentEvent;
    'appointment.cancelled': AppointmentEvent;
    'appointment.completed': AppointmentEvent;
    'consultation.created': Base & { patientId: string; userId: string; appointmentId?: string | null; tokenId?: string | null };
}
