import { clinicDate } from '../clinic-time';
import {
    registerDecorator,
    ValidationOptions,
    ValidatorConstraint,
    ValidatorConstraintInterface,
} from 'class-validator';

// ─── Strong Password ─────────────────────────────────────────────────
// Min 8 chars, at least 1 uppercase, 1 lowercase, 1 number, 1 symbol

@ValidatorConstraint({ name: 'IsStrongPassword', async: false })
export class IsStrongPasswordConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]{8,}$/;
        return strongRegex.test(value);
    }

    defaultMessage(): string {
        return 'Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character (!@#$%^&*...)';
    }
}

export function IsStrongPassword(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsStrongPasswordConstraint,
        });
    };
}

// ─── Phone Number ─────────────────────────────────────────────────────
// Supports international formats: +919876543210, +1-234-567-8901, etc.

@ValidatorConstraint({ name: 'IsPhoneNumber', async: false })
export class IsPhoneNumberConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        const phoneRegex = /^\+[1-9]\d{1,14}$/; // E.164 format
        const cleaned = value.replace(/[\s\-().]/g, '');
        return phoneRegex.test(cleaned);
    }

    defaultMessage(): string {
        return 'Phone number must be a valid international format (e.g. +919876543210)';
    }
}

export function IsPhoneNumber(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsPhoneNumberConstraint,
        });
    };
}

// ─── Time Format (HH:mm) ─────────────────────────────────────────────

@ValidatorConstraint({ name: 'IsTimeFormat', async: false })
export class IsTimeFormatConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
        return timeRegex.test(value);
    }

    defaultMessage(): string {
        return 'Time must be in HH:mm format (00:00 - 23:59)';
    }
}

export function IsTimeFormat(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsTimeFormatConstraint,
        });
    };
}

// ─── Date Format (YYYY-MM-DD) ─────────────────────────────────────────

@ValidatorConstraint({ name: 'IsDateFormat', async: false })
export class IsDateFormatConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        const dateRegex = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
        if (!dateRegex.test(value)) return false;
        // Verify it's a real date
        // Round-trip so that e.g. 2026-02-31 is rejected rather than rolled over
        const date = new Date(value);
        return !isNaN(date.getTime()) && date.toISOString().startsWith(value);
    }

    defaultMessage(): string {
        return 'Date must be in YYYY-MM-DD format and must be a valid date';
    }
}

export function IsDateFormat(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsDateFormatConstraint,
        });
    };
}

// ─── Future Date ──────────────────────────────────────────────────────

@ValidatorConstraint({ name: 'IsFutureDate', async: false })
export class IsFutureDateConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        if (isNaN(new Date(value).getTime())) return false;
        return value >= clinicDate(); // YYYY-MM-DD strings sort by date
    }

    defaultMessage(): string {
        return 'Date must not be in the past';
    }
}

export function IsFutureDate(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsFutureDateConstraint,
        });
    };
}

// ─── Name Validator ───────────────────────────────────────────────────
// 2-100 chars, only letters, spaces, dots, hyphens

@ValidatorConstraint({ name: 'IsValidName', async: false })
export class IsValidNameConstraint implements ValidatorConstraintInterface {
    validate(value: string): boolean {
        if (!value || typeof value !== 'string') return false;
        const nameRegex = /^[a-zA-Z\s.\-']{2,100}$/;
        return nameRegex.test(value.trim());
    }

    defaultMessage(): string {
        return 'Name must be 2-100 characters and contain only letters, spaces, dots, hyphens, or apostrophes';
    }
}

export function IsValidName(validationOptions?: ValidationOptions) {
    return function (object: object, propertyName: string) {
        registerDecorator({
            target: object.constructor,
            propertyName,
            options: validationOptions,
            constraints: [],
            validator: IsValidNameConstraint,
        });
    };
}
