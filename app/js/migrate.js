// Datenmigration v12 -> v13 -> v14. Grundsatz: nie etwas löschen, nur ergänzen.
// Alle Felder (Positionen, Plan, Journal, Genius, Dropbox, Merkliste, KS 36 …) bleiben unverändert.
// v14 ergänzt nur die Schema-Nummer; der gelesene Saxo-Bericht (depotAnalyse) kommt erst dazu, wenn du einen lädst.
export const SCHEMA = 16;
export const BACKUP_KEY = 'anlage-app-v1-vor-v13';
export const BACKUP_KEY_V14 = 'anlage-app-v1-vor-v14';
export const BACKUP_KEY_V16 = 'anlage-app-v1-vor-v16';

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
  // v16: Cash zählt nur noch aus einem Saxo-Bericht oder als selbst erfasster Kontostand.
  // Ein Wert, der dem Plankapital des Aufbauplans entspricht, war nur eine Planzahl: Liquidität wird geleert, das Plankapital bleibt im Plan.
  if (from < 16) {
    const liq = Number(s.liquiditaet) || 0;
    if (liq > 0 && !s.liquiditaetQuelle) {
      const plan = s.plan && typeof s.plan === 'object' ? s.plan : null;
      const kap = Number(plan?.input?.kapital) || 0;
      const derived = planLiquiditaet(plan);
      if (plan && (near(liq, kap) || (derived != null && near(liq, derived)))) {
        if (!(kap > 0)) s.plan = { ...plan, input: { ...(plan.input || {}), kapital: liq } };
        s.liquiditaet = 0;
        s.liquiditaetQuelle = null;
        s.ui = { ...(s.ui || {}), liqHinweis: { alt: liq, planKapital: kap > 0 ? kap : liq } };
        notes.push('Liquidität ' + liq + ' war das Plankapital des Aufbauplans: geleert, im Plan behalten (Sicherheitskopie vorhanden).');
      } else {
        s.liquiditaetQuelle = { art: 'manuell', datum: null };
      }
      changed = true;
    }
  }
  return { state: s, changed, notes };
}
const near = (a, b) => Math.abs(a - b) < 1;
// Liquidität, die der Plan selbst erzeugt hat: Plankapital − gebuchte Tranchen + als eingegangen markierte Einzahlungen.
export function planLiquiditaet(plan) {
  const kap = Number(plan?.input?.kapital) || 0;
  if (!(kap > 0) || !Array.isArray(plan?.tranches)) return null;
  let v = kap;
  for (const t of plan.tranches) {
    if (t.einzahlungDone) v += Number(t.einzahlung) || 0;
    for (const i of t.items || []) if (i.done) v -= Number(i.appliedCHF) || 0;
  }
  return Math.max(0, v);
}

// Einmalige Sicherheitskopie vor der Migration (nur wenn unter diesem Schlüssel noch keine existiert).
export function backupBeforeMigration(storage, rawString, key = BACKUP_KEY) {
  try {
    if (!rawString || storage.getItem(key)) return false;
    storage.setItem(key, rawString);
    return true;
  } catch { return false; }
}
