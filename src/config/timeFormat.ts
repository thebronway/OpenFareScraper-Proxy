/** The admin page's clock: 12-hour (AM/PM) or 24-hour. */
export const TIME_FORMATS = ['12h', '24h'] as const;

export type TimeFormat = (typeof TIME_FORMATS)[number];

export const DEFAULT_TIME_FORMAT: TimeFormat = '12h';

export function isTimeFormat(value: unknown): value is TimeFormat {
  return typeof value === 'string' && (TIME_FORMATS as readonly string[]).includes(value);
}
