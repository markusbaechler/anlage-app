import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizePrefs, DEFAULT_PREFS, worldBlocks, neutralWeights,
  applyPreferences, applyTilts, composeMix, pickEtf, toBasisMix, weightedTerPct, VIEW_PP
} from '../app/js/genius.js';

const universum = JSON.parse(readFileSync(new URL('../app/data/etf-universum.json', import.meta.url), 'utf8'));
const lage = JSON.parse(readFileSync(new URL('../app/data/lagebild-2026-12.json', import.meta.url), 'utf8'));
const etfs = universum.etfs;

const p = normalizePrefs(DEFAULT_PREFS);
assert.equal(p.risiko, 'hoch');
assert.equal(p.regionen.europa, 'leicht-unter');
assert.equal(p.regionen.japan, 'leicht-ueber');
assert.equal(p.chAnteil, 20);
assert.equal(p.taktik, 'leicht');

const b = worldBlocks(lage);
assert.equal(b.usa, 72.85);
assert.equal(b.japan, 5.67);
assert.ok(Math.abs(b.europaRest - (3.52 + 3.42 + 12.17)) < 0.05);

const n = neutralWeights(p, lage);
assert.equal(n.schweiz, 20);
assert.ok(n.usa > 55 && n.usa < 62, n.usa);
assert.ok(n.japan > 4 && n.japan < 6, n.japan);
assert.equal(n.em, 0);
const sumN = n.schweiz + n.usa + n.japan + n.europaRest;
assert.ok(Math.abs(sumN - 100) < 0.2, sumN);

const pref = applyPreferences(n, p);
assert.ok(pref.weights.japan > n.japan, 'Japan sollte steigen');
assert.ok(pref.weights.europaRest < n.europaRest, 'Europa-Rest sollte sinken');
assert.equal(pref.weights.schweiz, 20);

const tilted = applyTilts(pref.weights, p, lage);
assert.equal(tilted.faktor, 0.5);
// US tilt -2 * 0.5 = -1, so a bit lower
assert.ok(tilted.weights.usa < pref.weights.usa + 0.2);

const none = applyTilts(pref.weights, { ...p, taktik: 'keine' }, lage);
assert.equal(none.weights.usa, pref.weights.usa);

const mix = composeMix(p, lage, etfs, { capital: 500000, basisShare: 50 });
assert.ok(mix.lines.length >= 3 && mix.lines.length <= 6, mix.lines.map(l => l.etf.id + ':' + l.weight));
const sumW = mix.lines.reduce((s, l) => s + l.weight, 0);
assert.ok(Math.abs(sumW - 100) < 0.3, sumW);
assert.ok(mix.basisChf === 250000);
assert.ok(mix.lines.every(l => l.etf.isin && l.etf.six.length));
const ch = mix.lines.find(l => l.block === 'schweiz');
assert.ok(ch && Math.abs(ch.weight - 20) < 1, ch);
assert.ok(ch.etf.ter <= 0.10);
const jp = mix.lines.find(l => l.block === 'japan');
assert.ok(jp, 'Japan-Linie erwartet');
assert.ok(mix.weightedTer > 0 && mix.weightedTer < 0.25, mix.weightedTer);
const bm = toBasisMix(mix);
assert.ok(Math.abs(bm.reduce((s, x) => s + x.weight, 0) - 1) < 0.01);

// hedge prefers CHF-hedged world in simple mode
const simpleHedge = composeMix({ ...p, einfachheit: '2-3', waehrung: 'hedge', regionen: { ...p.regionen, japan: 'neutral' } }, lage, etfs);
const worldLine = simpleHedge.lines.find(l => l.block === 'welt');
assert.ok(worldLine.etf.waehrungsgesichert, worldLine.etf.id);

// cheapest unhedged world in simple mode
const simple = composeMix({ ...p, einfachheit: '2-3', waehrung: 'offen', regionen: { usa:'neutral', europa:'neutral', japan:'neutral', em:'kein' }, taktik:'keine' }, lage, etfs);
const w2 = simple.lines.find(l => l.block === 'welt');
assert.equal(w2.etf.id, 'welt-ubs-acc');

// all selected SIX listed, no invented isins
for (const l of mix.lines) assert.match(l.etf.isin, /^(IE|CH|LU)[A-Z0-9]+$/);

// pickEtf liquid cheap SPI
const spi = pickEtf(etfs, 'schweiz', { ertrag: 'egal', waehrung: 'offen' });
assert.ok(['ch-ubs-spi-dis','ch-ishares-spi'].includes(spi.id), spi.id);

console.log('Genius default mix:');
for (const l of mix.lines) console.log(' ', l.weight + '%', l.etf.ticker, l.etf.isin, 'TER', l.etf.ter, 'CHF', l.chf, l.block);
console.log('weighted TER', mix.weightedTer.toFixed(3) + '%', 'steps', mix.steps.length);
console.log('genius tests ok');

