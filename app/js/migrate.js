// Datenmigration v12 -> v13. Grundsatz: nie etwas löschen, nur ergänzen.
// Alle Felder aus v12 (Positionen, Plan, Journal, Genius, Dropbox, Merkliste, KS 36 …) bleiben unverändert.
export const SCHEMA = 13;
export const BACKUP_KEY = 'anlage-app-v1-vor-v13';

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

// Einmalige Sicherheitskopie vor der Migration (nur wenn noch keine existiert).
export function backupBeforeMigration(storage, rawString) {
  try {
    if (!rawString || storage.getItem(BACKUP_KEY)) return false;
    storage.setItem(BACKUP_KEY, rawString);
    return true;
  } catch { return false; }
}
