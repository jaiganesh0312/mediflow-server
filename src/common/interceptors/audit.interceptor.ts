import {
    Injectable,
    NestInterceptor,
    ExecutionContext,
    CallHandler,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
    constructor(private prisma: PrismaService) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
        const request = context.switchToHttp().getRequest();
        const { method, url, body, params } = request;

        // Only audit state-changing operations
        if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
            return next.handle();
        }

        // Logging in changes nothing
        if (url.split('?')[0].endsWith('/auth/login')) {
            return next.handle();
        }

        const userId = request.user?.id || null;
        const action = this.getAction(method);
        const entity = this.getEntity(url);
        const entityId = params?.id || null;

        return next.handle().pipe(
            tap({
                next: async (responseData) => {
                    try {
                        await this.prisma.auditLog.create({
                            data: {
                                userId,
                                action,
                                entity,
                                entityId: entityId || responseData?.id || responseData?.user?.id || null,
                                metadata: {
                                    url,
                                    method,
                                    body: this.sanitizeBody(body),
                                    ip: request.ip,
                                    userAgent: request.get('user-agent'),
                                },
                            },
                        });
                    } catch {
                        // Silently fail — don't break the request if audit logging fails
                    }
                },
            }),
        );
    }

    private getAction(method: string): string {
        const map: Record<string, string> = {
            POST: 'CREATE',
            PATCH: 'UPDATE',
            PUT: 'UPDATE',
            DELETE: 'DELETE',
        };
        return map[method] || method;
    }

    private getEntity(url: string): string {
        // Extract entity from URL: /departments/123 → departments
        const parts = url.split('?')[0].split('/').filter(Boolean);
        if (parts[0] === 'api') parts.shift();
        return parts[0] || 'unknown';
    }

    private sanitizeBody(body: any): any {
        if (!body) return null;
        const sanitized = { ...body };
        // Remove sensitive fields
        delete sanitized.password;
        delete sanitized.newPassword;
        delete sanitized.token;
        delete sanitized.accessToken;
        return sanitized;
    }
}
