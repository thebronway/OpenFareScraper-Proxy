/** The periods the Activity page can show, in days counting today. History is kept for 30 days. */
export const ACTIVITY_RANGES = [
  { id: 'today', label: 'Today', days: 1 },
  { id: '7d', label: '7 Days', days: 7 },
  { id: '30d', label: '30 Days', days: 30 },
] as const;

export type ActivityRange = (typeof ACTIVITY_RANGES)[number];

/** The range named in the page's URL, or Today for anything else. */
export function activityRange(value: unknown): ActivityRange {
  return ACTIVITY_RANGES.find((range) => range.id === value) ?? ACTIVITY_RANGES[0];
}
