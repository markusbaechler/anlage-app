// Datenmigration v12 -> v13 -> v14. Grundsatz: nie etwas löschen, nur ergänzen.
// Alle Felder (Positionen, Plan, Journal, Genius, Dropbox, Merkliste, KS 36 …) bleiben unverändert.
// v14 ergänzt nur die Schema-Nummer; der gelesene Saxo-Bericht (depotAnalyse) kommt erst dazu, wenn du einen lädst.
export const SCHEMA = 14;
export const BACKUP_KEY = 'anlage-app-v1-vor-v13';
export const BACKUP_KEY_V14 = 'anlage-app-v1-vor-v14';

export function defaultUi() {
  return { theseChecked: {}, monatDone: null, kaufEntwurf: null };
}

// Nimmt den rohen (geparsten) Zustand und gibt { state, changed, notes } zurück.
export function migrateState(raw) {
  const notes = [];
  if (!raw || typeof raw !== 'object') return { state: raw, changed: false, notes };
  const s = { ...raw };
  let changed = false;
  const ui = (s.ui && typeof s.ui === 'object') ? s.ui : {};
  const merged = { ...defaultUi(), ...ui };
  if (!merged.theseChecked || typeof merged.theseChecked !== 'object') merged.theseChecked = {};
  if (JSON.stringify(merged) !== JSON.stringify(s.ui)) { s.ui = merged; changed = true; }
  const from = Number(s.schema) || 12;
  if (from < SCHEMA) {
    s.schema = SCHEMA;
    changed = true;
    notes.push(`Daten von v${from} auf v${SCHEMA} ergänzt (nichts entfernt).`);
  }
  return { state: s, changed, notes };
}

// Einmalige Sicherheitskopie vor der Migration (nur wenn unter diesem Schlüssel noch keine existiert).
export function backupBeforeMigration(storage, rawString, key = BACKUP_KEY) {
  try {
    if (!rawString || storage.getItem(key)) return false;
    storage.setItem(key, rawString);
    return true;
  } catch { return false; }
}
