// Analyse- und Übernahme-Test mit dem SYNTHETISCHEN Testbericht (frei erfunden).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as pdfjs from '../app/vendor/pdfjs/pdf.min.mjs';
import * as SX from '../app/js/saxo-pdf.js';
import * as DA from '../app/js/depot-analyse.js';
import { emptyState } from '../app/js/store.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const J = p => JSON.parse(readFileSync(new URL('../app/data/' + p, import.meta.url), 'utf8'));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('✓', name); };

const rep = SX.parseSaxoReport(await SX.extractPdfLines(readFileSync(new URL('./fixtures/saxo-testbericht.pdf', import.meta.url)), pdfjs));
const uni = J('etf-universum.json');
const state = emptyState();
const ctx = {
  targets: state.settings.targets, limits: state.settings.limits,
  prefs: { regionen: { usa: 'neutral', europa: 'raus', japan: 'leicht-ueber', em: 'neutral', schweiz: 'neutral' } },
  mixWeights: null, recommended: state.settings.etfs,
  appEtfs: state.settings.etfs, universum: Array.isArray(uni) ? uni : (uni.etfs || []), lookCatalog: J('etf-lookthrough-2026-12.json'),
  daData: J('depot-analyse-2026-12.json'), plan: null, defence: () => null, viewLabel: v => v,
};
const a = DA.analyseReport(rep, ctx);

t('Überblick aus dem Bericht', () => {
  assert.equal(a.overview.kontowert, 60783.41);
  assert.equal(a.overview.cash, 30121.41);
  assert.ok(Math.abs(a.overview.cashPct - 30121.41 / 60783.41 * 100) < 0.01);
});

t('Bausteine: ohne Liquidität, Anteile vom investierten Kapital, Ziele umgerechnet', () => {
  const b = Object.fromEntries(a.bausteine.map(x => [x.b, x]));
  assert.deepEqual(Object.keys(b), ['basis', 'ideen', 'gold']);
  assert.equal(b.gold.chf, 6000);
  assert.ok(Math.abs(b.gold.pct - 6000 / 30662 * 100) < 1e-9);
  assert.ok(b.ideen.chf >= 880);
  assert.ok(Math.abs(b.basis.pct + b.ideen.pct + b.gold.pct - 100) < 1e-9);
  assert.equal(b.basis.target, 66.7); assert.equal(b.basis.min, 53.3); assert.equal(b.basis.max, 73.3);
  assert.ok(!a.flags.some(f => f.id === 'cash'), 'kein Cash-Hinweis mehr');
});

t('Look-through VALL mit Quelle; Europa als Spanne', () => {
  const vall = a.positions.find(p => p.ticker === 'VALL');
  assert.ok(vall.lt && vall.lt.quelle && vall.lt.stand, 'Quelle fehlt');
  assert.ok(a.regions.europa.minChf > 0 && a.regions.europa.maxChf >= a.regions.europa.minChf);
  assert.ok(a.regions.sources.length > 0);
});

t('Flags: Europa «raus» trotzdem vorhanden, als Schätzung markiert', () => {
  const ids = a.flags.map(f => f.id);
  assert.ok(ids.includes('raus-europa'), ids.join(','));
  assert.ok(a.flags.find(f => f.id === 'raus-europa').schaetzung);
});

t('Kosten: Provision, Stempel, FX-Schätzung markiert', () => {
  assert.equal(a.costs.kommission, 30); assert.equal(a.costs.stempelAusland, 34.66); assert.equal(a.costs.stempelInland, 6.93);
  assert.ok(Math.abs(a.costs.fxKosten - (19.69 + 23.03)) < 0.02);
  assert.ok(a.costs.pct > 0 && a.costs.pct < 1);
});

t('Übernahme: Vorschau, dann idempotent', () => {
  const s = emptyState();
  const plan = DA.planImport(rep, s, ctx);
  assert.equal(plan.rows.filter(r => r.action === 'neu').length, 5);
  const s1 = structuredClone(s); const r1 = DA.applyImport(s1, plan, { liquiditaet: true, transaktionen: true });
  assert.equal(r1.neu, 5); assert.equal(s1.liquiditaet, 30121.41);
  assert.deepEqual(s1.liquiditaetQuelle, { art: 'saxo', stichtag: '2026-11-30' });
  assert.equal(s1.positions.length, 5);
  assert.ok(s1.positions.every(p => String(p.id).startsWith('saxo-')));
  const nTx = s1.transactions.length;
  assert.ok(nTx >= 6);
  const plan2 = DA.planImport(rep, s1, ctx);
  assert.ok(plan2.nichts, 'zweiter Import muss «nichts zu tun» melden');
  const s2 = structuredClone(s1); const r2 = DA.applyImport(s2, plan2, { liquiditaet: true, transaktionen: true });
  assert.equal(r2.neu, 0); assert.equal(r2.transaktionen, 0);
  assert.equal(s2.positions.length, 5);
  assert.equal(s2.transactions.length, nTx);
  assert.deepEqual(s2.positions, s1.positions);
});

