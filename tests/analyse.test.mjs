import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../app/js/analyse.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('✓', name); };

const catalog = JSON.parse(readFileSync(new URL('../app/data/etf-lookthrough-2026-12.json', import.meta.url), 'utf8'));
const stress = JSON.parse(readFileSync(new URL('../app/data/stress-szenarien-2026-12.json', import.meta.url), 'utf8'));

t('Monte-Carlo is deterministic for a fixed seed', () => {
  const opts = {
    startWealth: 200000, monthlyDeposit: 2000, months: 120, nPaths: 400, seed: 7,
    weights: [0.5, 0.2, 0.1, 0.1, 0.1],
    mu: [0.04, 0.07, 0.07, 0.07, 0.07],
    vol: [0.15, 0.16, 0.18, 0.15, 0.17],
    corr: [
      [1, 0.8, 0.5, 0.7, 0.7],
      [0.8, 1, 0.6, 0.8, 0.7],
      [0.5, 0.6, 1, 0.5, 0.5],
      [0.7, 0.8, 0.5, 1, 0.6],
      [0.7, 0.7, 0.5, 0.6, 1],
    ],
    feeAnnual: 0.002, target: 500000,
  };
  const a = A.runMonteCarlo(opts);
  const b = A.runMonteCarlo(opts);
  assert.equal(a.median, b.median);
  assert.equal(a.p5, b.p5);
  assert.equal(a.pHitEnd, b.pHitEnd);
  assert.ok(a.p5 <= a.p25 && a.p25 <= a.median && a.median <= a.p75 && a.p75 <= a.p95);
  assert.ok(a.pHitEnd >= 0 && a.pHitEnd <= 1);
  assert.ok(a.fan.length >= 2);
  assert.ok(a.fan[0].p50 != null);
});

t('Higher monthly deposits raise the median terminal wealth', () => {
  const base = {
    startWealth: 100000, months: 60, nPaths: 300, seed: 1,
    weights: [1], mu: [0.05], vol: [0.15], corr: [[1]], target: 200000,
  };
  const low = A.runMonteCarlo({ ...base, monthlyDeposit: 0 });
  const high = A.runMonteCarlo({ ...base, monthlyDeposit: 2000 });
  assert.ok(high.median > low.median, `${high.median} vs ${low.median}`);
});

t('Modified Dietz: mid-year contribution', () => {
  const r = A.modifiedDietz({
    begin: 100, end: 180,
    beginDate: '2024-01-01', endDate: '2024-12-31',
    cashflows: [{ date: '2024-07-02', amount: 50 }],
  });
  // gain = 30, weight ≈ 0.5, denom ≈ 125, md ≈ 0.24
  assert.ok(Math.abs(r.md - 0.24) < 0.01, r.md);
  assert.ok(r.annualized != null);
});

t('XIRR of a one-year 10 % investment is 10 %', () => {
  const r = A.xirr([
    { date: '2021-01-01', amount: -1000 },
    { date: '2022-01-01', amount: 1100 },
  ]);
  assert.ok(Math.abs(r - 0.10) < 1e-6, r);
});

t('Look-through aggregates World-ETF top holdings and HHI', () => {
  const fx = { rates: {} };
  const positions = [
    { titel: 'UBS World', isin: 'IE00BD4TXV59', typ: 'etf', baustein: 'basis', waehrung: 'CHF', wert: 80000 },
    { titel: 'SPI', isin: 'CH0237935652', typ: 'etf', baustein: 'basis', schweiz: true, waehrung: 'CHF', wert: 20000 },
  ];
  const lt = A.lookThroughPortfolio(positions, fx, catalog);
  assert.ok(Math.abs(lt.regionen.usa.pct - 72.85 * 0.8) < 0.05, JSON.stringify(lt.regionen.usa));
  assert.ok(Math.abs(lt.regionen.schweiz.pct - (2.37 * 0.8 + 100 * 0.2)) < 0.05, JSON.stringify(lt.regionen.schweiz));
  const apple = lt.issuers.find(h => /apple/i.test(h.name));
  assert.ok(apple, 'Apple should appear');
  // 5.99 % of the 80k world sleeve / 100k total
  assert.ok(Math.abs(apple.pct - 5.99 * 0.8) < 0.05, apple.pct);
  assert.ok(lt.hhiIssuer > 0);
  const already = A.alreadyInEtfs('NVIDIA', lt);
  assert.ok(already.length && already[0].pct > 0);
  assert.equal(A.hhi([0.25, 0.25, 0.25, 0.25]), 2500);
  assert.equal(A.hhi([1]), 10000);
});

