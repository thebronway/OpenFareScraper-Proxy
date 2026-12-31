export const DEFAULT_UPDATE_CHECKS = true;

/** How long an update banner stays hidden: a day, or until a newer version is released. */
export const UPDATE_DISMISS_MODES = ['24h', 'forever'] as const;
export type UpdateDismissMode = (typeof UPDATE_DISMISS_MODES)[number];
export const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
