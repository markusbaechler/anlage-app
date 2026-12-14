import assert from 'node:assert/strict';
import * as R from '../app/js/routes.js';
import { SITEMAP } from '../app/js/sitemap.js';

// Alte Links -> neue Orte
const map = {
  '': '#heute', '#': '#heute', '#start': '#heute', '#aufbau': '#depot/aufbau', '#portfolio': '#depot/positionen', '#rebalancing': '#depot/ausgleich',
  '#themen': '#ideen', '#themen/wasser': '#ideen/wasser', '#themen/wasser/6370': '#ideen/wasser/6370',
  '#entdecken': '#ideen/entdecken', '#entdecken/energie/BWXT': '#ideen/entdecken/energie/BWXT',
  '#lage': '#verstehen/lage', '#journal': '#verstehen/journal',
  '#analyse': '#verstehen', '#analyse/blick': '#verstehen/durchblick', '#analyse/risiko': '#verstehen/risiko', '#analyse/scoreboard': '#verstehen/rueckblick',
  '#analyse/performance': '#verstehen/rueckblick', '#analyse/kosten': '#verstehen/steuern', '#analyse/bericht': '#verstehen/brief', '#analyse/ziel': '#verstehen/ziel',
  '#genius': '#mix', '#genius/fragen/3': '#mix/fragen/3', '#genius/mix': '#mix/2', '#settings': '#einstellungen',
};
for (const [a, z] of Object.entries(map)) assert.equal(R.legacyRedirect(a), z, `${a} -> ${z}`);
// Neue Adressen werden nicht umgeleitet
for (const h of ['#heute', '#depot', '#depot/aufbau', '#ideen', '#ideen/entdecken', '#verstehen/risiko', '#kauf/2', '#monat/1', '#mix/3', '#einstellungen'])
  assert.equal(R.legacyRedirect(h), null, h);

// parseRoute
let r = R.parseRoute('#ideen/entdecken/energie/BWXT');
assert.equal(r.nav, 'ideen'); assert.equal(r.legacy.view, 'entdecken'); assert.equal(r.legacy.themeId, 'energie'); assert.equal(r.legacy.ideaId, 'BWXT');
r = R.parseRoute('#ideen/wasser/6370'); assert.equal(r.legacy.view, 'themen'); assert.equal(r.legacy.themeId, 'wasser');
r = R.parseRoute('#kauf/3'); assert.equal(r.nav, 'ideen'); assert.equal(r.step, '3');
r = R.parseRoute('#monat/2'); assert.equal(r.nav, 'depot');
r = R.parseRoute('#mix/fragen/4'); assert.equal(r.nav, 'verstehen'); assert.equal(r.step, 'fragen'); assert.equal(r.legacy.view, 'genius');
r = R.parseRoute('#verstehen/risiko'); assert.equal(r.key, 'verstehen/risiko'); assert.equal(r.legacy.view, 'analyse');
assert.equal(R.parseRoute('#heute').area, 'heute');
assert.equal(R.AREAS.length, 4);

// rewriteLinks
assert.equal(R.rewriteLinks('<a href="#analyse/blick">x</a><a href="#">y</a><a href="#heute">z</a>'), '<a href="#verstehen/durchblick">x</a><a href="#">y</a><a href="#heute">z</a>');

// Fachansicht pro Bildschirm
const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); } };
assert.deepEqual(R.readFach(mem), {});
R.setFach(mem, 'depot', true); R.setFach(mem, 'verstehen/risiko', true); R.setFach(mem, 'depot', false);
assert.deepEqual(R.readFach(mem), { 'verstehen/risiko': true });
mem.d[R.FACH_KEY] = 'kaputt'; assert.deepEqual(R.readFach(mem), {});

// Karte: jede Zeile zeigt auf eine neue (nicht umgeleitete) Adresse
assert.ok(SITEMAP.length >= 25);
for (const row of SITEMAP) {
  assert.ok(row.alt && row.neu && row.href && row.expect, JSON.stringify(row));
  assert.equal(R.legacyRedirect(row.href), null, `Karte ${row.href} ist neu`);
}
{ const r = R.parseRoute('#depot/analyse'); assert.equal(r.area, 'depot'); assert.equal(r.sub, 'analyse'); assert.equal(r.key, 'depot/analyse'); }
console.log('routes ok:', Object.keys(map).length, 'Weiterleitungen,', SITEMAP.length, 'Karte-Zeilen');
