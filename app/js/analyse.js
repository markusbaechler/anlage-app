// Reine Analyse-Rechnungen (ohne DOM), testbar mit Node.
// Modelloutputs sind Schätzungen. Historische Schocks nur mit Quelle und Datum.

import * as C from './calc.js';
import * as BL from './bl.js';

const BLOCKS = ['usa', 'europaRest', 'japan', 'schweiz', 'em'];
const GOLD_MU = 0.055; // J.P. Morgan LTCMA 2026, Gold, Pressemitteilung 20.10.2025, USD
const GOLD_MU_SRC = 'J.P. Morgan LTCMA 2026, Gold 5.5 % USD, Pressemitteilung 20.10.2025';
const GOLD_VOL = 0.15; // Annahme — keine geprüfte offizielle Volatilität in den App-Dateien
const CASH_MU = 0; // SNB-Leitzins 0 % (Sekundärquelle, siehe bl-annahmen)

export { GOLD_MU, GOLD_MU_SRC, GOLD_VOL, CASH_MU, BLOCKS };

// ---------- RNG & lineare Algebra ----------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randn(rng) {
  // Box-Muller, paired via closure on rng only (one sample per call)
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function cholesky(A) {
  const n = A.length;
  const L = Array.from({ length: n }, () => Array(n).fill(0));
  const M = A.map((row, i) => row.map((v, j) => v + (i === j ? 1e-12 : 0)));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = M[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) L[i][j] = s > 0 ? Math.sqrt(s) : 0;
      else L[i][j] = L[j][j] > 0 ? s / L[j][j] : 0;
    }
  }
  return L;
}

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - i) + sorted[hi] * (i - lo);
}

// ---------- Monte Carlo ----------
/**
 * Log-normal monthly returns with Cholesky-correlated shocks.
 * mu: expected annual simple returns (decimal). vol: annual sigma (decimal).
 * fees are subtracted from each asset's expected return (TER etc.), labelled as estimate.
 */
export function runMonteCarlo(opts) {
  const start = Number(opts.startWealth) || 0;
  const dep = Number(opts.monthlyDeposit) || 0;
  const months = Math.max(1, Math.round(Number(opts.months) || 12));
  const nPaths = Math.max(10, Math.round(Number(opts.nPaths) || 2000));
  const seed = (opts.seed == null ? 42 : opts.seed) >>> 0;
  const fee = Number(opts.feeAnnual) || 0;
  const target = opts.target != null ? Number(opts.target) : null;
  const mu = opts.mu || [];
  const vol = opts.vol || [];
  const w = opts.weights || [];
  const n = w.length;
  const corr = opts.corr || identity(n);
  const rng = mulberry32(seed);

  const muM = mu.map(m => Math.log(1 + Math.max(-0.9, (Number(m) || 0) - fee)) / 12);
  const sigM = vol.map(v => Math.max(0, Number(v) || 0) / Math.sqrt(12));
  const cov = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (corr[i][j] ?? (i === j ? 1 : 0)) * sigM[i] * sigM[j]));
  const L = cholesky(cov);

  const terminals = [];
  const yearStep = 12;
  const nYears = Math.ceil(months / yearStep);
  const fans = Array.from({ length: nYears + 1 }, () => []);
  let hitEnd = 0, hitAnytime = 0;
  const firstHit = [];
  const maxDDs = [];

  for (let p = 0; p < nPaths; p++) {
    let W = start;
    let peak = W;
    let dd = 0;
    let hitM = null;
    fans[0].push(W);
    for (let m = 1; m <= months; m++) {
      const z = Array.from({ length: n }, () => randn(rng));
      const e = Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) e[i] += L[i][k] * z[k];
      let r = 0;
      for (let i = 0; i < n; i++) r += w[i] * (Math.exp(muM[i] - 0.5 * sigM[i] * sigM[i] + e[i]) - 1);
      W = Math.max(0, W * (1 + r) + dep);
      if (W > peak) peak = W;
      if (peak > 0) dd = Math.min(dd, W / peak - 1);
      if (target != null && hitM == null && W >= target) hitM = m;
      if (m % yearStep === 0 || m === months) {
        const yi = Math.ceil(m / yearStep);
        fans[yi].push(W);
      }
    }
    terminals.push(W);
    maxDDs.push(dd);
    if (target != null && W >= target) hitEnd++;
    if (hitM != null) { hitAnytime++; firstHit.push(hitM / 12); }
  }

  terminals.sort((a, b) => a - b);
  maxDDs.sort((a, b) => a - b);
  const fan = fans.map((arr, yi) => {
    const s = arr.slice().sort((a, b) => a - b);
    return {
      year: yi,
      p5: percentile(s, 0.05),
      p25: percentile(s, 0.25),
      p50: percentile(s, 0.50),
      p75: percentile(s, 0.75),
      p95: percentile(s, 0.95),
    };
  });
  firstHit.sort((a, b) => a - b);
  return {
    nPaths, months, seed, start, dep, fee, target,
    median: percentile(terminals, 0.5),
    p5: percentile(terminals, 0.05),
    p25: percentile(terminals, 0.25),
    p75: percentile(terminals, 0.75),
    p95: percentile(terminals, 0.95),
    mean: terminals.reduce((s, x) => s + x, 0) / terminals.length,
    pHitEnd: target != null ? hitEnd / nPaths : null,
    pHitAnytime: target != null ? hitAnytime / nPaths : null,
    medianYearsToHit: firstHit.length ? percentile(firstHit, 0.5) : null,
    maxDdP5: percentile(maxDDs, 0.05), // 5th percentile = more negative
    maxDdMedian: percentile(maxDDs, 0.5),
    fan,
    label: 'Schätzung (Modell). Keine Prognose und keine Anlageberatung.',
  };
}

function identity(n) {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)));
}

export function corrFromMap(keys, werte, fallback = 0) {
  const n = keys.length;
  const M = identity(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const a = keys[i], b = keys[j];
      const p = werte[`${a}_${b}`] || werte[`${b}_${a}`];
      M[i][j] = p && p.rho != null ? Number(p.rho) : (a === 'gold' || b === 'gold' || a === 'cash' || b === 'cash' ? 0 : fallback);
    }
  }
  return M;
}

