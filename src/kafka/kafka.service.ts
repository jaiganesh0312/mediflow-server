import { Injectable, OnApplicationBootstrap, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer } from 'kafkajs';
import { Topic, Topics, TopicPayloads } from './topics';

type Handler<T extends Topic> = (payload: TopicPayloads[T]) => Promise<void> | void;

@Injectable()
export class KafkaService implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(KafkaService.name);
    private kafka: Kafka;
    private producer: Producer;
    private consumer: Consumer;
    private handlers = new Map<string, Handler<any>[]>();
    private stopped = false;
    private retryTimer?: NodeJS.Timeout;

    constructor(private configService: ConfigService) {
        this.kafka = new Kafka({
            clientId: 'mediflow',
            brokers: [this.configService.get<string>('KAFKA_BROKER', 'localhost:9092')],
            retry: { initialRetryTime: 3000, retries: 5 },
        });
        this.producer = this.kafka.producer({ allowAutoTopicCreation: true });
        this.consumer = this.kafka.consumer({
            groupId: this.configService.get<string>('KAFKA_GROUP_ID', 'mediflow-group'),
        });
    }

    /** Handlers register in their module's onModuleInit, which runs before this. */
    onApplicationBootstrap() {
        void this.start();
    }

    async onModuleDestroy() {
        this.stopped = true;
        clearTimeout(this.retryTimer);
        await this.producer.disconnect().catch(() => undefined);
        await this.consumer.disconnect().catch(() => undefined);
    }

    // ─── Producing ─────────────────────────────────────────────────

    /** Fire-and-forget, so requests never wait on the broker. */
    async emit<T extends Topic>(topic: T, message: TopicPayloads[T]): Promise<void> {
        void this.producer
            .connect() // no-op when connected; recovers if the broker was down at startup
            .then(() => this.producer.send({
                topic,
                messages: [{ key: message.id, value: JSON.stringify(message) }],
            }))
            .then(() => this.logger.log(`Event emitted to topic: ${topic}`))
            .catch((error) => this.logger.warn(`Failed to emit to ${topic}: ${error.message}`));
    }

    // ─── Consuming ─────────────────────────────────────────────────

    /** Call from onModuleInit. A topic can have several handlers. */
    on<T extends Topic>(topic: T, handler: Handler<T>) {
        this.handlers.set(topic, [...(this.handlers.get(topic) ?? []), handler]);
    }

    private async start() {
        if (this.stopped) return;
        try {
            await this.producer.connect();
            await this.ensureTopics();
            this.logger.log('Kafka producer connected');

            if (this.handlers.size) {
                await this.consumer.connect();
                for (const topic of this.handlers.keys()) {
                    await this.consumer.subscribe({ topic, fromBeginning: false });
                }
                await this.consumer.run({
                    eachMessage: async ({ topic, message }) => {
                        if (!message.value) return;
                        let payload: unknown;
                        try {
                            payload = JSON.parse(message.value.toString());
                        } catch {
                            this.logger.warn(`Skipping malformed message on ${topic}`);
                            return;
                        }
                        // One failing handler must not block the others or stall the partition
                        for (const handler of this.handlers.get(topic) ?? []) {
                            try {
                                await handler(payload);
                            } catch (error) {
                                this.logger.error(`Handler for ${topic} failed: ${error.message}`);
                            }
                        }
                    },
                });
                this.logger.log(`Kafka consumer listening on: ${[...this.handlers.keys()].join(', ')}`);
            }
        } catch (error) {
            this.logger.warn(`Kafka unavailable (${error.message}); retrying in 30s. Running without Kafka meanwhile.`);
            await this.producer.disconnect().catch(() => undefined);
            await this.consumer.disconnect().catch(() => undefined);
            this.retryTimer = setTimeout(() => void this.start(), 30_000);
        }
    }

    /** Creates any missing topics, so nobody has to do it by hand. */
    private async ensureTopics() {
        const admin = this.kafka.admin();
        await admin.connect();
        try {
            await admin.createTopics({
                waitForLeaders: true,
                topics: Object.values(Topics).map((topic) => ({ topic, numPartitions: 1 })),
            });
        } finally {
            await admin.disconnect();
        }
    }
}
