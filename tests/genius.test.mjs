import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizePrefs, DEFAULT_PREFS, composeMix, pickEtf, toBasisMix, weightedTerPct, migrateView,
  migrateGeniusState, totalAlloc, resetOverrides, costReport, defaultCostAssumptions, scenarioView, cmaRanges, justifyPick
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


const fundament = JSON.parse(readFileSync(new URL('../app/data/fundament-2026-12.json', import.meta.url), 'utf8'));

// --- Migration from v6/v7 stored state (USA locked near 58 %) ---
const oldState = {
  horizont: '10-20', risiko: 'hoch', chAnteil: 20, taktik: 'leicht',
  regionen: { usa: 'unter', europa: 'raus', japan: 'ueber', em: 'kein', schweiz: 'neutral' },
  regionGewichte: { usa: 58.5, europa: 15.7, japan: 5.8, em: 0 },
};
const mig = migrateGeniusState(oldState);
assert.equal(mig.prefs.regionen.usa, 'leicht-unter');
assert.equal(mig.prefs.regionen.europa, 'raus');
assert.equal(mig.prefs.regionen.japan, 'leicht-ueber');
assert.equal(mig.prefs.regionen.em, 'neutral');
assert.equal(mig.prefs.goldAnteil, 5);
assert.equal(mig.prefs.rohstoffe, false);
assert.ok(!('usa' in mig.prefs.regionGewichte), 'legacy USA override 58.5 must be cleared');
assert.ok(!('europa' in mig.prefs.regionGewichte));
assert.ok(mig.cleared.some(c => c.key === 'usa' && c.value === 58.5));
assert.ok(mig.notes.length >= 1);
assert.ok(mig.changed);

// A deliberate non-legacy override (e.g. USA 30) must survive
const custom = migrateGeniusState({ regionGewichte: { usa: 30 }, regionen: { usa: 'leicht-unter' }, geniusMigratedTo: 0 });
assert.equal(custom.prefs.regionGewichte.usa, 30);

// Re-running migration must not clear again
const again = migrateGeniusState(mig.prefs);
assert.equal(again.changed, false);

// Locked 58.5 without migration would pin USA — the bug Markus saw
const pinned = composeMix({
  ...DEFAULT_PREFS,
  regionen: { ...DEFAULT_PREFS.regionen, usa: 'stark-unter' },
  regionGewichte: { usa: 58.5 },
}, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann });
assert.ok(Math.abs(pinned.weights.usa - 58.5) < 0.2, 'override still pins if not migrated: ' + pinned.weights.usa);

const unpinned = composeMix(mig.prefs, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann, fundament });
assert.ok(unpinned.weights.usa < 50, 'after migration USA must leave the 58 % lock: ' + unpinned.weights.usa);
assert.equal(unpinned.weights.europaRest, 0);

// --- Monotonicity of region views ---
const views = ['stark-unter', 'leicht-unter', 'neutral', 'leicht-ueber', 'stark-ueber'];
const regions = ['usa', 'europa', 'japan', 'em'];
for (const key of regions) {
  const block = key === 'europa' ? 'europaRest' : key;
  const xs = views.map(v => {
    const pr = normalizePrefs({
      ...DEFAULT_PREFS,
      regionen: { usa: 'neutral', europa: 'neutral', japan: 'neutral', em: 'neutral', schweiz: 'neutral', [key]: v },
    });
    return composeMix(pr, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann }).weights[block];
  });
  for (let i = 0; i < xs.length - 1; i++) {
    assert.ok(xs[i] <= xs[i + 1] + 0.05, `${key} not monotonic at ${views[i]} (${xs[i]}) vs ${views[i + 1]} (${xs[i + 1]})`);
  }
  assert.ok(xs[0] < xs[2] - 1, `${key} stark unter must sit clearly below neutral: ${xs[0]} vs ${xs[2]}`);
  assert.ok(xs[1] < xs[2] - 0.3, `${key} leicht unter must sit below neutral: ${xs[1]} vs ${xs[2]}`);
}

// USA leicht unter < stark unter proof for the report, with Europa raus (Markus case)
function mixUsa(view) {
  return composeMix(normalizePrefs({
    ...DEFAULT_PREFS,
    regionen: { usa: view, europa: 'raus', japan: 'leicht-ueber', em: 'neutral', schweiz: 'neutral' },
  }), lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann, fundament });
}
const usaN = mixUsa('neutral');
const usaL = mixUsa('leicht-unter');
const usaS = mixUsa('stark-unter');
assert.ok(usaS.weights.usa < usaL.weights.usa - 0.5, `USA stark unter ${usaS.weights.usa} vs leicht unter ${usaL.weights.usa}`);
assert.ok(usaL.weights.usa < usaN.weights.usa - 0.5, `USA leicht unter ${usaL.weights.usa} vs neutral ${usaN.weights.usa}`);
assert.ok(usaS.weights.usa < 45 && usaL.weights.usa < 45);
assert.ok(usaS.weights.usa < 58 && usaL.weights.usa < 58, 'must not remain at the old 58 %');

