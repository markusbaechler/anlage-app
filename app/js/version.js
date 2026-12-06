// Eine Stelle für die sichtbare App-Version (Footer, Einstellungen, Update-Banner).
export const APP_VERSION = '11';
export const APP_VERSION_LABEL = 'v11';
export const APP_STAND = '07.12.2026';
export const APP_CACHE = 'anlage-app-v11';
export function versionText() {
  return `${APP_VERSION_LABEL} · Stand ${APP_STAND}`;
}
