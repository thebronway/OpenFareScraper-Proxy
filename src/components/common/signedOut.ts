import { loginPath } from '@/utils/redirect';

/** After a 401: goes to the sign-in page, returning to this page afterwards. */
export function goToLogin(): void {
  window.location.assign(loginPath(window.location.pathname + window.location.search));
}
