// All "what day is it" logic lives here, so it doesn't depend on the server's zone.
// Calendar dates are stored as UTC midnight of the clinic's date.

const zone = () => process.env.CLINIC_TIMEZONE || 'Asia/Kolkata';

function parts(instant: Date) {
    const formatted = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone(), hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(instant);
    return Object.fromEntries(formatted.map((p) => [p.type, p.value]));
}

export function clinicDate(instant = new Date()): string {
    const p = parts(instant);
    return `${p.year}-${p.month}-${p.day}`;
}

export function clinicHour(instant: Date): number {
    return Number(parts(instant).hour);
}

/** The instant at which the given clinic date begins. */
export function startOfClinicDay(date: string): Date {
    const utc = Date.parse(`${date}T00:00:00Z`);
    const offset = (t: number) => {
        const p = parts(new Date(t));
        return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
    };
    return new Date(utc - offset(utc - offset(utc)));
}

/** [start, end) of a clinic date, for filtering timestamp columns. */
export function clinicDayRange(date: string) {
    const next = new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    return { gte: startOfClinicDay(date), lt: startOfClinicDay(next) };
}