/** Build MC inputs from portfolio + BL assumptions + what-if sliders. */
export function buildMcInputs(state, status, ann, whatIf = {}, look = null) {
  const ziel = Number((whatIf.target ?? state.settings?.vermoegenZiel) || 500000);
  const start = status && status.total > 0 ? status.total : Number(state.plan?.kapital) || 0;
  const monthly0 = Number(state.plan?.monatlich) || Number(state.monatlichEinzahlung) || 0;
  const monthly = whatIf.monthly != null && whatIf.monthly !== '' ? Number(whatIf.monthly) : monthly0;
  const years = Math.max(1, Number(whatIf.years) || remainingYears(state.plan) || 15);
  const muBl = ann ? BL.expectedReturns(ann) : {};
  const cov = ann ? BL.covariance(ann) : { sigma: {}, Sigma: {} };
  const lt = look || { regionen: {}, goldPct: 0, cashPct: 0 };
  const total = status && status.total > 0 ? status.total : start || 1;
  const gold0 = (status?.by?.gold || 0) / total;
  const cash0 = (status?.by?.liq || 0) / total;
  let eq = Math.max(0, 1 - gold0 - cash0);
  const eqShare = whatIf.equityShare != null ? clamp(Number(whatIf.equityShare) / 100, 0, 1) : eq;
  const goldShare = gold0;
  let cashShare = 1 - eqShare - goldShare;
  if (cashShare < 0) { /* shrink gold pro-rata if equity slider is high */ cashShare = 0; }

  // Regional weights inside the equity sleeve (look-through or default world+CH).
  const raw = {};
  let rsum = 0;
  for (const k of BLOCKS) {
    const v = Number(lt.regionBlocks?.[k]) || 0;
    raw[k] = v; rsum += v;
  }
  if (!(rsum > 0)) {
    // Default: MSCI World 80 / CH 20 of equity, World-Länder 30.11.2026
    raw.usa = 72.85 * 0.8; raw.europaRest = (3.52 + 3.42 + 12.17) * 0.8;
    raw.japan = 5.67 * 0.8; raw.schweiz = 2.37 * 0.8 + 20; raw.em = 0;
    rsum = BLOCKS.reduce((s, k) => s + raw[k], 0);
  }
  const keys = [...BLOCKS, 'gold', 'cash'];
  const wEq = eqShare / (rsum || 1);
  const weights = BLOCKS.map(k => raw[k] * wEq);
  weights.push(goldShare);
  weights.push(Math.max(0, 1 - weights.reduce((s, x) => s + x, 0)));

  const mu = BLOCKS.map(k => (muBl[k]?.chf ?? muBl[k]?.nominalUsd ?? 5) / 100);
  mu.push(GOLD_MU);
  mu.push(CASH_MU);
  const vol = BLOCKS.map(k => cov.sigma[k] || 0.16);
  vol.push(GOLD_VOL);
  vol.push(0);
  const werte = ((((ann || {}).kovarianz || {}).korrelation) || {}).werte || {};
  const corr = corrFromMap(keys, werte, 0.6);
  // Gold/cash correlations are assumptions of 0 (no sourced matrix in the files).
  const fee = whatIf.fees != null ? Number(whatIf.fees) / 100 : Number(whatIf.feeAnnual) || (lt.ter || 0) / 100;

  return {
    startWealth: start,
    monthlyDeposit: monthly,
    months: Math.round(years * 12),
    years,
    nPaths: whatIf.nPaths || 2000,
    seed: whatIf.seed ?? 42,
    weights, mu, vol, corr, keys,
    feeAnnual: fee,
    target: ziel,
    equityShare: eqShare,
    goldShare,
    notes: [
      'Erwartete Aktienrenditen: Research-Affiliates-CAPE-Modell (BL-Annahmen), in CHF mit gedämpfter Zinsdifferenz, Stand 30.11.2026. Modellschätzung.',
      `Gold-Erwartungsrendite ${GOLD_MU * 100} %: ${GOLD_MU_SRC}. Volatilität Gold ${GOLD_VOL * 100} % p.a.: Annahme (keine geprüfte Zahl in den App-Dateien). Korrelation Gold/Cash zu Aktien: Annahme 0.`,
      'Liquidität: erwartete Rendite 0 % (SNB-Leitzins, siehe BL-Annahmen).',
      'Kosten (TER und ggf. weitere) werden von der erwarteten Rendite abgezogen. Ausgabe ist eine Schätzung, keine Prognose.',
    ],
  };
}

function remainingYears(plan) {
  if (!plan || !plan.start || !plan.dauer) return null;
  const start = new Date(plan.start);
  const end = new Date(start); end.setMonth(end.getMonth() + Number(plan.dauer));
  const ms = end - new Date();
  if (!isFinite(ms)) return Number(plan.dauer) / 12;
  return Math.max(1, ms / (365.25 * 864e5));
}

function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

// ---------- Performance: Modified Dietz + XIRR ----------
export function daysBetween(a, b) {
  const A = new Date(String(a).slice(0, 10) + 'T00:00:00Z');
  const B = new Date(String(b).slice(0, 10) + 'T00:00:00Z');
  return (B - A) / 864e5;
}

export function modifiedDietz({ begin, end, cashflows, beginDate, endDate }) {
  const cf = (cashflows || []).filter(c => c && c.amount && c.date);
  const T = Math.max(1, daysBetween(beginDate, endDate));
  const sumCf = cf.reduce((s, c) => s + c.amount, 0);
  const weighted = cf.reduce((s, c) => {
    const t = daysBetween(beginDate, c.date);
    const w = (T - t) / T;
    return s + c.amount * w;
  }, 0);
  const gain = end - begin - sumCf;
  const denom = begin + weighted;
  const md = denom !== 0 ? gain / denom : null;
  return {
    md, gain, sumCf, begin, end, days: T,
    annualized: md != null ? annualize(md, T) : null,
    label: 'Modified Dietz, Schätzung. Kein echter zeitgewichteter Return ohne eine lückenlose Kursreihe.',
  };
}

export function annualize(periodReturn, days) {
  if (periodReturn == null || !(days > 0)) return null;
  if (periodReturn <= -0.999) return -1;
  return Math.pow(1 + periodReturn, 365.25 / days) - 1;
}

export function xirr(cashflows, guess = 0.1) {
  const cfs = (cashflows || []).filter(c => c && c.amount && c.date);
  if (cfs.length < 2) return null;
  const t0 = new Date(String(cfs[0].date).slice(0, 10) + 'T00:00:00Z');
  // Excel/XIRR-Konvention: tatsächliche Tage / 365 (kein 365.25).
  const years = cfs.map(c => daysBetween(cfs[0].date, c.date) / 365);
  const npv = r => cfs.reduce((s, c, i) => s + c.amount / Math.pow(1 + r, years[i]), 0);
  const dnpv = r => cfs.reduce((s, c, i) => s - years[i] * c.amount / Math.pow(1 + r, years[i] + 1), 0);
  let r = guess;
  for (let i = 0; i < 80; i++) {
    const f = npv(r), df = dnpv(r);
    if (!isFinite(f)) return null;
    if (Math.abs(f) < 1e-10) return r;
    if (Math.abs(df) < 1e-14) break;
    let n = r - f / df;
    if (!isFinite(n) || n <= -0.99) n = r * 0.5 - 0.05;
    if (Math.abs(n - r) < 1e-12) return n;
    r = n;
  }
  return isFinite(r) ? r : null;
}

/** Investor cashflows: purchases negative, current market value positive at asOf. */
export function cashflowsFromState(state, status, asOf) {
  const end = (asOf || new Date().toISOString()).slice(0, 10);
  const flows = [];
  const missingDates = [];
  for (const p of (status?.positions || state.positions || [])) {
    const cost = p.kosten != null ? p.kosten : (p.einstand != null && p.stueck != null && C.fxRate(state.fx, p.waehrung) != null
      ? p.stueck * p.einstand * C.fxRate(state.fx, p.waehrung) : null);
    const date = p.kaufdatum || p.kaufDatum || p.datum;
    if (cost != null && date) flows.push({ date: String(date).slice(0, 10), amount: -cost, typ: 'kauf', id: p.id, titel: p.titel });
    else if (cost != null) missingDates.push(p);
  }
  for (const d of (state.deposits || [])) {
    if (d.date && d.amount) flows.push({ date: String(d.date).slice(0, 10), amount: -Math.abs(Number(d.amount)), typ: 'einzahlung', titel: d.note || 'Einzahlung' });
  }
  for (const t of (state.transactions || [])) {
    if (!t.date || t.chf == null) continue;
    if (t.typ === 'einzahlung') flows.push({ date: t.date, amount: -Math.abs(t.chf), typ: 'einzahlung', titel: t.titel });
    // Käufe/Verkäufe already represented by positions if kaufdatum is set — skip double count unless flagged.
  }
  const invested = (status?.by?.basis || 0) + (status?.by?.ideen || 0) + (status?.by?.gold || 0);
  const total = status?.total || 0;
  // Terminal: current portfolio value (incl. cash if we counted deposits as inflows).
  // If deposits were recorded, include liquidity in terminal; else MWR on securities only.
  const hasDeposits = flows.some(f => f.typ === 'einzahlung');
  const terminal = hasDeposits ? total : invested;
  if (terminal > 0) flows.push({ date: end, amount: terminal, typ: 'bestand', titel: 'Aktueller Wert' });
  flows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.amount - b.amount);
  return { flows, missingDates, asOf: end, terminal, invested, hasDeposits };
}

