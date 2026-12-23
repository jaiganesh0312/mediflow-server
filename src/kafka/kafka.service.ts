import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, EachMessagePayload } from 'kafkajs';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(KafkaService.name);
    private kafka: Kafka;
    private producer: Producer;
    private consumer: Consumer;
    private messageHandlers: Map<string, (message: any) => void> = new Map();

    constructor(private configService: ConfigService) {
        this.kafka = new Kafka({
            clientId: 'mediflow',
            brokers: [this.configService.get<string>('KAFKA_BROKER', 'localhost:9092')],
            retry: {
                initialRetryTime: 3000,
                retries: 5,
            },
        });
        this.producer = this.kafka.producer();
        this.consumer = this.kafka.consumer({ groupId: 'mediflow-group' });
    }

    onModuleInit() {
        // Don't hold up startup while the broker is unreachable
        void this.producer
            .connect()
            .then(() => this.logger.log('Kafka producer connected'))
            .catch(() => this.logger.warn('Kafka producer connection failed — running without Kafka'));
    }

    async onModuleDestroy() {
        try {
            await this.producer.disconnect();
            await this.consumer.disconnect();
        } catch {
            // Silently handle disconnect errors
        }
    }

    async emit(topic: string, message: any): Promise<void> {
        // Not awaited, so requests never wait on the broker
        void this.producer
            .connect() // no-op when connected; recovers if the broker was down at startup
            .then(() => this.producer.send({
                topic,
                messages: [{ key: message.id || String(Date.now()), value: JSON.stringify(message) }],
            }))
            .then(() => this.logger.log(`Event emitted to topic: ${topic}`))
            .catch((error) => this.logger.warn(`Failed to emit to ${topic}: ${error.message}`));
    }

    async subscribe(topic: string, handler: (message: any) => void): Promise<void> {
        this.messageHandlers.set(topic, handler);
        try {
            await this.consumer.subscribe({ topic, fromBeginning: false });
            await this.consumer.run({
                eachMessage: async ({ topic, message }: EachMessagePayload) => {
                    const handler = this.messageHandlers.get(topic);
                    if (handler && message.value) {
                        handler(JSON.parse(message.value.toString()));
                    }
                },
            });
        } catch (error) {
            this.logger.warn(`Failed to subscribe to ${topic}: ${error.message}`);
        }
    }
}
