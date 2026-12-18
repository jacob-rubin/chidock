export interface FormatClockOptions {
  locale?: string;
  timeZone?: string;
}

export function minutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

export function formatMinutes(seconds: number): string {
  return `${minutes(seconds)} min`;
}

export function formatClock(date: Date, options?: FormatClockOptions): string {
  return new Intl.DateTimeFormat(options?.locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: options?.timeZone,
  }).format(date);
}

export function formatAge(seconds: number): string {
  if (seconds < 15) {
    return 'just now';
  }
  if (seconds < 60) {
    return `${Math.floor(seconds / 10) * 10} s ago`;
  }
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)} min ago`;
  }
  return `${Math.floor(seconds / 3600)} h ago`;
}