t('ETF-Bewertung: Urteile mit Gründen, keine erfundenen Daten', () => {
  const by = Object.fromEntries(a.etfBewertung.map(e => [e.ticker, e]));
  assert.deepEqual(Object.keys(by).sort(), ['AUUSI', 'MEUD', 'VALL', 'WRDUSW']);
  assert.equal(by.MEUD.urteil, 'offen');
  assert.equal(by.AUUSI.urteil, 'gut');
  assert.ok(/kein KGV/.test(by.AUUSI.kriterien.find(k => k.k === 'bewertung').t));
  for (const tk of ['VALL', 'WRDUSW']) {
    const e = by[tk]; const k = Object.fromEntries(e.kriterien.map(x => [x.k, x]));
    assert.equal(e.urteil, 'teilweise', tk + ': Europa teilweise + Überschneidung (ein Kriterium klar verfehlt)');
    assert.equal(k.ueberschneidung.s, 'nein');
    assert.equal(k.regionen.s, 'teilweise');
    assert.ok(e.alternativen.some(x => x.ticker === 'SJPA') && e.alternativen.some(x => x.ticker === 'SPYL'));
    assert.ok(e.gruende.length >= 1);
    assert.ok(k.bewertung.s === 'info' && /Stand/.test(k.bewertung.t));
  }
  const kv = Object.fromEntries(by.VALL.kriterien.map(x => [x.k, x]));
  assert.equal(kv.kosten.s, 'ok'); assert.equal(kv.handel.s, 'teilweise'); assert.equal(kv.groesse.s, 'ok');
  assert.ok(/20\.8/.test(kv.bewertung.t) && /31\.08\.2026/.test(kv.bewertung.t));
  assert.ok(!a.flags.some(f => f.id === 'etf-nein-VALL'));
});

t('ETF-Bewertung: CHSPI bei viel Schweiz «teilweise», IMEA bei Europa «raus» «passt nicht»', () => {
  const mk = (ticker, isin, wert, name) => ({ id: ticker, name, isin, ticker, ccy: 'CHF', menge: 1, fx: 1, kurs: wert, wert, gv: 0, gruppe: 'ETF' });
  const r = { ...rep, positionen: [mk('CHSPI', 'CH0237935652', 6000, 'iShares Core SPI (CH)'), mk('IMEA', 'IE00B4K48X80', 2000, 'iShares Core MSCI Europe'), mk('NESN', 'CH0038863350', 500, 'Nestle SA')], positionenTotal: { wert: 8500, gv: 0 } };
  r.positionen[2].gruppe = 'Aktien';
  const x = DA.analyseReport(r, ctx);
  const by = Object.fromEntries(x.etfBewertung.map(e => [e.ticker, e]));
  assert.equal(by.CHSPI.urteil, 'teilweise');
  assert.equal(by.IMEA.urteil, 'nein');
  assert.ok(by.IMEA.alternativen.length >= 3);
  // Look-through Einzeltitel: Nestlé aus CHSPI + IMEA + direkt
  const ne = x.titel.rows.find(t => t.id === 'nestle');
  const want = 6000 * 0.1145 + 2000 * 0.0199 + 500;
  assert.ok(Math.abs(ne.chf - Math.round(want * 100) / 100) < 0.01, ne.chf + ' vs ' + want);
  assert.ok(Math.abs(ne.pct - want / 8500 * 100) < 0.01);
  assert.equal(ne.name, 'Nestlé');
  assert.equal(x.titel.top[0].id, 'nestle'); assert.equal(x.titel.top[1].id, 'roche');
  assert.ok(x.titel.ueberLimit.length >= 3);
  assert.ok(x.flags.some(f => f.id === 'titel-gross'));
});

t('Grösste Positionen im Testbericht: Summen über mehrere ETF, Abdeckung, Gold separat', () => {
  const T = a.titel;
  const apple = T.rows.find(r => r.id === 'apple');
  assert.ok(Math.abs(apple.chf - (8272 * 0.039 + 6210 * 0.0599)) < 0.01);
  const alph = T.rows.find(r => r.id === 'alphabet');
  assert.ok(Math.abs(alph.chf - (8272 * 0.03 + 6210 * 0.02 + 6210 * 0.0157)) < 0.01);
  assert.equal(alph.name, 'Alphabet');
  assert.equal(T.goldChf, 6000);
  assert.deepEqual(T.ohne, ['MEUD']);
  assert.ok(Math.abs(T.coveredChf - T.rows.reduce((s, r) => s + r.chf, 0)) < 0.05);
  assert.ok(Math.abs(T.coveragePct - T.coveredChf / 30662 * 100) < 0.01);
  assert.equal(T.top.length, 10);
});

console.log(n + ' Tests ok (depot-analyse, synthetische Daten)');