export function performanceReport(state, status, asOf) {
  const { flows, missingDates, terminal, invested } = cashflowsFromState(state, status, asOf);
  const buys = flows.filter(f => f.typ === 'kauf' || f.typ === 'einzahlung');
  const allDated = missingDates.length === 0 && buys.length > 0;
  const beginDate = buys[0]?.date;
  const endDate = (asOf || new Date().toISOString()).slice(0, 10);
  const begin = 0;
  const dietZ = allDated ? modifiedDietz({ begin, end: terminal, cashflows: buys, beginDate, endDate }) : null;
  const irr = allDated ? xirr(flows) : null;
  const simple = [];
  const byBaustein = { basis: { wert: 0, kosten: 0 }, ideen: { wert: 0, kosten: 0 }, gold: { wert: 0, kosten: 0 } };
  const byThema = {};
  for (const p of (status?.positions || [])) {
    if (p.wert == null || p.kosten == null) continue;
    const ret = p.kosten ? (p.wert - p.kosten) / p.kosten : null;
    simple.push({ id: p.id, titel: p.titel, baustein: p.baustein, thema: p.thema || '', kategorie: p.kategorie || '', typ: p.typ, wert: p.wert, kosten: p.kosten, gv: p.gv, ret, anteil: p.anteil });
    const b = byBaustein[p.baustein] || (byBaustein[p.baustein] = { wert: 0, kosten: 0 });
    b.wert += p.wert; b.kosten += p.kosten;
    const themeKey = p.baustein === 'ideen'
      ? (p.typ === 'etf' ? 'Themen-ETF' : (p.kategorie === 'wette' ? 'Wette (Einzeltitel)' : 'Satellit / Kern (Einzeltitel)'))
      : (p.baustein === 'gold' ? 'Gold' : 'Basisplan');
    const t = byThema[themeKey] || (byThema[themeKey] = { wert: 0, kosten: 0, name: themeKey });
    t.wert += p.wert; t.kosten += p.kosten;
  }
  for (const k of Object.keys(byBaustein)) {
    const b = byBaustein[k];
    b.gv = b.wert - b.kosten;
    b.ret = b.kosten ? b.gv / b.kosten : null;
  }
  for (const k of Object.keys(byThema)) {
    const t = byThema[k];
    t.gv = t.wert - t.kosten; t.ret = t.kosten ? t.gv / t.kosten : null;
  }
  return {
    dietZ, irr, simple, byBaustein, byThema, missingDates, allDated, invested, terminal,
    caveat: allDated
      ? 'Money-weighted Return (XIRR) und Modified Dietz aus den datierten Käufen und dem aktuellen Wert. Ein echter zeitgewichteter Return (TWR) braucht eine lückenlose Kursreihe — die App speichert keine täglichen NAV. Kein Benchmark-Pfad (Welt-ETF + CH) ist in diesem Datenstand hinterlegt; der Vergleich bleibt eine Allokationssicht, keine Renditedifferenz.'
      : 'Für Dietz/XIRR fehlen Kaufdaten bei mindestens einer Position. Unten steht nur der einfache Kursgewinn (aktueller Wert vs. Einstand) — das ist kein TWR und kein MWR. Kaufdatum in der Position nachtragen.',
  };
}

// ---------- Look-through ----------
export function issuerName(h) {
  return (h.emittent || h.name || '').replace(/\s+[AC]$/, '').replace(/\s+Class\s+[A-Z].*$/i, '').trim();
}

export function lookThroughPortfolio(positions, fx, catalog) {
  const items = [];
  const skipped = [];
  let sum = 0;
  for (const p of positions || []) {
    const wert = p.wert != null ? p.wert : C.positionValue(p, fx);
    if (!(wert > 0)) { if (p) skipped.push({ p, grund: 'kein Wert' }); continue; }
    sum += wert;
    const isin = (p.isin || '').toUpperCase();
    const typ = p.typ || 'etf';
    if (typ === 'aktie' || p.baustein === 'ideen' && typ === 'aktie') {
      items.push(mapHolding({
        wert, pos: p,
        regionen: p.schweiz ? { schweiz: 100 } : { unmapped: 100 },
        waehrung: { [(p.waehrung || 'CHF').toUpperCase()]: 100 },
        sektoren: p.sektor ? { [p.sektor]: 100 } : {},
        holdings: [{ name: p.titel, gewicht: 100, emittent: p.titel }],
        art: 'einzeltitel',
        hinweis: p.schweiz ? 'Einzeltitel, Region Schweiz (Flagge in der Position).' : 'Einzeltitel; Region nicht weiter aufgeschlüsselt (kein Länderfeld).',
      }));
      continue;
    }
    if (p.baustein === 'gold' || /gold/i.test(p.titel || '') || (catalog?.ohneFactsheet && /Gold/.test(catalog.ohneFactsheet[isin] || ''))) {
      items.push(mapHolding({
        wert, pos: p,
        regionen: { gold: 100 },
        waehrung: { Gold: 100 },
        sektoren: { Gold: 100 },
        holdings: [],
        art: 'gold',
        hinweis: (catalog?.ohneFactsheet && catalog.ohneFactsheet[isin]) || 'Gold-ETF: keine Aktien-Sektoren.',
      }));
      continue;
    }
    const etf = catalog?.etfs?.[isin];
    const idx = etf && catalog.indizes?.[etf.index];
    if (idx) {
      items.push(mapHolding({
        wert, pos: p,
        regionen: idx.regionen || {},
        waehrung: idx.waehrungNaeherung || {},
        sektoren: idx.sektoren || {},
        holdings: idx.holdings || [],
        art: etf.art || 'index-naeherung',
        hinweis: etf.hinweis || idx.name,
        quelle: idx.quelle, stand: idx.stand, url: idx.url,
      }));
      continue;
    }
    // SPI / unknown: region from flags
    if (p.schweiz || (catalog?.ohneFactsheet && catalog.ohneFactsheet[isin] && /Schweiz/.test(catalog.ohneFactsheet[isin]))) {
      items.push(mapHolding({
        wert, pos: p,
        regionen: { schweiz: 100 },
        waehrung: { CHF: 100 },
        sektoren: {},
        holdings: [],
        art: 'ohne-factsheet',
        hinweis: (catalog?.ohneFactsheet && catalog.ohneFactsheet[isin]) || 'Kein geprüftes Factsheet: Region Schweiz, Sektoren unbekannt.',
      }));
      continue;
    }
    items.push(mapHolding({
      wert, pos: p,
      regionen: { unmapped: 100 },
      waehrung: { [(p.waehrung || '?').toUpperCase()]: 100 },
      sektoren: {},
      holdings: [],
      art: 'ohne-factsheet',
      hinweis: (catalog?.ohneFactsheet && catalog.ohneFactsheet[isin]) || 'Kein geprüfter Look-through in der Datei — Handelswährung ist nicht die wirtschaftliche Währung.',
    }));
  }
  const regionen = agg(items, 'regionen', sum);
  const waehrung = agg(items, 'waehrung', sum);
  const sektoren = agg(items, 'sektoren', sum);
  const holdingsMap = new Map();
  const issuerMap = new Map();
  for (const it of items) {
    for (const h of it.holdings || []) {
      const w = it.wert * (Number(h.gewicht) || 0) / 100;
      const key = (h.name || '').toLowerCase();
      const row = holdingsMap.get(key) || { name: h.name, sektor: h.sektor, chf: 0, sources: [] };
      row.chf += w;
      row.sources.push({ titel: it.pos.titel, isin: it.pos.isin, gewichtImFonds: h.gewicht });
      holdingsMap.set(key, row);
      const iss = issuerName(h);
      const ik = iss.toLowerCase();
      const ir = issuerMap.get(ik) || { name: iss, chf: 0 };
      ir.chf += w;
      issuerMap.set(ik, ir);
    }
  }
  const holdings = [...holdingsMap.values()].sort((a, b) => b.chf - a.chf);
  const issuers = [...issuerMap.values()].sort((a, b) => b.chf - a.chf);
  const investedEquityGold = sum;
  for (const h of holdings) h.pct = investedEquityGold > 0 ? h.chf / investedEquityGold * 100 : 0;
  for (const h of issuers) h.pct = investedEquityGold > 0 ? h.chf / investedEquityGold * 100 : 0;
  const knownHoldingsPct = holdings.reduce((s, h) => s + h.pct, 0);
  const hhiHoldings = hhi(holdings.map(h => h.pct / 100));
  const hhiIssuer = hhi(issuers.map(h => h.pct / 100));
  // Concentration among known top names understates true HHI if only top-10 of each ETF is known.
  const top10 = topShare(issuers, 10);
  const overlaps = etfOverlaps(items, investedEquityGold);
  const regionBlocks = toBlocks(regionen);
  return {
    sum, items, skipped, regionen, waehrung, sektoren, holdings, issuers,
    knownHoldingsPct, hhiHoldings, hhiIssuer, top10, overlaps, regionBlocks,
    stand: catalog?.stand, quelle: catalog?.titel,
    disclaimer: catalog?.disclaimer,
  };
}

