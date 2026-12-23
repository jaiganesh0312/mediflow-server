import { ForbiddenException } from '@nestjs/common';

export type AuthUser = { id: string; email: string; role: string };

/** Doctors may act only on their own records; other permitted roles are unrestricted. */
export function assertOwn(user: AuthUser, ownerId: string) {
    if (user.role === 'DOCTOR' && user.id !== ownerId) {
        throw new ForbiddenException('Doctors can only act on their own records');
    }
}
