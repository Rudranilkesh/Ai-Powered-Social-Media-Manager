export function localDateTime(iso: string): string {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function isoDateTime(value: string): string | null {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && localDateTime(date.toISOString()) === value ? date.toISOString() : null;
}
