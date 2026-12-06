import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizePrefs, DEFAULT_PREFS, composeMix, pickEtf, toBasisMix, weightedTerPct, migrateView
} from '../app/js/genius.js';
import * as BL from '../app/js/bl.js';

const universum = JSON.parse(readFileSync(new URL('../app/data/etf-universum.json', import.meta.url), 'utf8'));
const lage = JSON.parse(readFileSync(new URL('../app/data/lagebild-2026-12.json', import.meta.url), 'utf8'));
const ann = JSON.parse(readFileSync(new URL('../app/data/bl-annahmen-2026-12.json', import.meta.url), 'utf8'));
const etfs = universum.etfs;

const p = normalizePrefs(DEFAULT_PREFS);
assert.equal(p.risiko, 'hoch');
assert.equal(p.regionen.europa, 'leicht-unter');
assert.equal(p.regionen.japan, 'leicht-ueber');
assert.equal(p.regionen.em, 'neutral');
assert.equal(p.chAnteil, 20);
assert.equal(p.taktik, 'leicht');
assert.equal(p.ankerGdp, 50);
assert.equal(p.maxRegion, 45);
assert.equal(migrateView('kein', 'em'), 'neutral');
assert.equal(migrateView('unter', 'europa'), 'leicht-unter');

const mkt = BL.mktShare(ann);
assert.equal(mkt.usa, 64.66);
assert.ok(mkt.em > 11 && mkt.em < 12);
const gdp = BL.gdpShare(ann);
assert.ok(gdp.usa > 28 && gdp.usa < 29, gdp.usa);
assert.ok(gdp.em > 39 && gdp.em < 41, gdp.em);

const anker = BL.applyChRule(BL.blendAnchor(ann, 50), 20);
assert.equal(anker.schweiz, 20);
assert.ok(anker.usa < 45, 'Anker USA nach 50/50 und CH-Regel muss unter 45 % liegen: ' + anker.usa);
assert.ok(Math.abs(anker.usa + anker.europaRest + anker.japan + anker.schweiz + anker.em - 100) < 0.05);

// Default-Fragebogen (Europa leicht unter, nicht raus): USA nicht über der Kappe
const mixDef = composeMix(p, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann });
const sumDef = mixDef.lines.reduce((s, l) => s + l.weight, 0);
assert.ok(Math.abs(sumDef - 100) < 0.3, sumDef);
assert.ok(mixDef.weights.usa <= 45, 'USA im Default-Mix über 45 %: ' + mixDef.weights.usa);
assert.ok(mixDef.lines.every(l => l.etf.isin && l.etf.six.length));
const chD = mixDef.lines.find(l => l.block === 'schweiz');
assert.ok(chD && Math.abs(chD.weight - 20) < 1, chD);

// Markus-Szenario: USA neutral, Europa raus, Japan über, CH 20, leichte Taktik
const pRaus = normalizePrefs({
  ...DEFAULT_PREFS,
  regionen: { usa: 'neutral', europa: 'raus', japan: 'leicht-ueber', em: 'neutral', schweiz: 'neutral' },
});
const mixRaus = composeMix(pRaus, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann });
const sumR = mixRaus.lines.reduce((s, l) => s + l.weight, 0);
assert.ok(Math.abs(sumR - 100) < 0.3, sumR);
assert.equal(mixRaus.weights.europaRest, 0);
assert.ok(!mixRaus.lines.some(l => l.block === 'europaRest'), 'Europa-ETF muss entfallen');
assert.ok(mixRaus.weights.usa <= 45, mixRaus.weights.usa);
assert.ok(mixRaus.steps.some(s => s.skipped || /nicht wieder über 0/.test(s.text)));
const chR = mixRaus.lines.find(l => l.block === 'schweiz');
const usR = mixRaus.lines.find(l => l.block === 'usa');
const jpR = mixRaus.lines.find(l => l.block === 'japan');
const emR = mixRaus.lines.find(l => l.block === 'em');
assert.ok(chR && Math.abs(chR.weight - 20) < 1, chR);
assert.ok(usR && usR.etf.isin, usR);
assert.ok(jpR, 'Japan-Linie erwartet');
assert.ok(emR, 'EM-Linie erwartet, weil der Anker Schwellenländer enthält');
assert.ok(mixRaus.weightedTer > 0 && mixRaus.weightedTer < 0.25, mixRaus.weightedTer);
assert.equal(mixRaus.basisChf, 250000);
const chfSum = mixRaus.lines.reduce((s, l) => s + l.chf, 0);
assert.ok(Math.abs(chfSum - 250000) <= 3, chfSum);
assert.ok(mixRaus.waterfall && mixRaus.waterfall.find(r => r.block === 'europaRest').ende === 0);
assert.ok(mixRaus.stats && mixRaus.stats.vol > 5 && mixRaus.stats.expectedValuation > 0);

