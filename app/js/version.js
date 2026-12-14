// Eine Stelle für die sichtbare App-Version (Footer, Einstellungen, Update-Banner).
export const APP_VERSION = '15';
export const APP_VERSION_LABEL = 'v15';
export const APP_STAND = '15.12.2026';
export const APP_CACHE = 'anlage-app-v15';
export function versionText() {
  return `${APP_VERSION_LABEL} · Stand ${APP_STAND}`;
}
