import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as H from '../app/js/heute.js';

const thesen = JSON.parse(readFileSync(new URL('../app/data/thesen-status.json', import.meta.url), 'utf8'));
const pos = (o) => ({ id: o.ticker, titel: o.titel, ticker: o.ticker, isin: o.isin || '', stueck: o.stueck ?? 10, baustein: 'ideen' });
const baseStatus = (positions, extra = {}) => ({ total: 100000, positions, limits: [], inBand: { basis: true, ideen: true, liquiditaet: true, gold: true }, missing: [], ...extra });
const ctx = (state, extra = {}) => ({ state: { ui: {}, journal: { entries: [] }, lastRebalance: '2026-11-30', fx: { date: '2026-12-11' }, ...state }, status: baseStatus(state.positions || [], extra.status), plan: null, thesenStatus: thesen, today: '2026-12-12' });

// Gehaltene Thesen: nur Titel im Depot
const held = H.heldTheses([pos({ titel: 'Helus', ticker: 'HELP' }), pos({ titel: 'Nicht mehr', ticker: 'CCJ', stueck: 0 })], thesen);
assert.deepEqual(held.map(t => t.id), ['HELP']);
assert.equal(H.heldTheses([pos({ titel: 'Kurita', ticker: '6370.T' })], thesen)[0].id, '6370'); // Yahoo-Ticker
assert.equal(H.heldTheses([pos({ titel: 'per ISIN', ticker: 'X', isin: 'CA4234921076' })], thesen)[0].id, 'HELP');
assert.equal(H.heldTheses([], thesen).length, 0);

// Leerer Zustand: genau eine Einladung zum Aufbauplan
let a = H.nextActions({ ...ctx({ positions: [], liquiditaet: 0, plan: null }), status: baseStatus([], { total: 0 }) });
assert.equal(a.length, 1); assert.equal(a[0].href, '#depot/aufbau'); assert.match(a[0].titel, /Aufbauplan/);

// Mit Helus: These prüfen; Cameco/Kurita (nicht gehalten) erscheinen nicht
const s = { positions: [pos({ titel: 'Helus Pharma', ticker: 'HELP' })], liquiditaet: 1000 };
a = H.nextActions(ctx(s));
const ids = a.map(x => x.id);
assert.ok(ids.includes('these-HELP'), ids);
assert.ok(!ids.some(i => /CCJ|6370/.test(i)), ids);
assert.equal(a[0].id, 'these-HELP'); // gelb vor todo
assert.match(H.plainThesis(a[0]) || a[0].warum, /\S/);
assert.ok(ids.includes('monat'));
// Sortierung: rot zuerst
a = H.nextActions(ctx(s, { status: { limits: [{ level: 'rot', name: 'Helus Pharma', ist: 3, max: 2, excessCHF: 900 }] } }));
assert.equal(a[0].level, 'rot');
// These geprüft: 30 Tage Ruhe
a = H.nextActions(ctx({ ...s, ui: { theseChecked: { HELP: '2026-12-01' } } }));
assert.ok(!a.some(x => x.id === 'these-HELP'));
a = H.nextActions(ctx({ ...s, ui: { theseChecked: { HELP: '2026-10-01' } } }));
assert.ok(a.some(x => x.id === 'these-HELP'));
// Monat erledigt verschwindet
a = H.nextActions(ctx({ ...s, ui: { monatDone: '2026-12' } }));
assert.ok(!a.some(x => x.id === 'monat'));
// Gesamtampel
assert.equal(H.overall({ status: { total: 0 }, plan: null }, []), 'grau');
assert.equal(H.overall({ status: { total: 1 } }, [{ level: 'gelb' }]), 'gelb');
assert.equal(H.overall({ status: { total: 1 } }, [{ level: 'todo' }]), 'gruen');
// v16: Plan ohne echte Daten: genau eine ruhige Aufforderung, Saxo-Bericht zu laden (Plankapital zählt nicht)
a = H.nextActions({ ...ctx({ positions: [], liquiditaet: 0, plan: { tranches: [], input: { kapital: 500000 } } }), status: baseStatus([], { total: 0 }) });
assert.equal(a.length, 1); assert.equal(a[0].id, 'daten'); assert.equal(a[0].href, '#depot/analyse');
console.log('heute ok');
