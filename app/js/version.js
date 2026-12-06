// Eine Stelle für die sichtbare App-Version (Footer, Einstellungen, Update-Banner).
export const APP_VERSION = '10';
export const APP_VERSION_LABEL = 'v10';
export const APP_STAND = '06.12.2026';
export const APP_CACHE = 'anlage-app-v10';
export function versionText() {
  return `${APP_VERSION_LABEL} · Stand ${APP_STAND}`;
}
