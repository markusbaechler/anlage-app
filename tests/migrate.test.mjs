import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateState, backupBeforeMigration, planLiquiditaet, BACKUP_KEY, BACKUP_KEY_V14, BACKUP_KEY_V16, SCHEMA } from '../app/js/migrate.js';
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
assert.equal(SCHEMA, 16);
const v13 = { ...structuredClone(m.state), schema: 13 };
const m13 = migrateState(structuredClone(v13));
assert.equal(m13.changed, true); assert.equal(m13.state.schema, 16);
for (const [k, v] of Object.entries(v13)) if (k !== 'schema') assert.deepEqual(m13.state[k], v, k);
assert.ok(m13.notes[0].includes('v13 auf v16'));
const n13 = normalize(m13.state);
assert.equal(n13.depotAnalyse, null);
for (const k of ['positions', 'transactions', 'plan', 'journal', 'liquiditaet', 'settings', 'geniusPrefs']) if (k in v13) assert.deepEqual(n13[k] ?? null, normalize(v13)[k] ?? null, k);
const mem2 = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); } };
assert.equal(backupBeforeMigration(mem2, JSON.stringify(v13), BACKUP_KEY_V14), true); assert.equal(mem2.d[BACKUP_KEY], undefined);
// v15 -> v16: Plankapital war als Liquidität erfasst (Fixture frei erfunden: Plan 500000, Liquidität 500000, nichts investiert)
const raw15 = readFileSync(new URL('./fixtures/v15-plan-liq-state.json', import.meta.url), 'utf8');
const v15 = JSON.parse(raw15); assert.equal(v15.liquiditaet, 500000); assert.equal(v15.plan.input.kapital, 500000);
const m16 = migrateState(structuredClone(v15));
assert.equal(m16.changed, true); assert.equal(m16.state.schema, 16);
assert.equal(m16.state.liquiditaet, 0); assert.equal(m16.state.liquiditaetQuelle, null);
assert.deepEqual(m16.state.ui.liqHinweis, { alt: 500000, planKapital: 500000 });
assert.equal(m16.state.plan.input.kapital, 500000, 'Aufbauplan kennt das Plankapital weiter');
assert.deepEqual(m16.state.plan, v15.plan, 'Plan unverändert');
for (const [k, v] of Object.entries(v15)) if (!['schema', 'liquiditaet', 'ui'].includes(k)) assert.deepEqual(m16.state[k], v, k);
const m16b = migrateState(m16.state); assert.equal(m16b.changed, false, 'idempotent'); assert.deepEqual(m16b.state, m16.state);
// Sicherheitskopie behält den alten Wert
const mem3 = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); } };
assert.equal(backupBeforeMigration(mem3, raw15, BACKUP_KEY_V16), true); assert.equal(JSON.parse(mem3.d[BACKUP_KEY_V16]).liquiditaet, 500000);
// Echtes, selbst erfasstes Cash (ohne Plan oder abweichend vom Plankapital) bleibt und gilt als «von dir erfasst»
const real = migrateState({ ...structuredClone(v15), liquiditaet: 123456.78 });
assert.equal(real.state.liquiditaet, 123456.78); assert.equal(real.state.liquiditaetQuelle.art, 'manuell'); assert.equal(real.state.ui.liqHinweis, undefined);
const noPlan = migrateState({ ...structuredClone(old), schema: 15 }); assert.equal(noPlan.state.liquiditaet, old.liquiditaet); assert.equal(noPlan.state.liquiditaetQuelle.art, 'manuell');
// Plan mit schon abgehakten Tranchen: vom Plan erzeugte Restliquidität wird ebenfalls geleert
const part = structuredClone(v15); part.plan.tranches[0].items[0].done = true; part.plan.tranches[0].items[0].appliedCHF = 10000; part.liquiditaet = 490000;
assert.equal(planLiquiditaet(part.plan), 490000);
assert.equal(migrateState(part).state.liquiditaet, 0);
// Schon auf Schema 16 mit echtem Cash: nichts ändern
const done16 = { ...structuredClone(v15), schema: 16, liquiditaet: 500000, liquiditaetQuelle: { art: 'saxo', stichtag: '2026-12-11' } };
assert.equal(migrateState(done16).changed, false); assert.equal(migrateState(done16).state.liquiditaet, 500000);
console.log('migrate ok');
