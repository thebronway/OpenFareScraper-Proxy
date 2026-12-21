import packageInfo from '../package.json';

/** The app version, read from package.json so it never drifts from the release. */
export const APP_VERSION: string = packageInfo.version;