function mapHolding(o) { return o; }

function agg(items, field, sum) {
  const out = {};
  for (const it of items) {
    const obj = it[field] || {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = (out[k] || 0) + it.wert * (Number(v) || 0) / 100;
    }
  }
  const pct = {};
  for (const [k, v] of Object.entries(out)) pct[k] = { chf: v, pct: sum > 0 ? v / sum * 100 : 0 };
  return pct;
}

function toBlocks(regionen) {
  const out = { usa: 0, europaRest: 0, japan: 0, schweiz: 0, em: 0 };
  const map = {
    usa: 'usa', unitedstates: 'usa',
    japan: 'japan',
    schweiz: 'schweiz', switzerland: 'schweiz',
    em: 'em', emerging: 'em',
    vereinigteskoenigreich: 'europaRest', uk: 'europaRest',
    kanada: 'europaRest', canada: 'europaRest',
    uebrigedm: 'europaRest', europa: 'europaRest', europaRest: 'europaRest',
  };
  for (const [k, v] of Object.entries(regionen || {})) {
    const key = map[k.toLowerCase()] || (k === 'gold' || k === 'unmapped' ? null : 'europaRest');
    if (key) out[key] += v.pct || 0;
  }
  return out;
}

export function hhi(weightsFrac) {
  // Herfindahl-Hirschman, 0–10'000 (Prozentpunkte zum Quadrat).
  let s = 0;
  for (const w of weightsFrac || []) s += (Number(w) || 0) * 100 * ((Number(w) || 0) * 100);
  return s;
}

export function topShare(items, n = 10) {
  const top = (items || []).slice(0, n);
  return { n, pct: top.reduce((s, x) => s + (x.pct || 0), 0), items: top };
}

export function overlapPair(holdingsA, holdingsB) {
  // holdings: [{name, gewicht}] in percent of each fund. Returns overlapping weight (sum of min weights).
  const a = new Map(), b = new Map();
  for (const h of holdingsA || []) a.set(issuerName(h).toLowerCase(), (a.get(issuerName(h).toLowerCase()) || 0) + Number(h.gewicht || 0));
  for (const h of holdingsB || []) b.set(issuerName(h).toLowerCase(), (b.get(issuerName(h).toLowerCase()) || 0) + Number(h.gewicht || 0));
  let s = 0;
  for (const [k, va] of a) if (b.has(k)) s += Math.min(va, b.get(k));
  return s;
}

function etfOverlaps(items, sum) {
  const etfs = items.filter(it => (it.holdings || []).length);
  const out = [];
  for (let i = 0; i < etfs.length; i++) {
    for (let j = i + 1; j < etfs.length; j++) {
      const ov = overlapPair(etfs[i].holdings, etfs[j].holdings);
      out.push({
        a: etfs[i].pos.titel, b: etfs[j].pos.titel,
        isinA: etfs[i].pos.isin, isinB: etfs[j].pos.isin,
        overlapPctOfEachFund: ov,
        // portfolio impact: min contribution is not exact; report fund-level overlap.
        art: etfs[i].art,
      });
    }
  }
  return out.sort((x, y) => y.overlapPctOfEachFund - x.overlapPctOfEachFund);
}

/** Warn if a stock (name/ticker) is already held via ETF look-through. */
export function alreadyInEtfs(nameOrTicker, look) {
  if (!nameOrTicker || !look) return [];
  const q = String(nameOrTicker).trim().toLowerCase();
  if (!q) return [];
  return (look.issuers || look.holdings || []).filter(h => {
    const n = (h.name || '').toLowerCase();
    return n === q || n.includes(q) || q.includes(n);
  });
}

// ---------- Stress / scenarios ----------
export function classifyShockKey(p, catalog) {
  if (p.baustein === 'gold' || /gold/i.test(p.titel || '')) return 'gold';
  if (p.baustein === 'liq') return 'cash';
  const isin = (p.isin || '').toUpperCase();
  const etf = catalog?.etfs?.[isin];
  const idx = etf && catalog?.indizes?.[etf.index];
  if (idx && (etf.index === 'msci-em' || /emerging/i.test(idx.name || ''))) return 'em';
  if (p.schweiz) return 'schweiz';
  if (etf && /world|acwi/i.test(etf.index || '')) return 'welt';
  if (/em|emerging/i.test(p.titel || '') || /em|emerging/i.test(p.ticker || '')) return 'em';
  return 'welt';
}

export function applyStress(positions, fx, scenario, catalog, liquiditaet = 0) {
  const rows = [];
  let before = Math.max(0, Number(liquiditaet) || 0);
  let after = before;
  const fallbackNote = [];
  for (const p of positions || []) {
    const wert = p.wert != null ? p.wert : C.positionValue(p, fx);
    if (!(wert > 0)) continue;
    before += wert;
    const key = classifyShockKey(p, catalog);
    let applied = null, art = null, reihe = null, usedFallback = false;
    const schocks = scenario.schocks || {};
    if (key === 'gold' && schocks.gold) applied = schocks.gold;
    else if (key === 'schweiz' && schocks.schweiz) applied = schocks.schweiz;
    else if (key === 'em' && schocks.em) applied = schocks.em;
    else if (key === 'welt' && schocks.welt) applied = schocks.welt;
    else if (schocks[key]) applied = schocks[key];
    else if (key !== 'gold' && key !== 'cash' && schocks.welt) {
      applied = schocks.welt; usedFallback = true;
    }
    const pct = applied ? Number(applied.pct) : 0;
    art = applied ? applied.art : (scenario.schocks && Object.keys(scenario.schocks).length ? 'nicht angewendet' : 'kein Schock hinterlegt');
    reihe = applied ? applied.reihe : null;
    if (usedFallback) fallbackNote.push(p.titel);
    const wertAfter = wert * (1 + pct / 100);
    after += wertAfter;
    rows.push({ titel: p.titel, baustein: p.baustein, key, wert, pct: applied ? pct : null, wertAfter, art, reihe, usedFallback });
  }
  const lossCHF = after - before;
  const lossPct = before > 0 ? lossCHF / before * 100 : null;
  return {
    scenario, rows, before, after, lossCHF, lossPct,
    fallbackNote,
    hinweis: scenario.hinweis || (scenario.nichtAngewendet || []).join(' '),
  };
}

export function applyAllStress(positions, fx, bundle, catalog, liquiditaet, limits) {
  const out = [];
  for (const sc of (bundle?.szenarien || [])) out.push(applyStress(positions, fx, sc, catalog, liquiditaet));
  return out;
}

