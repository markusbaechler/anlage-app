import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../app/js/entdecken.js';

const raw = JSON.parse(readFileSync(new URL('../app/data/entdecken-2026-12.json', import.meta.url), 'utf8'));
const data = E.normalize(raw);

assert.equal(data.themes.length, 11);
assert.equal(E.counts(data).stocks, 110); // 11 × Top 10
const w = E.weightsOf(data);
assert.equal(Object.values(w).reduce((s, n) => s + n, 0), 100);
assert.deepEqual(w, E.defaultWeights());

for (const th of data.themes) {
  assert.ok((th.stocks || []).length >= 1, th.id + ' has stocks');
  assert.equal((th.top3 || []).length, 3, th.id + ' has top3');
  assert.equal((th.overvalued || []).length, 3, th.id + ' has 3 overvalued');
  assert.equal((th.undervalued || []).length, 3, th.id + ' has 3 undervalued');
  for (const r of th.top3) {
    assert.ok(r.reasoning && r.reasoning.length > 20, th.id + ' top3 reasoning');
    assert.ok(['Kernposition', 'Wette'].includes(r.category), th.id + ' category ' + r.category);
  }
}
const ov = E.overallLists(data);
assert.equal(ov.undervalued.length, 3);
assert.equal(ov.overvalued.length, 3);

const energie = E.findTheme(data, 'energie');
const bwxt = E.findStock(energie, 'BWXT');
assert.ok(bwxt, 'BWXT in Energie');
assert.equal(E.isDefenceExposure(bwxt), true);
assert.match(E.defenceNote(bwxt), /Navy|Rüstung/i);

const jsw = E.findStock(energie, '5631.T') || E.findStock(energie, '5631');
assert.ok(jsw, 'Japan Steel Works');
assert.equal(E.isDefenceExposure(jsw), true);

const robotik = E.findTheme(data, 'robotik');
const tdy = E.findStock(robotik, 'TDY');
assert.ok(tdy);
assert.equal(E.isDefenceExposure(tdy), true);

assert.equal(E.defenceInTheme(energie).length >= 2, true);
assert.ok(!E.isDefenceExposure(E.findStock(energie, 'KAP.IL')));

const rocheG = E.findStock(E.findTheme(data, 'gesundheit'), 'ROP.SW');
const rocheQ = E.findStock(E.findTheme(data, 'qualitaet'), 'ROP.SW');
assert.equal(rocheG.isin, 'CH1499059983');
assert.equal(rocheQ.isin, 'CH1499059983');
assert.equal(rocheG.yahooSymbol, 'ROP.SW');
assert.match(rocheG.name, /Roche/);

const ideas = JSON.parse(readFileSync(new URL('../app/data/ideas.json', import.meta.url), 'utf8'));
const notes = JSON.stringify(ideas);
assert.match(notes, /ROP\.SW/);
assert.match(notes, /CH1499059983/);
assert.match(notes, /Genussschein/);
assert.doesNotMatch(notes, /Roche \(RO, SIX\)/);

const rows = energie.comparison.rows;
const byScore = E.sortRows(rows, 'score', 'desc');
assert.ok(byScore[0].score >= byScore[1].score);
const byName = E.sortRows(rows, 'name', 'asc');
assert.ok(byName[0].name.localeCompare(byName[1].name, 'de-CH') <= 0);
const withNull = E.sortRows([{ score: null, name: 'x' }, { score: 10, name: 'y' }], 'score', 'desc');
assert.equal(withNull[0].name, 'y');

const idea = E.asIdea(bwxt, energie);
assert.equal(idea.yahooTicker, 'BWXT');
assert.match(idea.counterThesis, /Rüstung direkt/);
assert.ok(idea.metrics.length >= 1);

assert.equal(E.stockKey('energie', bwxt), 'entdecken/energie/BWXT');
assert.equal(E.stockHref('energie', bwxt), '#entdecken/energie/BWXT');
assert.equal(E.inferCategory({ marketCap: { v: 10 }, fundamentals: { operatingMargin: { v: 20 }, netDebtEbitda: { v: 1 } } }), 'Kernposition');
assert.equal(E.inferCategory({ marketCap: { v: 0.4 }, fundamentals: { operatingMargin: { v: -5 } } }), 'Wette');

const unge = E.isUngeprueft({ v: 1, status: 'ungeprüft' });
assert.equal(unge, true);
assert.equal(E.isUngeprueft({ v: 1 }), false);

assert.ok(E.isEuropeUnderweight({ region: 'Europa', country: 'Frankreich' }));
assert.ok(!E.isEuropeUnderweight({ region: 'Europa', country: 'Schweiz' }));

console.log('entdecken tests ok');
