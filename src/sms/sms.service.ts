import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SmsService {
    private readonly logger = new Logger(SmsService.name);

    constructor(private config: ConfigService) { }

    /** POSTs {phone, message} to SMS_WEBHOOK_URL. Outside production, logs instead if unset. */
    async send(phone: string, message: string): Promise<void> {
        const url = this.config.get<string>('SMS_WEBHOOK_URL');
        if (!url) {
            if (this.config.get('NODE_ENV') === 'production') {
                throw new ServiceUnavailableException('SMS is not configured');
            }
            this.logger.warn(`[dev SMS] ${phone}: ${message}`);
            return;
        }
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, message }),
            signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new ServiceUnavailableException('Could not send the SMS');
    }
}