export function varCvarNormal(value, mu, sigma, alpha = 0.95, years = 1) {
  // Parametric, normal assumption, 1-year default. mu/sigma annual decimal.
  // VaR as a loss (positive number) relative to current value: -(mu - z*sigma) * value for the return VaR.
  const z = invNorm(alpha);
  const m = (Number(mu) || 0) * years;
  const s = (Number(sigma) || 0) * Math.sqrt(years);
  // Return threshold at (1-alpha) left tail ≈ mu - z*sigma (for alpha=0.95, z~1.64485)
  const rVar = m - z * s;
  const varLoss = -Math.min(0, rVar) * value; // loss if rVar negative; 0 if expected gain exceeds z
  const varPct = rVar * 100;
  // CVaR (expected shortfall) for normal: mu - sigma * phi(z)/(1-alpha)
  const phi = Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const rCvar = m - s * phi / (1 - alpha);
  return {
    alpha, years, varPct, cvarPct: rCvar * 100,
    varLoss: -rVar * value, cvarLoss: -rCvar * value,
    label: 'Parametrisch, Normalverteilungs-Annahme, Schätzung — tatsächliche Verteilungen haben dickere Enden.',
  };
}

function invNorm(p) {
  // Acklam approximation for standard normal quantile.
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577509590705e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068071649471e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163469594380e+00];
  const d = [7.784695709041462e-03, 3.224671389135480e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const plow = 0.02425, phigh = 1 - plow;
  let q, r;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  if (p > phigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
  q = p - 0.5; r = q * q;
  return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
}

export function portfolioVolFromWeights(blockW, cov) {
  // blockW in percent or decimal? decimal of total (usa, europaRest, ...).
  let v = 0;
  const keys = Object.keys(blockW);
  for (const i of keys) for (const j of keys) {
    const sij = cov.Sigma?.[i]?.[j];
    if (sij == null) continue;
    v += (blockW[i] || 0) * (blockW[j] || 0) * sij;
  }
  return Math.sqrt(Math.max(0, v));
}

export function expectedMuFromWeights(blockW, muBl, goldW = 0, cashW = 0) {
  let m = 0;
  for (const k of BLOCKS) m += (blockW[k] || 0) * ((muBl[k]?.chf ?? 0) / 100);
  m += goldW * GOLD_MU + cashW * CASH_MU;
  return m;
}

// ---------- KS 36 ----------
export function ks36(input = {}) {
  // ESTV Kreisschreiben Nr. 36, 27.07.2012, fünf Vorprüfungskriterien (kumulativ).
  const today = (input.today || new Date().toISOString()).slice(0, 10);
  const holds = input.holdings || []; // {kaufdatum, sold?, typ}
  const sold = holds.filter(h => h.sold);
  const allHoldOk = sold.length
    ? sold.every(h => h.kaufdatum && daysBetween(h.kaufdatum, h.soldDate || today) >= 182.5)
    : (holds.length ? holds.every(h => !h.kaufdatum || daysBetween(h.kaufdatum, today) >= 182.5) : null);
  // If no sales in the year, criterion 1 is vacuously green but we still warn if recent buys would be sold now.
  const shortest = holds.filter(h => h.kaufdatum).map(h => daysBetween(h.kaufdatum, h.soldDate || today));
  const minDays = shortest.length ? Math.min(...shortest) : null;

  const start = Number(input.startbestandJahr);
  const umsatz = Number(input.umsatzJahr);
  const volOk = (start > 0 && umsatz >= 0) ? umsatz <= 5 * start : null;

  const income = Number(input.reineinkommen);
  const gains = Number(input.realisierteGewinne);
  const gainsOk = (income > 0 && gains === gains) ? gains < 0.5 * income : null;

  const leverage = !!input.fremdkapital;
  const levOk = !leverage;

  const der = input.derivate || 'keine';
  const derOk = der === 'keine' || der === 'absicherung';

  const known = [allHoldOk, volOk, gainsOk, levOk, derOk];
  const red = [allHoldOk === false, volOk === false, gainsOk === false, levOk === false, derOk === false].some(Boolean);
  const missing = [allHoldOk, volOk, gainsOk].some(v => v == null);
  const allPass = known.every(v => v === true);
  const level = red ? 'gelb' : allPass ? 'gruen' : 'gelb';
  // KS 36: failing Vorprüfung does NOT automatically mean professional — Einzelfall. Never "rot = professional".
  const criteria = [
    { id: 'haltedauer', titel: 'Haltedauer verkaufter Titel ≥ 6 Monate', ok: allHoldOk, detail: minDays == null ? 'Keine Kaufdaten oder keine Verkäufe erfasst.' : `Kürzeste bisherige Haltedauer: ${Math.round(minDays)} Tage. Kriterium gilt für Veräusserungen.` },
    { id: 'umsatz', titel: 'Transaktionsvolumen ≤ das Fünffache des Wertschriften- und Guthabenbestands zu Jahresbeginn', ok: volOk, detail: start > 0 && umsatz === umsatz ? `Umsatz ${fmt(umsatz)} bei Startbestand ${fmt(start)} (Grenze ${fmt(5 * start)}).` : 'Bitte Startbestand zu Jahresbeginn und Jahresumsatz (Käufe + Verkäufe) eintragen — oder aus dem Journal übernehmen, sobald Transaktionen datiert sind.' },
    { id: 'gewinne', titel: 'Realisierte Kapitalgewinne < 50 % des Reineinkommens in der Steuerperiode', ok: gainsOk, detail: income > 0 && gains === gains ? `Gewinne ${fmt(gains)} bei Reineinkommen ${fmt(income)}.` : 'Reineinkommen und realisierte Gewinne manuell eintragen (erscheinen nicht automatisch auf dem Steuerausweis).' },
    { id: 'hebel', titel: 'Kein Einsatz von Fremdkapital zur Finanzierung der Wertschriften', ok: levOk, detail: leverage ? 'Du hast Fremdkapital angegeben.' : 'Kein Hebel angegeben.' },
    { id: 'derivate', titel: 'Derivate nur zur Absicherung eigener Bestände', ok: derOk, detail: der === 'keine' ? 'Keine Derivate angegeben.' : der === 'absicherung' ? 'Derivate nur zur Absicherung (deine Angabe).' : 'Derivate über Absicherung hinaus — Vorprüfung nicht erfüllt, Einzelfallprüfung.' },
  ];
  return {
    criteria, allPass, missing, level: allPass && !missing ? 'gruen' : 'gelb',
    // Never claim "gewerbsmässig" — ESTV: if not all met, still case-by-case.
    sentence: allPass && !missing
      ? 'Alle fünf Vorprüfungskriterien sind nach deinen Angaben erfüllt. Das ist ein Hilfsraster, kein Steuerentscheid und keine Beratung.'
      : red
        ? 'Mindestens ein Vorprüfungskriterium ist nach deinen Angaben nicht erfüllt. Das bedeutet nicht automatisch gewerbsmässigen Wertschriftenhandel — es folgt die Einzelfallprüfung. Keine Steuerberatung.'
        : 'Die Steuer-Ampel ist unvollständig, bis Haltedauer, Umsatz und Reineinkommen datiert sind. Hilfsraster nach Kreisschreiben 36, keine Steuerberatung.',
    quelle: 'ESTV, Kreisschreiben Nr. 36, 27.07.2012, Vorprüfung (fünf kumulative Kriterien).',
    url: 'https://www.estv.admin.ch/dam/de/sd-web/oOz28af293pZ/dbst-ks-2012-1-036-d-de.pdf',
  };
}

function fmt(n) { return C.fmtCHF(n); }

export function umsatzFromTransactions(tx, year) {
  let umsatz = 0, gains = 0, start = null;
  for (const t of tx || []) {
    if (!t.date || !String(t.date).startsWith(String(year))) continue;
    if (t.typ === 'kauf' || t.typ === 'verkauf') umsatz += Math.abs(Number(t.chf) || 0);
    if (t.typ === 'verkauf' && t.gv != null) gains += Number(t.gv) || 0;
  }
  return { umsatz, realisierteGewinne: gains };
}

// ---------- Costs TCO ----------
export function estimateTco(positions, fx, assumptions = {}, opts = {}) {
  const a = {
    saxoCommissionPct: 0.08,
    saxoCommissionMinChf: 3,
    saxoFxPct: 0.25,
    stampChPct: 0.075,
    stampForeignPct: 0.15,
    spreadAnnahmePct: 0.08,
    ...assumptions,
  };
  let wert = 0, terChf = 0;
  const rows = [];
  for (const p of positions || []) {
    const v = p.wert != null ? p.wert : C.positionValue(p, fx);
    if (!(v > 0)) continue;
    wert += v;
    const ter = Number(p.ter) || Number(opts.terOf?.(p)) || 0;
    const terC = v * ter / 100;
    terChf += terC;
    const ch = !!p.schweiz || (p.isin || '').startsWith('CH');
    const stamp = (ch ? a.stampChPct : a.stampForeignPct);
    const fxNeeded = (p.waehrung || 'CHF').toUpperCase() !== 'CHF';
    rows.push({ titel: p.titel, isin: p.isin, wert: v, ter, terChf: terC, stampPct: stamp, fxPct: fxNeeded ? a.saxoFxPct : 0, domizil: p.domizil || null });
  }
  const terPct = wert > 0 ? terChf / wert * 100 : 0;
  return {
    wert, terChf, terPct, rows, assumptions: a,
    hinweis: 'TER läuft jährlich auf den Bestand. Kommission, Umsatzabgabe, Devisenmarge und Spread fallen beim Handel an (Kauf und typischerweise wieder beim Verkauf). Custody laut Saxo-Konditionen 0 (Stand der Fundament-Datei). Schätzung, Listenpreise Classic.',
  };
}

export function irishVsUsNote() {
  return {
    titel: 'US-Quellensteuer: irisches vs. US-Domizil',
    text: 'US-dividendenhaltige Aktien in einem irischen UCITS (ISIN IE…) unterliegen typischerweise 15 % US-Quellensteuer auf US-Dividenden auf Fondsebene (Abkommen USA–Irland). Ein US-domizilierter ETF (ISIN US…) schüttet an nicht-US-Anleger oft 30 % ab, sofern nicht ein Meldeverfahren (z. B. W-8BEN) den Satz des Abkommens USA–Schweiz (15 %) erwirkt. Das ist eine strukturelle Einordnung, keine Berechnung deiner Rückerstattung und keine Steuerberatung. Prüfe den Fondsdomizil-Hinweis der jeweiligen ISIN (justETF / Emittent).',
    quelle: 'Struktureller Hinweis zu den Doppelbesteuerungsabkommen USA–Irland bzw. USA–Schweiz; keine einzeltitelspezifische Berechnung in der App.',
  };
}

// ---------- Rebalance due + trade costs ----------
export function nextRebalanceDate(last, cadenceMonths = 6, today, schedule = ['06-30', '12-31']) {
  const t = (today || new Date().toISOString()).slice(0, 10);
  if (last) {
    const d = new Date(String(last).slice(0, 10) + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + Number(cadenceMonths) || 6);
    const due = d.toISOString().slice(0, 10);
    return { due, overdue: due <= t, source: 'lastRebalance', last };
  }
  const y = Number(t.slice(0, 4));
  const cands = [];
  for (const dy of [y - 1, y, y + 1]) {
    for (const md of schedule) cands.push(`${dy}-${md}`);
  }
  const due = cands.find(x => x >= t) || cands[cands.length - 1];
  return { due, overdue: false, source: 'kalender', last: null };
}

export function costOfOrders(orders, assumptions = {}) {
  const a = { saxoCommissionPct: 0.08, saxoCommissionMinChf: 3, saxoFxPct: 0.25, stampChPct: 0.075, stampForeignPct: 0.15, spreadAnnahmePct: 0.08, ...assumptions };
  let total = 0;
  const rows = (orders || []).map(o => {
    const abs = Math.abs(Number(o.chf) || 0);
    const comm = Math.max(a.saxoCommissionMinChf, abs * a.saxoCommissionPct / 100);
    const ch = !!(o.schweiz || (o.isin || '').startsWith('CH'));
    const stamp = abs * (ch ? a.stampChPct : a.stampForeignPct) / 100;
    const fx = ((o.waehrung || 'CHF').toUpperCase() !== 'CHF') ? abs * a.saxoFxPct / 100 : 0;
    const spread = abs * (a.spreadAnnahmePct || 0) / 100;
    const sum = comm + stamp + fx + spread;
    total += sum;
    return { ...o, comm, stamp, fx, spread, cost: sum };
  });
  return { rows, total, hinweis: 'Schätzung zu Listenpreisen Classic plus angenommener Spread. Einzahlungen zuerst zu nutzen vermeidet Verkaufskosten und schont die Haltedauer (KS 36).' };
}

// ---------- Alerts ----------
export function evaluateAlerts({ status, state, ks, rebal, today, thesen } = {}) {
  const t = (today || new Date().toISOString()).slice(0, 10);
  const alerts = [];
  for (const l of (status?.limits || []).filter(x => x.level === 'rot' || x.level === 'gelb')) {
    alerts.push({ id: 'limit-' + (l.id || l.typ) + '-' + (l.name || ''), level: l.level, typ: 'limite', titel: `Limite: ${l.name}`, text: `${C.fmtPct(l.ist)}${l.max != null ? ` (max. ${l.max} %)` : ''}`, href: '#rebalancing' });
  }
  if (status && !Object.values(status.inBand || {}).every(Boolean) && status.total > 0) {
    const out = C.BAUSTEINE.filter(b => !status.inBand[b]).map(b => C.LABEL[b]);
    alerts.push({ id: 'band', level: 'gelb', typ: 'band', titel: 'Bandbreite verlassen', text: out.join(', '), href: '#rebalancing' });
  }
  const crash = state?.settings?.crash;
  if (crash?.enabled && crash.high && crash.current) {
    const dd = C.drawdown(crash.high, crash.current);
    if (dd != null && crash.threshold != null && dd <= crash.threshold) {
      alerts.push({ id: 'drawdown', level: 'rot', typ: 'drawdown', titel: 'Drawdown-Schwelle', text: `Weltaktien ${C.fmtPct(dd)} vom hinterlegten Höchststand (Schwelle ${C.fmtPct(crash.threshold)}).`, href: '#analyse/risiko' });
    }
  }
  if (rebal?.overdue) alerts.push({ id: 'rebal', level: 'gelb', typ: 'rebal', titel: 'Rebalancing fällig', text: `Nächster Termin war ${C.fmtDate(rebal.due)}.`, href: '#rebalancing' });
  else if (rebal?.due) {
    const days = daysBetween(t, rebal.due);
    if (days <= 30 && days >= 0) alerts.push({ id: 'rebal-soon', level: 'gelb', typ: 'rebal', titel: 'Rebalancing steht an', text: `Nächster Termin ${C.fmtDate(rebal.due)}.`, href: '#rebalancing' });
  }
  for (const e of (state?.journal?.entries || [])) {
    if (e.typ === 'taktik' && e.until && e.until <= t && !e.closed) {
      alerts.push({ id: 'taktik-' + e.id, level: 'gelb', typ: 'taktik', titel: 'Taktische Abweichung abgelaufen', text: e.titel || e.note || 'Bitte prüfen oder schliessen.', href: '#analyse/journal' });
    }
    if ((e.typ === 'kauf' || e.typ === 'these') && e.date && !e.review6) {
      const due = addMonths(e.date, 6);
      if (due <= t) alerts.push({ id: 'rev6-' + e.id, level: 'gelb', typ: 'review', titel: '6-Monats-Review fällig', text: e.titel || 'Entscheidung prüfen (vs. Nichtstun).', href: '#analyse/journal' });
    }
    if ((e.typ === 'kauf' || e.typ === 'these') && e.date && !e.review12) {
      const due = addMonths(e.date, 12);
      if (due <= t) alerts.push({ id: 'rev12-' + e.id, level: 'gelb', typ: 'review', titel: '12-Monats-Review fällig', text: e.titel || 'Entscheidung prüfen (vs. Nichtstun).', href: '#analyse/journal' });
    }
  }
  for (const th of thesen || []) {
    if (th.level === 'rot' || th.level === 'gelb') {
      alerts.push({ id: 'these-' + (th.id || th.ticker), level: th.level, typ: 'these', titel: `These: ${th.name || th.ticker}`, text: th.kurz || th.grund, href: '#analyse/thesen' });
    }
  }
  if (ks && ks.level === 'gelb' && ks.criteria?.some(c => c.ok === false)) {
    alerts.push({ id: 'ks36', level: 'gelb', typ: 'steuer', titel: 'Steuer-Ampel: ein KS-36-Kriterium wackelt', text: 'Hilfsraster, keine Steuerberatung.', href: '#analyse/kosten' });
  }
  const order = { rot: 0, gelb: 1, gruen: 2 };
  alerts.sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3));
  return alerts;
}

