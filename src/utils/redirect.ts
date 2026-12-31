/** Where sign-in goes when no page, or no allowed page, was asked for. */
export const DEFAULT_SIGNED_IN_PATH = '/dashboard';

/** The signed-in pages a `next` value may point to, each with any path below it. */
const SIGNED_IN_PAGES = ['/dashboard', '/activity', '/settings'];

const UNSAFE_CHARACTERS = /[\\\u0000-\u001f\u007f]/;

/**
 * Returns rawPath if it names one of this app's signed-in pages, otherwise the fallback.
 * The check keeps the sign-in page from sending anyone to another site.
 */
export function sanitizeRedirectPath(rawPath: string | null | undefined, fallback = DEFAULT_SIGNED_IN_PATH): string {
  if (!rawPath) return fallback;
  const path = rawPath.trim();
  if (UNSAFE_CHARACTERS.test(path)) return fallback;
  const pathname = path.split(/[?#]/)[0];
  const allowed = SIGNED_IN_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  return allowed ? path : fallback;
}

/** The sign-in page, returning to nextPath afterwards. */
export function loginPath(nextPath?: string | null): string {
  const next = sanitizeRedirectPath(nextPath);
  return next === DEFAULT_SIGNED_IN_PATH ? '/login' : `/login?next=${encodeURIComponent(next)}`;
}
