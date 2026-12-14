import { defaultSettings } from './calc.js';
import { DEFAULT_ETFS } from './etfs.js';
import { migrateState, backupBeforeMigration, defaultUi, SCHEMA, BACKUP_KEY, BACKUP_KEY_V14, BACKUP_KEY_V16 } from './migrate.js';
const KEY = 'anlage-app-v1';
export const clone = o => JSON.parse(JSON.stringify(o));
export function emptyState() {
  return { version: 1, schema: SCHEMA, ui: defaultUi(), settings: { ...defaultSettings(), etfs: clone(DEFAULT_ETFS), vermoegenZiel: 500000 }, positions: [], liquiditaet: 0, liquiditaetQuelle: null, fx: { rates: {}, date: null, quelle: null }, plan: null, demo: false, rebalChecks: {}, milestones: {}, ideas: null, watchlist: [], geniusPrefs: null, geniusComplete: false, lagebild: null, journal: { entries: [] }, deposits: [], transactions: [], rejectedIdeas: [], lastRebalance: null, ks36: {}, steuerErtraege: [], dropbox: { appKey: '' }, depotAnalyse: null, updated: null };
}
export function normalize(s) {
  const e = emptyState();
  const out = { ...e, ...s };
  out.settings = { ...e.settings, ...(s.settings || {}) };
  out.settings.targets = { ...e.settings.targets, ...((s.settings || {}).targets || {}) };
  out.settings.limits = { ...e.settings.limits, ...((s.settings || {}).limits || {}) };
  out.settings.crash = { ...e.settings.crash, ...((s.settings || {}).crash || {}) };
  if (!Array.isArray(out.settings.etfs) || !out.settings.etfs.length) out.settings.etfs = clone(DEFAULT_ETFS);
  out.positions = Array.isArray(out.positions) ? out.positions : [];
  out.fx = { ...e.fx, ...(s.fx || {}) };
  if (!out.settings.vermoegenZiel) out.settings.vermoegenZiel = 500000;
  if (!out.milestones) out.milestones = {};
  if (!Array.isArray(out.watchlist)) out.watchlist = [];
  if (!out.geniusPrefs) out.geniusPrefs = null;
  if (out.geniusComplete == null) out.geniusComplete = false;
  if (!out.lagebild) out.lagebild = null;
  if (!out.journal || !Array.isArray(out.journal.entries)) out.journal = { entries: [] };
  if (!Array.isArray(out.deposits)) out.deposits = [];
  if (!Array.isArray(out.transactions)) out.transactions = [];
  if (!Array.isArray(out.rejectedIdeas)) out.rejectedIdeas = [];
  if (!Array.isArray(out.steuerErtraege)) out.steuerErtraege = [];
  if (!out.ks36) out.ks36 = {};
  if (!out.dropbox) out.dropbox = { appKey: '' };
  if (out.lastRebalance === undefined) out.lastRebalance = null;
  if (out.liquiditaetQuelle === undefined || typeof out.liquiditaetQuelle !== 'object') out.liquiditaetQuelle = null;
  if (out.depotAnalyse === undefined || (out.depotAnalyse && typeof out.depotAnalyse !== 'object')) out.depotAnalyse = null;
  return migrateState(out).state;
}
export let lastMigration = { notes: [], backup: false };
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const m = migrateState(parsed);
      const from = Number(parsed.schema) || 12;
      if (m.changed && from < SCHEMA) {
        const b13 = from < 13 ? backupBeforeMigration(localStorage, raw, BACKUP_KEY) : false;
        const b14 = from < 14 ? backupBeforeMigration(localStorage, raw, BACKUP_KEY_V14) : false;
        const b16 = backupBeforeMigration(localStorage, raw, BACKUP_KEY_V16);
        lastMigration = { notes: m.notes, backup: b13 || b14 || b16 };
      }
      return normalize(m.state);
    }
  } catch (e) { console.warn(e); }
  return emptyState();
}
export function save(state) { state.updated = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(state)); }
export function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Keine gültige Sicherungsdatei.');
  if (obj.app !== 'anlage-app' || !obj.data) throw new Error('Diese Datei ist keine Sicherung dieser App.');
  return normalize(obj.data);
}
export function makeBackup(state) { return { app: 'anlage-app', version: 1, exportiert: new Date().toISOString(), data: state }; }
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
