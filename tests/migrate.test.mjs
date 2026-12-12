import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateState, backupBeforeMigration, BACKUP_KEY, SCHEMA } from '../app/js/migrate.js';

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
console.log('migrate ok');