export function addMonths(iso, n) {
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- Journal analytics (Verhaltens-Spiegel) ----------
export function behaviorMirror(journal, positions, status, kurseHist) {
  const entries = journal?.entries || [];
  const notes = [];
  const buys = entries.filter(e => e.typ === 'kauf');
  // Buys after a strong run-up: if user recorded momentum or we have 1y return at buy date.
  let runupBuys = 0;
  for (const b of buys) {
    if (b.runupPct != null && b.runupPct > 30) runupBuys++;
    else if (b.flags && b.flags.includes('runup')) runupBuys++;
  }
  if (runupBuys) notes.push({ id: 'runup', level: 'gelb', titel: 'Käufe nach starkem Lauf', text: `${runupBuys} Kauf/Käufe wurden nach einem Lauf von über 30 % dokumentiert. Ein sanfter Check: war die These oder der Kurs der Auslöser?` });
  const sells = entries.filter(e => e.typ === 'verkauf');
  const early = sells.filter(s => s.kaufdatum && daysBetween(s.kaufdatum, s.date) < 182);
  if (early.length) notes.push({ id: 'early', level: 'gelb', titel: 'Frühe Verkäufe', text: `${early.length} Verkauf/Verkäufe innert sechs Monaten. Das berührt auch die KS-36-Haltedauer und die Kosten.` });
  const year = new Date().getFullYear();
  const trades = entries.filter(e => (e.typ === 'kauf' || e.typ === 'verkauf') && String(e.date || '').startsWith(String(year)));
  if (trades.length >= 12) notes.push({ id: 'overtrade', level: 'gelb', titel: 'Viel Handel in diesem Jahr', text: `${trades.length} dokumentierte Käufe/Verkäufe ${year}. Jeder Trade kostet Kommission, Abgabe und oft Spread — und entfernt Zeit im Markt.` });
  const taktikOpen = entries.filter(e => e.typ === 'taktik' && !e.closed);
  if (taktikOpen.length) notes.push({ id: 'taktik', level: 'gelb', titel: 'Offene taktische Abweichungen', text: `${taktikOpen.length} noch nicht geschlossen. Eine Abweichung braucht ein Ablaufdatum und eine Rückkehr-Regel.` });
  // Time in market: if plan exists and cash is high
  if (status && status.pct?.liq > 40) notes.push({ id: 'cash', level: 'gelb', titel: 'Viel Liquidität', text: `Liquidität ${C.fmtPct(status.pct.liq)}. Zeit im Markt entsteht, wenn der Aufbauplan die Tranchen wirklich investiert — nicht, wenn das Geld auf dem Konto wartet.` });
  if (!notes.length && entries.length) notes.push({ id: 'ok', level: 'gruen', titel: 'Ruhiges Bild', text: 'Im Journal sind keine typischen Fallen (Jagen nach dem Lauf, frühe Verkäufe, Überhandeln) auffällig. Weiter dokumentieren bleibt die beste Versicherung gegen Selbsttäuschung.' });
  if (!entries.length) notes.push({ id: 'empty', level: 'grau', titel: 'Noch kein Journal', text: 'Der Spiegel braucht Einträge: vor einem Kauf die Gegenthese und ein Pre-Mortem, nach sechs und zwölf Monaten den Review gegen das Nichtstun.' });
  return { notes, counts: { buys: buys.length, sells: sells.length, tradesThisYear: trades.length } };
}

// ---------- Advocatus Diaboli ----------
export function advocatusArgs(idea, look, extras = {}) {
  const args = [];
  const ct = (idea?.counterThesis || idea?.gegenthese || '').trim();
  if (ct) {
    const parts = ct.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 20);
    for (const p of parts.slice(0, 3)) args.push({ typ: 'gegenthese', text: p, quelle: 'Steckbrief (Gegenthese)' });
  }
  const metrics = idea?.metrics || [];
  const num = (nameRe) => {
    const m = metrics.find(x => nameRe.test(x.name || ''));
    if (!m) return null;
    const v = parseMetric(m.value);
    return v == null ? null : { ...m, num: v };
  };
  const kgv = num(/KGV|P\/E/i);
  if (kgv && kgv.num > 40) args.push({ typ: 'bewertung', text: `Bewertung: ${kgv.name} ${kgv.value} (Steckbrief). Hohe Multiplikatoren verzeihen keine enttäuschten Erwartungen.`, quelle: kgv.source, stand: kgv.date });
  const debt = num(/Nettoverschuldung|debt|Verschuldung/i);
  if (debt && debt.num > 3) args.push({ typ: 'verschuldung', text: `Verschuldung: ${debt.name} ${debt.value}. Hoher Hebel verstärkt einen Abschwung.`, quelle: debt.source, stand: debt.date });
  const run = num(/52-Wochen-Hoch|Hype-Indikator/);
  if (run && run.num > -5 && !/^-/.test(String(run.value || ''))) { /* near highs */ }
  const y1 = num(/Kursentwicklung 1 Jahr/);
  if (y1 && y1.num > 80) args.push({ typ: 'momentum', text: `Momentum: ${y1.name} ${y1.value}. Käufe nach einem steilen Lauf sind statistisch oft teuer — die These muss das noch tragen.`, quelle: y1.source, stand: y1.date });
  const already = alreadyInEtfs(idea?.name || idea?.kurzname || idea?.ticker, look);
  if (already[0] && already[0].pct > 0.5) {
    args.push({ typ: 'konzentration', text: `${already[0].name} steckt über den Look-through bereits zu rund ${C.fmtPct(already[0].pct)} im Depot (Index-Näherung, datiert). Ein zusätzlicher Einzeltitel erhöht die Konzentration.`, quelle: 'Look-through der App', stand: look?.stand });
  }
  if (extras.nearHigh) args.push({ typ: 'momentum', text: extras.nearHigh, quelle: 'Kursdaten' });
  // Dedup / keep strongest 3, preferring steckbrief + flags
  const uniq = [];
  const seen = new Set();
  for (const a of args) {
    const k = a.text.slice(0, 80);
    if (seen.has(k)) continue;
    seen.add(k); uniq.push(a);
  }
  while (uniq.length < 3 && ct) break;
  if (uniq.length < 3) uniq.push({ typ: 'prozess', text: 'Was müsste in den nächsten 24 Monaten passieren, damit diese Idee wertlos ist — und würdest du das rechtzeitig merken?', quelle: 'Pre-Mortem-Frage' });
  if (uniq.length < 3) uniq.push({ typ: 'prozess', text: 'Wie unterscheidet sich diese Wette vom bereits gehaltenen Basisplan? Wenn die Antwort «ist auch im Welt-ETF» ist, braucht es keinen Extra-Titel.', quelle: 'Konzentration' });
  return uniq.slice(0, 3);
}