const bm = toBasisMix(mixRaus);
assert.ok(Math.abs(bm.reduce((s, x) => s + x.weight, 0) - 1) < 0.01);

// 2–3-Pfad bei Europa = 0 darf keinen Welt-ETF verwenden
const simpleRaus = composeMix({ ...pRaus, einfachheit: '2-3' }, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann });
assert.ok(!simpleRaus.lines.some(l => l.block === 'welt' || l.block === 'europaRest'), simpleRaus.lines.map(l => l.block));

// hedge still works in simple un-zeroed path
const simpleHedge = composeMix({ ...p, einfachheit: '2-3', waehrung: 'hedge', regionen: { ...p.regionen, europa: 'neutral', japan: 'neutral' } }, lage, etfs, { annahmen: ann });
const worldLine = simpleHedge.lines.find(l => l.block === 'welt');
if (worldLine) assert.ok(worldLine.etf.waehrungsgesichert, worldLine.etf.id);

const spi = pickEtf(etfs, 'schweiz', { ertrag: 'egal', waehrung: 'offen' });
assert.ok(['ch-ubs-spi-dis', 'ch-ishares-spi'].includes(spi.id), spi.id);
for (const l of mixRaus.lines) assert.match(l.etf.isin, /^(IE|CH|LU)[A-Z0-9]+$/);

console.log('Genius default mix (Fragebogen-Prefill):');
for (const l of mixDef.lines) console.log(' ', l.weight + '%', l.etf.ticker, l.etf.isin, 'TER', l.etf.ter, 'CHF', l.chf, l.block);
console.log('  USA weight', mixDef.weights.usa, 'TER', mixDef.weightedTer.toFixed(3) + '%');

console.log('Genius Markus-Mix (USA neutral, Europa raus, Japan über, CH 20, Taktik leicht):');
for (const l of mixRaus.lines) console.log(' ', l.weight + '%', l.etf.ticker, l.etf.isin, 'TER', l.etf.ter, 'CHF', l.chf, l.block);
console.log('weighted TER', mixRaus.weightedTer.toFixed(3) + '%');
console.log('model E[r] valuation', mixRaus.stats.expectedValuation.toFixed(2) + '%', 'vol', mixRaus.stats.vol.toFixed(2) + '%');
console.log('anker E[r]', mixRaus.statsAnker.expected.toFixed(2), 'vol', mixRaus.statsAnker.vol.toFixed(2));
if (mixRaus.statsBaseline) console.log('baseline E[r]', mixRaus.statsBaseline.expected.toFixed(2), 'vol', mixRaus.statsBaseline.vol.toFixed(2));
console.log('waterfall');
for (const r of mixRaus.waterfall) console.log(' ', r.block, r.anker, r.bewertung, r.meinungen, r.streuung, '=>', r.ende);
console.log('er', Object.fromEntries(Object.entries(mixRaus.expectedReturns).map(([k,v]) => [k, v.chf])));
console.log('genius tests ok');