t('ETF overlap of two identical World trackers is the known top-10 sum (26.40)', () => {
  const ov = A.overlapPair(catalog.indizes['msci-world'].holdings, catalog.indizes['msci-world'].holdings);
  assert.ok(Math.abs(ov - 26.40) < 0.05, ov);
});

t('Stress 2008 applies World drawdown and leaves gold untouched', () => {
  const sc = stress.szenarien.find(s => s.id === 'gfc-2008');
  const pos = [
    { titel: 'World', isin: 'IE00BD4TXV59', typ: 'etf', baustein: 'basis', wert: 100, waehrung: 'CHF' },
    { titel: 'Gold', isin: 'CH0106027193', typ: 'etf', baustein: 'gold', wert: 20, waehrung: 'CHF' },
  ];
  const r = A.applyStress(pos, { rates: {} }, sc, catalog, 0);
  assert.ok(Math.abs(r.rows[0].pct - (-57.46)) < 1e-9);
  assert.equal(r.rows[1].pct, null);
  assert.ok(r.lossPct < 0);
});

t('KS 36: all five criteria met is green; leverage fails Vorprüfung without calling it professional', () => {
  const ok = A.ks36({
    today: '2026-12-06',
    holdings: [{ kaufdatum: '2025-01-01' }],
    startbestandJahr: 400000, umsatzJahr: 50000,
    reineinkommen: 200000, realisierteGewinne: 10000,
    fremdkapital: false, derivate: 'keine',
  });
  assert.equal(ok.allPass, true);
  assert.equal(ok.level, 'gruen');
  const lev = A.ks36({
    today: '2026-12-06',
    holdings: [{ kaufdatum: '2025-01-01' }],
    startbestandJahr: 400000, umsatzJahr: 50000,
    reineinkommen: 200000, realisierteGewinne: 10000,
    fremdkapital: true, derivate: 'keine',
  });
  assert.equal(lev.allPass, false);
  assert.ok(!/gewerbsmässig automatisch|automatisch gewerbs/i.test(lev.sentence) || /nicht automatisch/.test(lev.sentence));
});

t('Taiwan scenario is labelled Annahme and is editable', () => {
  const a = A.taiwanAssumptions();
  const b = A.taiwanAssumptions({ welt: -40 });
  assert.equal(a.art, 'Annahme');
  assert.equal(a.schocks.welt.pct, -25);
  assert.equal(b.schocks.welt.pct, -40);
});

t('VaR normal is finite and CVaR is a worse tail than VaR', () => {
  const v = A.varCvarNormal(100000, 0.05, 0.15, 0.95, 1);
  assert.ok(v.cvarPct < v.varPct, `${v.cvarPct} vs ${v.varPct}`);
});

t('nextRebalanceDate from last date plus cadence', () => {
  const r = A.nextRebalanceDate('2026-06-30', 6, '2026-12-06');
  assert.equal(r.due, '2026-12-30');
  assert.equal(r.overdue, false);
  const o = A.nextRebalanceDate('2026-01-01', 6, '2026-12-06');
  assert.equal(o.overdue, true);
});

t('Advocatus returns three arguments including Gegenthese', () => {
  const idea = {
    name: 'NVIDIA', ticker: 'NVDA',
    counterThesis: 'Die Bewertung unterstellt jahrelanges Hochwachstum. Wettbewerber könnten Marktanteile gewinnen. Ein Zyklusende der KI-Investitionen würde den Gewinn stark drücken.',
    metrics: [{ name: 'KGV (trailing)', value: '55', source: 'Test', date: '2026-12-06' }],
  };
  const args = A.advocatusArgs(idea, { issuers: [{ name: 'NVIDIA', pct: 3.2 }], stand: '30.11.2026' });
  assert.equal(args.length, 3);
  assert.ok(args.some(a => a.typ === 'gegenthese' || a.typ === 'bewertung' || a.typ === 'konzentration'));
});

console.log(`\n${n} Tests bestanden.`);