export function parseMetric(v) {
  if (v == null) return null;
  const s = String(v).replace(/%/g, '').replace(/'/g, '').trim();
  const m = s.replace(',', '.').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

// ---------- Scoreboard (needs price series when available) ----------
export function scoreboardRows(positions, fx, kurse, ideas, opts = {}) {
  const rows = [];
  const asOf = kurse?.stand || kurse?.asOf || null;
  for (const p of positions || []) {
    if (p.baustein !== 'ideen') continue;
    const wert = p.wert != null ? p.wert : C.positionValue(p, fx);
    const cost = p.kosten;
    if (wert == null || cost == null) continue;
    const ret = cost ? (wert - cost) / cost : null;
    const idea = findIdeaByPos(ideas, p);
    const bench = idea?.benchmarkEtf || null;
    // Without a dated history from kaufdatum, we cannot honestly compare vs world ETF path.
    const worldHist = totalReturn(kurse, opts.worldTicker || 'URTH', p.kaufdatum, asOf);
    const benchHist = bench && (bench.yahooTicker || bench.ticker) ? totalReturn(kurse, bench.yahooTicker || bench.ticker, p.kaufdatum, asOf) : null;
    rows.push({
      titel: p.titel, isin: p.isin, ticker: p.ticker, typ: p.typ, kategorie: p.kategorie, thema: p.thema,
      ret, wert, cost, kaufdatum: p.kaufdatum,
      vsWorld: (ret != null && worldHist != null) ? ret - worldHist : null,
      vsBench: (ret != null && benchHist != null) ? ret - benchHist : null,
      worldHist, benchHist, benchName: bench && (bench.name || bench),
      caveat: (worldHist == null)
        ? 'Kein geprüfter Kurs-Pfad seit dem Kaufdatum in der Historie — Vergleich vs. Welt-ETF steht aus, bis der Updater eine Reihe geschrieben hat.'
        : 'Einfache Total-Return-Näherung aus den gespeicherten Wochenkursen, vor persönlichen Steuern; TER des ETF steckt im Preis. Schätzung.',
    });
  }
  return { rows, asOf };
}

export function rejectedScoreboard(rejected, kurse, worldTicker = 'URTH') {
  const rows = [];
  for (const r of rejected || []) {
    const from = r.date || r.seen || r.rejectedAt;
    const ticker = r.yahooTicker || r.ticker;
    const ideaRet = totalReturn(kurse, ticker, from, kurse?.stand || kurse?.asOf);
    const worldRet = totalReturn(kurse, worldTicker, from, kurse?.stand || kurse?.asOf);
    rows.push({
      name: r.name || r.titel, ticker, date: from,
      ideaRet, worldRet,
      costOfNo: (ideaRet != null && worldRet != null) ? ideaRet - worldRet : ideaRet,
      caveat: ideaRet == null ? 'Keine Kursreihe seit dem Entscheiddatum in der Historie.' : 'Was dein Nein «gekostet» hat, ist die Differenz der Total Returns seit dem Entscheid — ohne deine tatsächlich nicht eingesetzten Franken-Beträge ist das eine relative, keine absolute Rechnung. Keine Reue-Anweisung.',
    });
  }
  return rows;
}

export function totalReturn(kurse, ticker, from, to) {
  if (!kurse || !ticker || !from) return null;
  const series = findSeries(kurse, ticker);
  if (!series || series.length < 2) return null;
  const a = closestOnOrAfter(series, from);
  const b = closestOnOrBefore(series, to || series[series.length - 1].date);
  if (!a || !b || !(a.price > 0) || !(b.price > 0)) return null;
  if (a.date > b.date) return null;
  return b.price / a.price - 1;
}

function findSeries(kurse, ticker) {
  const t = String(ticker).toUpperCase();
  const hist = kurse.historie || kurse.history || kurse.series || {};
  if (Array.isArray(hist)) return hist;
  const by = kurse.byTicker || kurse.quotes || {};
  const row = by[t] || by[ticker] || hist[t] || hist[ticker];
  if (row && Array.isArray(row.history)) return row.history;
  if (Array.isArray(row)) return row;
  if (kurse.historieFiles) return null;
  return null;
}

function closestOnOrAfter(series, date) {
  const d = String(date).slice(0, 10);
  return series.find(p => p.date >= d) || null;
}
function closestOnOrBefore(series, date) {
  const d = String(date).slice(0, 10);
  let last = null;
  for (const p of series) { if (p.date <= d) last = p; else break; }
  return last || series[series.length - 1];
}

function findIdeaByPos(ideas, p) {
  const all = [];
  for (const th of (ideas?.themen || [])) for (const i of (th.ideas || [])) all.push(i);
  const isin = (p.isin || '').toUpperCase();
  return all.find(i => (i.isin || '').toUpperCase() === isin || (i.ticker || '').toUpperCase() === (p.ticker || '').toUpperCase()) || null;
}

// ---------- Thesen status helpers ----------
export function matchThesen(positions, thesenStatus) {
  const list = thesenStatus?.ideas || thesenStatus?.items || thesenStatus?.thesen || [];
  const out = [];
  for (const p of (positions || []).filter(x => x.baustein === 'ideen')) {
    const isin = (p.isin || '').toUpperCase();
    const tick = (p.ticker || '').toUpperCase();
    const row = list.find(t => (t.isin || '').toUpperCase() === isin || (t.ticker || '').toUpperCase() === tick || t.id === p.ideaId);
    if (row) out.push({ ...row, position: p, name: row.name || p.titel });
    else out.push({ id: p.id, name: p.titel, ticker: p.ticker, isin: p.isin, level: 'grau', grund: 'Kein Eintrag in thesen-status.json — der Updater hat diese These noch nicht bewertet, oder sie ist nur manuell prüfbar.', manual: true, position: p });
  }
  return out;
}

// ---------- CSV ----------
export function toCsv(rows, headers) {
  const escC = v => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [headers.map(h => escC(h.label || h.key)).join(';')];
  for (const r of rows) lines.push(headers.map(h => escC(typeof h.fn === 'function' ? h.fn(r) : r[h.key])).join(';'));
  return lines.join('\n') + '\n';
}

export function taiwanAssumptions(overrides = {}) {
  // Hypothetical — not a historical episode. All figures are Annahmen, editable.
  return {
    id: 'taiwan-krise',
    titel: 'Taiwan-Krise (Annahmen, kein historisches Ereignis)',
    art: 'Annahme',
    hinweis: 'Es gibt in den App-Dateien kein historisches, geprüftes Peak-to-Trough, das eine Taiwan-Blockade oder -Eskalation abbildet. Die folgenden Schocks sind ausdrückliche Annahmen zum Durchspielen der Vermögenswirkung, keine Prognose und keine publizierte Haus-Zahl. Du kannst sie im Simulator ändern.',
    quelle: 'Modellannahmen der App, 06.12.2026. Keine historische Quelle.',
    stand: '06.12.2026',
    schocks: {
      welt: { pct: overrides.welt ?? -25, reihe: 'Annahme Weltaktien', art: 'Annahme' },
      em: { pct: overrides.em ?? -35, reihe: 'Annahme Schwellenländer (höhere Asien-Exposition)', art: 'Annahme' },
      schweiz: { pct: overrides.schweiz ?? -15, reihe: 'Annahme SPI', art: 'Annahme' },
      gold: { pct: overrides.gold ?? 10, reihe: 'Annahme Gold (Safe Haven)', art: 'Annahme' },
    },
    nichtAngewendet: [],
    defaults: { welt: -25, em: -35, schweiz: -15, gold: 10 },
  };
}
