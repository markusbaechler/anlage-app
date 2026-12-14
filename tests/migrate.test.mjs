import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateState, backupBeforeMigration, BACKUP_KEY, BACKUP_KEY_V14, SCHEMA } from '../app/js/migrate.js';
import { normalize } from '../app/js/store.js';

const raw = readFileSync(new URL('./fixtures/v12-test-state.json', import.meta.url), 'utf8');
const old = JSON.parse(raw);
const m = migrateState(structuredClone(old));
assert.equal(m.changed, true); assert.equal(m.state.schema, SCHEMA); assert.ok(m.notes.length);
assert.deepEqual(m.state.ui, { theseChecked: {}, monatDone: null, kaufEntwurf: null });
// nichts entfernt, nichts verändert
for (const [k, v] of Object.entries(old)) assert.deepEqual(m.state[k], v, k);
// idempotent
const m2 = migrateState(m.state); assert.equal(m2.changed, false); assert.deepEqual(m2.state, m.state);
// vorhandene ui-Werte bleiben
const m3 = migrateState({ ...old, ui: { monatDone: '2026-11', eigenes: 1 } });
assert.equal(m3.state.ui.monatDone, '2026-11'); assert.equal(m3.state.ui.eigenes, 1); assert.deepEqual(m3.state.ui.theseChecked, {});
// Unsinn bleibt unverändert
assert.equal(migrateState(null).state, null);
// Sicherheitskopie genau einmal
const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); } };
assert.equal(backupBeforeMigration(mem, raw), true); assert.equal(mem.d[BACKUP_KEY], raw);
assert.equal(backupBeforeMigration(mem, '{"anders":1}'), false); assert.equal(mem.d[BACKUP_KEY], raw);
// v13 -> v14: verlustfrei, nur Schema-Nummer; depotAnalyse kommt erst mit einem Bericht dazu
assert.equal(SCHEMA, 14);
const v13 = { ...structuredClone(m.state), schema: 13 };
const m13 = migrateState(structuredClone(v13));
assert.equal(m13.changed, true); assert.equal(m13.state.schema, 14);
for (const [k, v] of Object.entries(v13)) if (k !== 'schema') assert.deepEqual(m13.state[k], v, k);
assert.ok(m13.notes[0].includes('v13 auf v14'));
const n13 = normalize(m13.state);
assert.equal(n13.depotAnalyse, null);
for (const k of ['positions', 'transactions', 'plan', 'journal', 'liquiditaet', 'settings', 'geniusPrefs']) if (k in v13) assert.deepEqual(n13[k] ?? null, normalize(v13)[k] ?? null, k);
const mem2 = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); } };
assert.equal(backupBeforeMigration(mem2, JSON.stringify(v13), BACKUP_KEY_V14), true); assert.equal(mem2.d[BACKUP_KEY], undefined);
console.log('migrate ok');
