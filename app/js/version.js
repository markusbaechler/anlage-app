// Eine Stelle für die sichtbare App-Version (Footer, Einstellungen, Update-Banner).
export const APP_VERSION = '12';
export const APP_VERSION_LABEL = 'v12';
export const APP_STAND = '07.12.2026';
export const APP_CACHE = 'anlage-app-v12';
export function versionText() {
  return `${APP_VERSION_LABEL} · Stand ${APP_STAND}`;
}
