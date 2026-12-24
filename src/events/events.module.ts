import { Module } from '@nestjs/common';
import { PatientSmsConsumer, EmergencyAlertConsumer } from './clinic-events.consumers';

@Module({ providers: [PatientSmsConsumer, EmergencyAlertConsumer] })
export class EventsModule { }
