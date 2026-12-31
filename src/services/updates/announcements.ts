import { z } from 'zod';
import { isVersionAtMost } from '@/utils/semver';
import { isSafeHttpUrl } from '@/utils/url';

const httpUrl = z
  .string()
  .trim()
  .max(512)
  .refine((value) => isSafeHttpUrl(value), 'linkUrl must be an http or https URL');

/** One entry of .github/announcements.json, in the same format as FlightSentry's. */
const announcementSchema = z.object({
  id: z.string().trim().min(1).max(128),
  active: z.boolean(),
  severity: z.enum(['info', 'warning']).default('info'),
  security: z.boolean().optional(),
  title: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(2000),
  linkUrl: httpUrl.nullish(),
  linkText: z.string().trim().max(80).nullish(),
  /** The newest version the notice applies to. */
  maxVersion: z
    .string()
    .regex(/^v?\d+\.\d+\.\d+$/, 'maxVersion must be X.Y.Z')
    .nullish(),
  expiresAt: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), 'expiresAt must be a date')
    .nullish(),
});

export const announcementsSchema = z.array(announcementSchema).max(50);
type AnnouncementEntry = z.infer<typeof announcementSchema>;

/** An announcement as the admin page shows it. */
export interface Announcement {
  id: string;
  severity: 'info' | 'warning';
  /** Security notices cannot be dismissed. They go away after updating past their maxVersion. */
  security: boolean;
  title: string;
  message: string;
  linkUrl: string | null;
  linkText: string | null;
}

/** Without a maxVersion, updating would never clear the notice, so it is treated as a normal announcement. */
function isSecurityNotice(entry: AnnouncementEntry): boolean {
  return entry.security === true && Boolean(entry.maxVersion);
}

/** The saved announcements that apply to this version now and have not been dismissed. */
export function activeAnnouncements(json: string, version: string, dismissedIds: readonly string[], now: number): Announcement[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  const parsed = announcementsSchema.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data
    .filter((entry) => {
      if (!entry.active) return false;
      if (entry.expiresAt && Date.parse(entry.expiresAt) <= now) return false;
      if (entry.maxVersion && !isVersionAtMost(version, entry.maxVersion)) return false;
      return isSecurityNotice(entry) || !dismissedIds.includes(entry.id);
    })
    .map((entry) => ({
      id: entry.id,
      severity: entry.severity,
      security: isSecurityNotice(entry),
      title: entry.title,
      message: entry.message,
      linkUrl: entry.linkUrl ?? null,
      linkText: entry.linkText || null,
    }));
}