// Migration der alten Dreierskala
assert.equal(normalizePrefs({ regionen: { europa: 'unter', japan: 'ueber', em: 'kein' } }).regionen.europa, 'leicht-unter');
assert.equal(normalizePrefs({ regionen: { europa: 'unter', japan: 'ueber', em: 'kein' } }).regionen.japan, 'leicht-ueber');
assert.equal(normalizePrefs({ regionen: { em: 'kein' } }).regionen.em, 'raus');
assert.equal(VIEW_PP['leicht-unter'], -5);
assert.equal(VIEW_PP['stark-unter'], -15);

// Europa raus (0 %): kein Europa-ETF, Gewicht bleibt 0, Tilts heben es nicht an
const pRaus = normalizePrefs({ ...DEFAULT_PREFS, regionen: { ...DEFAULT_PREFS.regionen, europa: 'raus', japan: 'leicht-ueber', usa: 'neutral', em: 'raus' } });
assert.equal(pRaus.regionen.europa, 'raus');
const mixRaus = composeMix(pRaus, lage, etfs, { capital: 500000, basisShare: 50 });
assert.ok(!mixRaus.lines.some(l => l.block === 'europaRest'), 'Europa-ETF muss entfallen: ' + mixRaus.lines.map(l => l.block + ':' + l.weight));
assert.ok((mixRaus.weights.europaRest || 0) < 0.05, mixRaus.weights.europaRest);
assert.ok(mixRaus.steps.some(s => s.skipped || /nicht angewendet|nicht wieder über 0/.test(s.text)), mixRaus.steps.filter(s => s.typ === 'tilt').map(s => s.text).join('\n'));
const sumR = mixRaus.lines.reduce((s, l) => s + l.weight, 0);
assert.ok(Math.abs(sumR - 100) < 0.3, sumR);
const chR = mixRaus.lines.find(l => l.block === 'schweiz');
assert.ok(chR && Math.abs(chR.weight - 20) < 1, chR);
const usR = mixRaus.lines.find(l => l.block === 'usa');
const jpR = mixRaus.lines.find(l => l.block === 'japan');
assert.ok(usR && usR.weight > 60, usR);
assert.ok(jpR && jpR.weight > 8, jpR);
assert.ok(usR.etf.isin && jpR.etf.isin && chR.etf.isin);
assert.ok(mixRaus.warnings.some(w => /Europa/.test(w.text)));
if (usR.weight > 70) assert.ok(mixRaus.warnings.some(w => /70/.test(w.text)));
assert.equal(mixRaus.basisChf, 250000);
assert.ok(Math.abs((usR.chf + jpR.chf + chR.chf) - 250000) <= 2);

// 2–3-ETF-Pfad darf bei Europa = 0 keinen Welt-ETF verwenden
const simpleRaus = composeMix({ ...pRaus, einfachheit: '2-3' }, lage, etfs, { capital: 500000, basisShare: 50 });
assert.ok(!simpleRaus.lines.some(l => l.block === 'welt' || l.block === 'europaRest'), simpleRaus.lines.map(l => l.block + ':' + l.weight));
assert.ok(simpleRaus.lines.some(l => l.block === 'usa'));

// Direktes Gewicht 0 plus Taktik kräftig: bleibt 0
const pOv = normalizePrefs({ ...DEFAULT_PREFS, taktik: 'kraeftig', regionGewichte: { europa: 0 }, regionen: { ...DEFAULT_PREFS.regionen, europa: 'neutral' } });
const mixOv = composeMix(pOv, lage, etfs);
assert.ok((mixOv.weights.europaRest || 0) < 0.05, mixOv.weights.europaRest);
assert.ok(!mixOv.lines.some(l => l.block === 'europaRest'));

// Schweiz-Override über 40 % ist erlaubt, mit Hinweis
const pCh = normalizePrefs({ ...DEFAULT_PREFS, taktik: 'keine', regionGewichte: { schweiz: 50 } });
assert.equal(pCh.regionGewichte.schweiz, 50);
const mixCh = composeMix(pCh, lage, etfs);
assert.ok(Math.abs((mixCh.weights.schweiz || 0) - 50) < 0.6, mixCh.weights.schweiz);
assert.ok(mixCh.warnings.some(w => /40/.test(w.text)));

console.log('Genius Europa-raus mix:');
for (const l of mixRaus.lines) console.log(' ', l.weight + '%', l.etf.ticker, l.etf.isin, 'TER', l.etf.ter, 'CHF', l.chf, l.block);
console.log('weighted TER', mixRaus.weightedTer.toFixed(3) + '%', 'warnings', mixRaus.warnings.map(w => w.typ).join(','));
