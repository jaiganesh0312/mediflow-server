import {
    WebSocketGateway,
    WebSocketServer,
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
    cors: {
        origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
        credentials: true,
    },
    namespace: '/queue',
})
export class QueueGateway
    implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    @WebSocketServer()
    server: Server;

    private readonly logger = new Logger(QueueGateway.name);

    constructor(private jwt: JwtService, private prisma: PrismaService) { }

    afterInit(server: Server) {
        // Only logged-in, active users may connect
        server.use(async (socket, next) => {
            try {
                const token = socket.handshake.auth?.token as string | undefined;
                if (!token) return next(new Error('Unauthorized'));
                const payload = await this.jwt.verifyAsync(token);
                const user = await this.prisma.user.findUnique({
                    where: { id: payload.sub },
                    select: { isDeleted: true, isActive: true },
                });
                if (!user || user.isDeleted || !user.isActive) return next(new Error('Unauthorized'));
                socket.data.user = { id: payload.sub, role: payload.role };
                void socket.join(`user:${payload.sub}`);
                next();
            } catch {
                next(new Error('Unauthorized'));
            }
        });
        this.logger.log('WebSocket Gateway initialized');
    }

    handleConnection(client: Socket) {
        this.logger.log(`Client connected: ${client.id}`);
    }

    handleDisconnect(client: Socket) {
        this.logger.log(`Client disconnected: ${client.id}`);
    }

    // ─── Broadcast Events ──────────────────────────────────────────

    emitTokenIssued(data: any) {
        this.server.emit('token:issued', data);
    }

    emitTokenCalled(data: any) {
        this.server.emit('token:called', data);
    }

    emitTokenCompleted(data: any) {
        this.server.emit('token:completed', data);
    }

    emitTokenSkipped(data: any) {
        this.server.emit('token:skipped', data);
    }

    emitQueueUpdate(userId: string, queue: any[]) {
        this.server.emit(`queue:${userId}`, queue);
    }

    /** Only the given user's connections receive this. */
    emitToUser(userId: string, event: string, data: any) {
        this.server.to(`user:${userId}`).emit(event, data);
    }

    emitEmergency(data: any) {
        this.server.emit('emergency', data);
    }

    emitAppointmentBooked(data: any) {
        this.server.emit('appointment:booked', data);
    }

    emitAppointmentCancelled(data: any) {
        this.server.emit('appointment:cancelled', data);
    }
}
