import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { QueueGateway } from '../gateway/queue.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationDto, createPaginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class NotificationsService {
    private readonly logger = new Logger(NotificationsService.name);

    constructor(private prisma: PrismaService, private gateway: QueueGateway) { }

    // A failed notification must not fail the action that triggered it
    async notify(data: Parameters<NotificationsService['create']>[0]) {
        try {
            await this.create(data);
        } catch (error) {
            this.logger.warn(`Notification failed: ${error.message}`);
        }
    }

    async notifyRole(role: 'RECEPTIONIST' | 'ADMIN', data: Omit<Parameters<NotificationsService['create']>[0], 'userId'>) {
        try {
            const users = await this.prisma.user.findMany({
                where: { role, isActive: true, isDeleted: false },
                select: { id: true },
            });
            await Promise.all(users.map((u) => this.notify({ ...data, userId: u.id })));
        } catch (error) {
            this.logger.warn(`Notification failed: ${error.message}`);
        }
    }

    async create(data: {
        userId?: string;
        type: string;
        title: string;
        message: string;
        metadata?: any;
    }) {
        const created = await this.prisma.notification.create({ data: data as any });
        if (created.userId) this.gateway.emitToUser(created.userId, 'notification:new', created);
        return created;
    }

    async findAll(userId: string, query: PaginationDto & { unreadOnly?: boolean }) {
        const { page = 1, limit = 20, unreadOnly } = query;
        const skip = (page - 1) * limit;

        const where = {
            userId,
            ...(unreadOnly ? { isRead: false } : {}),
        };

        const [data, total] = await Promise.all([
            this.prisma.notification.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.notification.count({ where }),
        ]);

        return createPaginatedResponse(data, total, page, limit);
    }

    async markAsRead(id: string, userId: string) {
        const notification = await this.prisma.notification.findFirst({ where: { id, userId } });
        if (!notification) throw new NotFoundException('Notification not found');

        return this.prisma.notification.update({
            where: { id },
            data: { isRead: true },
        });
    }

    async markAllAsRead(userId: string) {
        await this.prisma.notification.updateMany({
            where: { userId, isRead: false },
            data: { isRead: true },
        });
        return { message: 'All notifications marked as read' };
    }

    async getUnreadCount(userId: string) {
        const count = await this.prisma.notification.count({
            where: { userId, isRead: false },
        });
        return { unreadCount: count };
    }

    async delete(id: string, userId: string) {
        const notification = await this.prisma.notification.findFirst({ where: { id, userId } });
        if (!notification) throw new NotFoundException('Notification not found');

        await this.prisma.notification.delete({ where: { id } });
        return { message: 'Notification deleted' };
    }
}
