// Eine Stelle für die sichtbare App-Version (Footer, Einstellungen, Update-Banner).
export const APP_VERSION = '13';
export const APP_VERSION_LABEL = 'v13';
export const APP_STAND = '12.12.2026';
export const APP_CACHE = 'anlage-app-v13';
export function versionText() {
  return `${APP_VERSION_LABEL} · Stand ${APP_STAND}`;
}
