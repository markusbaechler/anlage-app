// Reine Rechenfunktionen (ohne DOM), testbar mit Node.
export const BAUSTEINE = ['basis', 'ideen', 'liq', 'gold'];
export const INVEST = ['basis', 'ideen', 'gold'];
export const LABEL = { basis: 'Basisplan', ideen: 'Eigene Ideen', liq: 'Liquidität', gold: 'Gold' };

export function defaultSettings() {
  return {
    targets: {
      basis: { target: 50, min: 40, max: 55 },
      ideen: { target: 20, min: 15, max: 30 },
      liq: { target: 25, min: 20, max: 30 },
      gold: { target: 5, min: 0, max: 10 },
    },
    limits: {
      chShare: 20, chMin: 15, chMax: 40,
      kernMax: 3, wetteMax: 1, wettenTotal: 5, themaMax: 10,
      stressEquity: -50, stressGold: 0, lossTolerance: -30,
    },
    parkIdeen: true,
    crash: { enabled: true, threshold: -20, high: null, current: null },
  };
}

// ---------- Format ----------
export function fmtNum(n, dec = 0) {
  if (n == null || !isFinite(n)) return '–';
  const neg = n < 0; n = Math.abs(n);
  const fixed = n.toFixed(dec);
  let [int, frac] = fixed.split('.');
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return (neg ? '−' : '') + int + (frac ? '.' + frac : '');
}
export const fmtCHF = (n, dec = 0) => 'CHF ' + fmtNum(n, dec);
export const fmtPct = (n, dec = 1) => (n == null || !isFinite(n) ? '–' : fmtNum(n, dec) + ' %');
export function fmtDate(iso) {
  if (!iso) return '–';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

// Robustes Zahlenparsing: 1'234.50 | 1.234,50 | 1,234.50 | 1234,5 | -12 | (12)
export function parseNum(v) {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[\s\u00a0'’]/g, '').replace(/^(CHF|USD|EUR|GBP)/i, '').replace(/(CHF|USD|EUR|GBP|%)$/i, '');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/^[−–]/, '-');
  const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const parts = s.split(',');
    if (parts.length > 2) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
  } else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  if (!isFinite(n)) return null;
  return neg ? -n : n;
}

// ---------- Werte ----------
export function fxRate(fx, ccy) {
  if (!ccy || ccy.toUpperCase() === 'CHF') return 1;
  const r = fx && fx.rates ? fx.rates[ccy.toUpperCase()] : null;
  return r ? r : null; // CHF pro 1 Einheit
}
export function positionValue(p, fx) {
  const r = fxRate(fx, p.waehrung);
  if (r == null || p.kurs == null || p.stueck == null) return null;
  return p.stueck * p.kurs * r;
}

export function computeStatus(state) {
  const s = state.settings, fx = state.fx;
  const by = { basis: 0, ideen: 0, liq: Math.max(0, Number(state.liquiditaet) || 0), gold: 0 };
  const missing = [];
  const pos = (state.positions || []).map(p => {
    const v = positionValue(p, fx);
    if (v == null) missing.push(p);
    else by[p.baustein] = (by[p.baustein] || 0) + v;
    const cost = p.einstand != null && p.stueck != null && fxRate(fx, p.waehrung) != null ? p.stueck * p.einstand * fxRate(fx, p.waehrung) : null;
    return { ...p, wert: v, kosten: cost, gv: v != null && cost != null ? v - cost : null };
  });
  const total = by.basis + by.ideen + by.liq + by.gold;
  const pct = {}; const dev = {}; const inBand = {};
  for (const b of BAUSTEINE) {
    pct[b] = total > 0 ? by[b] / total * 100 : 0;
    dev[b] = pct[b] - s.targets[b].target;
    inBand[b] = pct[b] >= s.targets[b].min - 1e-9 && pct[b] <= s.targets[b].max + 1e-9;
  }
  for (const p of pos) p.anteil = total > 0 && p.wert != null ? p.wert / total * 100 : null;

  // Aktien = Basisplan + Eigene Ideen
  const equity = by.basis + by.ideen;
  let chVal = 0; for (const p of pos) if ((p.baustein === 'basis' || p.baustein === 'ideen') && p.schweiz && p.wert) chVal += p.wert;
  const chShare = equity > 0 ? chVal / equity * 100 : null;

  // Währungen
  const ccy = {};
  ccy.CHF = by.liq;
  for (const p of pos) if (p.wert) ccy[(p.waehrung || 'CHF').toUpperCase()] = (ccy[(p.waehrung || 'CHF').toUpperCase()] || 0) + p.wert;

  const limits = checkLimits(pos, total, s.limits, chShare);
  const risk = stress(by, total, s.limits);
  return { by, total, pct, dev, inBand, positions: pos, missing, equity, chVal, chShare, ccy, limits, risk };
}

export function checkLimits(pos, total, L, chShare) {
  const out = [];
  if (!(total > 0)) return out;
  let wettenSum = 0; const themen = {};
  for (const p of pos) {
    if (p.wert == null) continue;
    const a = p.wert / total * 100;
    const einzeltitel = p.typ === 'aktie';
    if (einzeltitel && p.kategorie === 'kern') {
      out.push({ typ: 'kern', id: p.id, name: p.titel, ist: a, max: L.kernMax, level: lvl(a, L.kernMax), excessCHF: Math.max(0, p.wert - L.kernMax / 100 * total) });
    }
    if (einzeltitel && p.kategorie === 'wette') {
      wettenSum += a;
      out.push({ typ: 'wette', id: p.id, name: p.titel, ist: a, max: L.wetteMax, level: lvl(a, L.wetteMax), excessCHF: Math.max(0, p.wert - L.wetteMax / 100 * total) });
    }
    if (p.thema && p.thema.trim()) themen[p.thema.trim()] = (themen[p.thema.trim()] || 0) + p.wert;
  }
  if (wettenSum > 0) out.push({ typ: 'wetten', name: 'Alle Wetten zusammen', ist: wettenSum, max: L.wettenTotal, level: lvl(wettenSum, L.wettenTotal), excessCHF: Math.max(0, (wettenSum - L.wettenTotal) / 100 * total) });
  for (const [t, v] of Object.entries(themen)) {
    const a = v / total * 100;
    out.push({ typ: 'thema', name: t, ist: a, max: L.themaMax, level: lvl(a, L.themaMax), excessCHF: Math.max(0, v - L.themaMax / 100 * total) });
  }
  if (chShare != null) {
    const level = chShare > L.chMax ? 'rot' : chShare < L.chMin ? 'gelb' : 'gruen';
    out.push({ typ: 'schweiz', name: 'Schweiz-Anteil an Aktien', ist: chShare, max: L.chMax, min: L.chMin, ziel: L.chShare, level });
  }
  return out;
}
function lvl(a, max) { return a > max + 1e-9 ? 'rot' : a > 0.9 * max ? 'gelb' : 'gruen'; }

export function stress(by, total, L) {
  if (!(total > 0)) return { loss: null, level: 'grau' };
  const lossCHF = (by.basis + by.ideen) * L.stressEquity / 100 + by.gold * L.stressGold / 100;
  const loss = lossCHF / total * 100; // negativ
  const tol = L.lossTolerance;
  const level = loss >= tol ? 'gruen' : loss >= tol - 5 ? 'gelb' : 'rot';
  return { loss, lossCHF, level, tol };
}

export function ampelAufteilung(st, planActive) {
  if (!(st.total > 0)) return 'grau';
  const out = BAUSTEINE.filter(b => !st.inBand[b]);
  if (planActive && out.length) return 'gelb';
  if (out.length === 0) return 'gruen';
  return 'rot';
}
export function ampelLimiten(st) {
  if (!(st.total > 0)) return 'grau';
  if (st.limits.some(l => l.level === 'rot')) return 'rot';
  if (st.limits.some(l => l.level === 'gelb')) return 'gelb';
  return 'gruen';
}

// ---------- Wasserfüllung: "am stärksten untergewichtet zuerst" ----------
// buckets: [{key, cur, w}] (w = Zielgewicht > 0). Verteilt amount so, dass die Verhältnisse cur/w von unten angeglichen werden.
export function waterfill(amount, buckets) {
  const res = {}; for (const b of buckets) res[b.key] = 0;
  const bs = buckets.filter(b => b.w > 0);
  if (!(amount > 0) || !bs.length) return res;
  const sorted = [...bs].sort((a, b) => a.cur / a.w - b.cur / b.w);
  let rem = amount;
  // Ebene schrittweise anheben
  for (let i = 0; i < sorted.length; i++) {
    const group = sorted.slice(0, i + 1);
    const level = sorted[i].cur / sorted[i].w;
    const nextLevel = i + 1 < sorted.length ? sorted[i + 1].cur / sorted[i + 1].w : Infinity;
    const W = group.reduce((s, b) => s + b.w, 0);
    const curSum = group.reduce((s, b) => s + b.cur, 0);
    const need = nextLevel === Infinity ? Infinity : nextLevel * W - curSum;
    if (rem <= need) {
      const L = (curSum + rem) / W;
      for (const b of group) res[b.key] = L * b.w - b.cur;
      return res;
    }
  }
  return res;
}
// Umgekehrt: Betrag entnehmen, am stärksten übergewichtet zuerst
export function drain(amount, buckets) {
  const res = {}; for (const b of buckets) res[b.key] = 0;
  const bs = buckets.filter(b => b.w > 0 && b.cur > 0);
  if (!(amount > 0) || !bs.length) return res;
  const sorted = [...bs].sort((a, b) => b.cur / b.w - a.cur / a.w);
  for (let i = 0; i < sorted.length; i++) {
    const group = sorted.slice(0, i + 1);
    const nextLevel = i + 1 < sorted.length ? sorted[i + 1].cur / sorted[i + 1].w : 0;
    const W = group.reduce((s, b) => s + b.w, 0);
    const curSum = group.reduce((s, b) => s + b.cur, 0);
    const avail = curSum - nextLevel * W;
    if (amount <= avail || i === sorted.length - 1) {
      const L = Math.max(0, (curSum - amount) / W);
      for (const b of group) res[b.key] = b.cur - L * b.w;
      return res;
    }
  }
  return res;
}

// ---------- Rebalancing auf Baustein-Ebene ----------
// mode 'einzahlung': Betrag auf alle Bausteine (inkl. Liquidität) nach Untergewicht verteilen.
// mode 'ordentlich': Bausteine ausserhalb der Bandbreite auf Ziel; Ausgleich über Liquidität; Verkäufe nur wenn nötig.
export function rebalanceBausteine(by, targets, mode, deposit = 0) {
  deposit = Math.max(0, Number(deposit) || 0);
  const V = BAUSTEINE.reduce((s, b) => s + by[b], 0) + deposit;
  const flows = { basis: 0, ideen: 0, gold: 0, liq: 0 };
  const steps = [];
  if (!(V > 0)) return { flows, V, steps, after: { ...by } };
  if (mode === 'einzahlung') {
    const a = waterfill(deposit, BAUSTEINE.map(b => ({ key: b, cur: by[b], w: targets[b].target })));
    for (const b of BAUSTEINE) flows[b] = a[b];
    steps.push(`Einzahlung ${fmtCHF(deposit)} wird so verteilt, dass zuerst der am stärksten untergewichtete Baustein (Ist im Verhältnis zum Ziel) aufgefüllt wird.`);
    // Kauf-Flüsse für Investitions-Bausteine; der Liquiditätsanteil bleibt als Cash (deposit fliesst ins Konto)
    const after = {}; for (const b of BAUSTEINE) after[b] = by[b] + flows[b];
    return { flows, V, steps, after, deposit };
  }
  // ordentlich
  const liq0 = by.liq + deposit;
  const cur = { ...by, liq: liq0 };
  for (const b of INVEST) {
    const p = cur[b] / V * 100, t = targets[b];
    if (p < t.min - 1e-9 || p > t.max + 1e-9) {
      flows[b] = t.target / 100 * V - cur[b];
      steps.push(`${LABEL[b]} liegt mit ${fmtPct(p)} ausserhalb ${t.min}–${t.max} % → zurück auf Ziel ${t.target} % (${fmtCHF(flows[b])}).`);
    }
  }
  let liq = liq0 - INVEST.reduce((s, b) => s + flows[b], 0);
  const lt = targets.liq;
  if (liq / V * 100 > lt.max + 1e-9) {
    const excess = liq - lt.target / 100 * V;
    const a = waterfill(excess, INVEST.map(b => ({ key: b, cur: cur[b] + flows[b], w: targets[b].target })));
    for (const b of INVEST) flows[b] += a[b];
    liq -= excess;
    steps.push(`Liquidität über ${lt.max} % → Überschuss ${fmtCHF(excess)} in die untergewichteten Bausteine.`);
  } else if (liq / V * 100 < lt.min - 1e-9) {
    const need = lt.target / 100 * V - liq;
    const d = drain(need, INVEST.map(b => ({ key: b, cur: cur[b] + flows[b], w: targets[b].target })));
    for (const b of INVEST) flows[b] -= d[b];
    liq += need;
    steps.push(`Liquidität unter ${lt.min} % → ${fmtCHF(need)} aus den übergewichteten Bausteinen verkaufen.`);
  }
  if (!steps.length) steps.push('Alle Bausteine liegen in ihrer Bandbreite: kein Handlungsbedarf (ausser allfälligen Limiten).');
  flows.liq = liq - by.liq;
  const after = {}; for (const b of BAUSTEINE) after[b] = by[b] + flows[b];
  return { flows, V, steps, after, deposit };
}

// Baustein-Flüsse auf Positionen herunterbrechen
// defaults: { basis: [{etf, weight}], ideen: [...], gold: [...] }  (etf: {isin,name,ticker,waehrung,kurs,schweiz,typ})
export function toOrders(flows, st, fx, defaults) {
  const orders = [];
  for (const b of INVEST) {
    const amt = flows[b];
    if (Math.abs(amt) < 1) continue;
    const ps = st.positions.filter(p => p.baustein === b && p.wert > 0);
    let targetsList;
    if (amt > 0 && defaults && defaults[b] && defaults[b].length) {
      targetsList = defaults[b].map(d => ({ ref: d.etf, w: d.weight, existing: ps.find(p => sameId(p, d.etf)) }));
    } else if (ps.length) {
      const sum = ps.reduce((s, p) => s + p.wert, 0);
      targetsList = ps.map(p => ({ ref: p, w: p.wert / sum, existing: p }));
    } else continue;
    const wsum = targetsList.reduce((s, t) => s + t.w, 0) || 1;
    for (const t of targetsList) {
      const chf = amt * t.w / wsum;
      if (Math.abs(chf) < 1) continue;
      const r = fxRate(fx, t.ref.waehrung);
      const unit = t.ref.kurs && r ? t.ref.kurs * r : null;
      let stueck = unit ? chf / unit : null;
      if (stueck != null) stueck = chf > 0 ? Math.floor(stueck) : -Math.min(Math.ceil(-stueck), t.existing ? t.existing.stueck : Infinity);
      orders.push({ aktion: chf > 0 ? 'Kaufen' : 'Verkaufen', baustein: b, titel: t.ref.titel || t.ref.name, isin: t.ref.isin, ticker: t.ref.ticker, waehrung: t.ref.waehrung, kurs: t.ref.kurs, chf, stueck, grund: 'Rebalancing' });
    }
  }
  return orders;
}
function sameId(p, e) { return (p.isin && e.isin && p.isin === e.isin) || (p.ticker && e.ticker && p.ticker === e.ticker); }

export function limitOrders(st, fx) {
  const out = [];
  for (const l of st.limits) {
    if (l.level !== 'rot' || !(l.excessCHF > 1) || !l.id) continue;
    const p = st.positions.find(x => x.id === l.id);
    const r = fxRate(fx, p.waehrung);
    const unit = p.kurs && r ? p.kurs * r : null;
    out.push({ aktion: 'Kürzen', baustein: p.baustein, titel: p.titel, isin: p.isin, ticker: p.ticker, waehrung: p.waehrung, kurs: p.kurs, chf: -l.excessCHF, stueck: unit ? -Math.min(p.stueck, Math.ceil(l.excessCHF / unit)) : null, grund: `Limite ${l.max} % überschritten (${fmtPct(l.ist)})` });
  }
  return out;
}

// ---------- Aufbauplan ----------
export function addMonths(iso, n) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

// input: { kapital, monatlich, dauer (Monate), rhythmus: 'monatlich'|'quartalsweise', start (ISO) }
// existing: { basis, ideen, gold } bereits investiert (CHF)
// Liefert Tranchen mit Beträgen je Baustein. Die Liquiditätsquote bleibt als Cash.
export function buildPlan(input, targets, existing = { basis: 0, ideen: 0, gold: 0 }) {
  const kapital = Math.max(0, Number(input.kapital) || 0);
  const monatlich = Math.max(0, Number(input.monatlich) || 0);
  const dauer = Math.max(1, Math.round(Number(input.dauer) || 12));
  const step = input.rhythmus === 'quartalsweise' ? 3 : 1;
  const n = Math.max(1, Math.ceil(dauer / step));
  const investShare = INVEST.reduce((s, b) => s + targets[b].target, 0) / 100; // z.B. 0.75
  const cur = { basis: existing.basis || 0, ideen: existing.ideen || 0, gold: existing.gold || 0 };
  const invested0 = cur.basis + cur.ideen + cur.gold;
  const tranches = [];
  let prevTarget = invested0;
  for (let k = 1; k <= n; k++) {
    const monthsSoFar = Math.min(k * step, n * step);
    const einzahlung = monatlich * step;
    // Ziel nach Tranche k: Investitionsquote × (gestaffeltes Startvermögen + bisherige Einzahlungen)
    const goal = investShare * ((kapital + invested0) * k / n + monatlich * monthsSoFar);
    const tgt = Math.max(prevTarget, goal);
    const amount = Math.max(0, tgt - prevTarget);
    prevTarget = tgt;
    const a = waterfill(amount, INVEST.map(b => ({ key: b, cur: cur[b], w: targets[b].target })));
    for (const b of INVEST) cur[b] += a[b];
    tranches.push({
      nr: k, datum: addMonths(input.start, (k - 1) * step),
      einzahlung: Math.round(einzahlung), invest: round2(amount),
      bausteine: { basis: round2(a.basis), ideen: round2(a.ideen), gold: round2(a.gold) },
      kumuliert: round2(cur.basis + cur.ideen + cur.gold),
    });
  }
  const endWealth = kapital + invested0 + monatlich * n * step;
  return { tranches, n, step, investShare, endWealth, endInvested: round2(cur.basis + cur.ideen + cur.gold) };
}
const round2 = x => Math.round(x * 100) / 100;

// Tranche → konkrete ETF-Positionen.
// etfs: { welt, schweiz, gold, themen: [..] }, chShare in %, parkIdeen bool
export function trancheItems(tr, etfs, chShare, parkIdeen, basisMix) {
  const items = [];
  if (Array.isArray(basisMix) && basisMix.length && tr.bausteine.basis > 0.5) {
    const wsum = basisMix.reduce((s, m) => s + (Number(m.weight) || 0), 0) || 1;
    for (const m of basisMix) {
      const chf = tr.bausteine.basis * (Number(m.weight) || 0) / wsum;
      const key = m.key || m.etfKey;
      if (chf > 0.5 && key) items.push({ baustein: 'basis', etfKey: key, chf: round2(chf) });
    }
  } else {
  const eq = tr.bausteine.basis + tr.bausteine.ideen;
  const chTarget = eq * chShare / 100; // Schweiz-Anteil an allen Aktien
  const ch = Math.min(chTarget, tr.bausteine.basis);
  const welt = tr.bausteine.basis - ch;
  if (welt > 0.5) items.push({ baustein: 'basis', etfKey: etfs.welt.key, chf: round2(welt) });
  if (ch > 0.5) items.push({ baustein: 'basis', etfKey: etfs.schweiz.key, chf: round2(ch) });
  }
  if (tr.bausteine.ideen > 0.5) {
    const themen = (etfs.themen || []).filter(t => t.aktiv && t.kriterienOk);
    if (parkIdeen || !themen.length) items.push({ baustein: 'ideen', etfKey: etfs.welt.key, chf: round2(tr.bausteine.ideen), geparkt: true });
    else for (const t of themen) items.push({ baustein: 'ideen', etfKey: t.key, chf: round2(tr.bausteine.ideen / themen.length), thema: t.thema });
  }
  if (tr.bausteine.gold > 0.5) items.push({ baustein: 'gold', etfKey: etfs.gold.key, chf: round2(tr.bausteine.gold) });
  return items;
}

export function approxStueck(chf, kurs, rate) {
  if (!kurs || !rate) return null;
  return Math.floor(chf / (kurs * rate));
}

export function drawdown(high, current) {
  if (!(high > 0) || !(current > 0)) return null;
  return (current / high - 1) * 100;
}