// --- Gold / whole portfolio ---
const mixGold = composeMix(DEFAULT_PREFS, lage, etfs, { capital: 500000, basisShare: 50, annahmen: ann, fundament });
assert.equal(mixGold.sleeves.goldSoll, 5);
assert.ok(mixGold.sleeves.gold >= 5 && mixGold.sleeves.gold <= 6.5, mixGold.sleeves.gold); // + lagebild 1 Pp * 0.5 taktik
assert.equal(mixGold.sleeves.rohstoffe, 0);
assert.equal(mixGold.sleeves.ideen, 20);
assert.ok(Math.abs(mixGold.sleeves.basisEquity + mixGold.sleeves.rohstoffe + mixGold.sleeves.gold + mixGold.sleeves.liq + mixGold.sleeves.ideen - 100) < 0.15);
assert.ok(mixGold.goldEtf && mixGold.goldEtf.ticker === 'AUUSI', mixGold.goldEtf);
assert.equal(mixGold.goldEtf.sixCcy, 'CHF');
assert.ok(mixGold.sleeveLines.some(s => s.block === 'gold'));
assert.ok(mixGold.sleeveLines.some(s => s.block === 'liq' && s.weight >= 20));
assert.equal(mixGold.basisChf, Math.round(500000 * mixGold.sleeves.basisEquity / 100));
assert.ok(Math.abs(mixGold.sleeveLines.reduce((s, l) => s + l.chf, 0) - 500000) <= 2);

const mixG0 = composeMix({ ...DEFAULT_PREFS, goldAnteil: 0 }, lage, etfs, { capital: 500000, annahmen: ann, fundament });
assert.ok(mixG0.sleeves.gold < 0.05, 'gold 0 must stay 0 despite lagebild');
assert.ok(Math.abs(mixG0.sleeves.liq - 30) < 0.15);

const mixG10 = composeMix({ ...DEFAULT_PREFS, goldAnteil: 10 }, lage, etfs, { capital: 500000, annahmen: ann, fundament });
assert.ok(mixG10.sleeves.gold <= 10 && mixG10.sleeves.gold >= 10, mixG10.sleeves.gold);
assert.ok(Math.abs(mixG10.sleeves.liq - 20) < 0.15);

const mixRoh = composeMix({ ...DEFAULT_PREFS, rohstoffe: true }, lage, etfs, { capital: 500000, annahmen: ann, fundament });
assert.equal(mixRoh.sleeves.rohstoffe, 5);
assert.equal(mixRoh.sleeves.basisEquity, 45);
assert.ok(mixRoh.rohstoffeEtf && mixRoh.rohstoffeEtf.ticker === 'PCOM');
assert.ok(mixRoh.rohstoffeEtf.groesseUnter1Mrd);
const bmRoh = toBasisMix(mixRoh);
assert.ok(Math.abs(bmRoh.reduce((s, x) => s + x.weight, 0) - 1) < 0.02, bmRoh);
assert.ok(bmRoh.some(x => x.ticker === 'PCOM'));

const gold = pickEtf(etfs, 'gold', DEFAULT_PREFS);
assert.equal(gold.ticker, 'AUUSI');

// --- CMA / scenarios / costs ---
const ranges = cmaRanges(fundament);
assert.ok(ranges.keys.usa.min <= 3.8 && ranges.keys.usa.max >= 6.8, ranges.keys.usa);
assert.ok(ranges.keys.em.min <= 3.7 && ranges.keys.em.max >= 7.8);
assert.ok(ranges.haeuser.some(h => h.id === 'vanguard'));
assert.ok(ranges.haeuser.some(h => h.id === 'jpm'));
assert.ok(ranges.haeuser.some(h => h.id === 'blackrock'));
assert.ok(ranges.haeuser.some(h => h.id === 'ra'));

const sc = mixGold.scenarios;
assert.ok(sc.portfolioUsd.bear < sc.portfolioUsd.base && sc.portfolioUsd.base < sc.portfolioUsd.bull, sc.portfolioUsd);
assert.ok(sc.portfolioModelChf.expected > 0);

const cost = mixGold.cost;
assert.ok(cost && cost.mix.weightedTer > 0 && cost.mix.drag.dragChf > 0);
assert.ok(cost.rows.every(r => r.oneWayPct > 0));
assert.ok(cost.mix.drag.dragPctOfGross < 8, '20y drag should be mostly TER, not a mis-applied full order per line: ' + cost.mix.drag.dragPctOfGross);
const auusi = cost.rows.find(r => r.ticker === 'AUUSI');
assert.ok(auusi && auusi.fxPct === 0, auusi);
const japanRow = cost.rows.find(r => r.ticker === 'SJPA' || r.block === 'japan');
if (japanRow) assert.ok(japanRow.fxPct > 0, 'Japan-Linien sind an der SIX in JPY, Devisenmarge muss erscheinen');
const chRow = cost.rows.find(r => r.ticker === 'CHSPI');
assert.ok(chRow && chRow.fxPct === 0);

const just = justifyPick(etfs, 'gold', gold, DEFAULT_PREFS);
assert.ok(just, just);

const reset = resetOverrides({ ...DEFAULT_PREFS, regionGewichte: { usa: 40 } });
assert.deepEqual(reset.regionGewichte, {});

console.log('USA default/leicht/stark (Europa raus):', usaN.weights.usa, usaL.weights.usa, usaS.weights.usa);
console.log('Gold default', mixGold.sleeves, mixGold.goldEtf && mixGold.goldEtf.ticker, 'CHF gold', mixGold.goldChf);
console.log('Cost 20y drag CHF', Math.round(cost.mix.drag.dragChf), 'TER', cost.mix.weightedTer);
console.log('Scenarios USD', sc.portfolioUsd);
console.log('ok');
