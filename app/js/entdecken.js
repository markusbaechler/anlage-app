// Entdecken: reines Daten-/Hilfsmodul (ohne DOM), testbar mit Node.
import * as C from './calc.js';

export const DEFENCE_RULE = 'Rüstung direkt: bewusst nicht.';
export const DEFENCE_TICKERS = new Set(['BWXT', 'TDY', '5631', '5631.T']);
export const THEME_COLORS = {
  energie: '#d9772c', gesundheit: '#c45b6c', quantencomputing: '#6b5ea7',
  nahrung: '#6a8f3a', wasser: '#2a7aa8', robotik: '#1f6b5c',
  qualitaet: '#8a6a2a', stromnetze: '#c4622a', amr: '#4a6e5c',
  alterung: '#7a5a7d', kupfer: '#b87333',
};
export const SCORE_ORDER = ['bewertung', 'qualitaet', 'wachstum', 'bilanz', 'momentum', 'analysten', 'hypeScore'];
export const SCORE_LABELS = {
  bewertung: 'Bewertung', qualitaet: 'Qualität', wachstum: 'Wachstum',
  bilanz: 'Bilanz', momentum: 'Momentum', analysten: 'Analysten', hypeScore: 'Wenig Hype',
};

export function defaultWeights() {
  return { bewertung: 25, qualitaet: 20, wachstum: 15, bilanz: 10, momentum: 10, analysten: 10, hypeScore: 10 };
}

export function normalize(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Entdecken-JSON ist kein Objekt.');
  const themes = obj.themes || obj.themen || [];
  if (!themes.length) throw new Error('Weder themes noch themen vorhanden.');
  return {
    ...obj,
    asOf: obj.asOf || obj.stand || null,
    themes,
    scoringMethod: obj.scoringMethod || { weights: defaultWeights() },
    overall: obj.overall || { overvalued: [], undervalued: [] },
    sources: obj.sources || {},
  };
}

export function findTheme(data, id) {
  return (data?.themes || []).find(t => t.id === id) || null;
}

export function findStock(theme, symbol) {
  if (!theme || !symbol) return null;
  const s = String(symbol).toUpperCase();
  const all = allStocks(theme);
  return all.find(x =>
    (x.yahooSymbol || '').toUpperCase() === s ||
    (x.ticker || '').toUpperCase() === s ||
    String(x.rank) === String(symbol)
  ) || null;
}

export function allStocks(theme) {
  const out = [], seen = new Set();
  for (const key of ['stocks', 'furtherCandidates', 'excluded']) {
    for (const s of theme?.[key] || []) {
      const k = (s.yahooSymbol || s.ticker || '').toUpperCase();
      if (!k || seen.has(k)) continue;
      seen.add(k); out.push({ ...s, _bucket: key });
    }
  }
  return out;
}

export function stockKey(themeId, st) {
  return `entdecken/${themeId}/${st.yahooSymbol || st.ticker}`;
}

export function stockHref(themeId, st) {
  const sym = encodeURIComponent(st.yahooSymbol || st.ticker || '');
  return `#entdecken/${themeId}/${sym}`;
}

export function isDefenceExposure(st) {
  if (!st) return false;
  const tick = (st.yahooSymbol || st.ticker || '').toUpperCase();
  const short = (st.ticker || '').toUpperCase();
  if (DEFENCE_TICKERS.has(tick) || DEFENCE_TICKERS.has(short)) return true;
  return (st.flags || []).some(f => /rüstung|ruestung|verteidigung|defence|defense|navy|waffen/i.test(f));
}

export function defenceNote(st) {
  const flag = (st.flags || []).find(f => /rüstung|ruestung|verteidigung|defence|defense|navy/i.test(f));
  return flag || 'Dokumentierte Rüstungs- oder Verteidigungsnähe in der Recherche.';
}

export function inferCategory(st, top3 = []) {
  const fromTop = (top3 || []).find(t =>
    (t.yahooSymbol || t.ticker) === (st.yahooSymbol || st.ticker) || t.ticker === st.ticker
  );
  if (fromTop?.category) return fromTop.category;
  const usd = Number(st.marketCap?.v);
  const nd = st.fundamentals?.netDebtEbitda?.v;
  const om = st.fundamentals?.operatingMargin?.v;
  const profitable = om != null && Number(om) > 0;
  if (usd >= 3 && profitable && (nd == null || Number(nd) < 3)) return 'Kernposition';
  return 'Wette';
}

export function isUngeprueft(node, flags = []) {
  if (flags.some(f => /ungeprüft/i.test(f))) {
    // only mark a metric ungeprüft if the flag mentions it, or the node itself says so
  }
  if (!node || typeof node !== 'object') return false;
  if (node.status && /ungeprüft|nicht verfügbar|unplausibel/i.test(node.status)) return true;
  if (node.note && /ungeprüft|unplausibel/i.test(node.note)) return true;
  if (node.basis && /ungeprüft|umgerechnet/i.test(node.basis)) return true;
  return false;
}

export function flagsForStock(st) {
  return (st.flags || []).map(f => ({
    text: f,
    ungeprueft: /ungeprüft/i.test(f),
    defence: /rüstung|ruestung|verteidigung|defence|defense|navy/i.test(f),
  }));
}

export const SHORT_SOURCES = {
  Y_QS: 'Yahoo quoteSummary',
  Y_TS: 'Yahoo Zeitreihe',
  Y_CH: 'Yahoo Kurshistorie',
  Y_ET: 'Yahoo earningsTrend',
  Y_AN: 'Yahoo Analysten',
  FX: 'Yahoo Devisen',
  CALC: 'eigene Rechnung',
  ISIN: 'ISIN-Check',
};

export function sourceLabel(src, sources, { short = false } = {}) {
  if (!src) return null;
  const row = sources?.[src];
  const name = short ? (SHORT_SOURCES[src] || src) : (row?.name || src);
  if (!row && !SHORT_SOURCES[src]) return src;
  return { name, asOf: row?.asOf, code: src };
}

export function metric(node) {
  if (node == null) return null;
  if (typeof node === 'number') return { v: node };
  return node;
}

export function fmtMetric(node, kind, fmtNum = C.fmtNum, fmtPct = C.fmtPct) {
  const m = metric(node);
  if (!m || m.v == null || !Number.isFinite(Number(m.v))) return '–';
  const v = Number(m.v);
  if (kind === 'pct' || m.unit === '%' || (m.unit || '').includes('%')) return fmtPct(v, Math.abs(v) < 10 ? 1 : 0);
  if (kind === 'mult' || kind === 'pe') return fmtNum(v, Math.abs(v) < 10 ? 1 : 1);
  return fmtNum(v, 1);
}

export function scoreTotal(scores, weights) {
  const w = weights || defaultWeights();
  let s = 0, tw = 0;
  for (const k of SCORE_ORDER) {
    if (scores?.[k] == null) continue;
    s += Number(scores[k]) * (w[k] || 0);
    tw += (w[k] || 0);
  }
  return tw ? s / tw : null;
}

export function sortRows(rows, key, dir = 'desc') {
  const mul = dir === 'asc' ? 1 : -1;
  return (rows || []).slice().sort((a, b) => {
    const va = a[key], vb = b[key];
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'string' && typeof vb === 'string') return mul * va.localeCompare(vb, 'de-CH');
    return mul * (Number(va) - Number(vb));
  });
}

export function isEuropeUnderweight(st) {
  const r = (st.region || '') + ' ' + (st.country || '');
  return /europa|europe|united kingdom|grossbritannien|deutschland|france|frankreich|niederlande|italy|italien|spanien|sweden|schweden/i.test(r)
    && !/schweiz|switzerland/i.test(r);
}

/** Map an Entdecken-Titel auf das Idea-Shape, das Advocatus und das Journal erwarten. */
export function asIdea(st, theme) {
  const f = st.fundamentals || {};
  const a = st.analysts || {};
  const metrics = [];
  const add = (name, node, unit) => {
    if (!node || node.v == null) return;
    metrics.push({
      name, value: unit === '%' ? `${node.v} %` : String(node.v),
      source: node.src || 'Entdecken-JSON', date: node.date,
    });
  };
  add('KGV (trailing)', f.peTrailing);
  add('KGV (forward)', f.peForward);
  add('EV/EBITDA', f.evEbitda);
  add('Operative Marge (TTM)', f.operatingMargin, '%');
  add('Nettoverschuldung/EBITDA', f.netDebtEbitda);
  add('Kurs vs. 52-Wochen-Hoch', f.vsHigh52w, '%');
  add('Kursentwicklung 1 Jahr', f.perf1y, '%');
  add('Analystenabdeckung (Anzahl)', a.nAnalysts);
  const reasons = [];
  if (theme) {
    const ov = (theme.overvalued || []).find(x => x.yahooSymbol === st.yahooSymbol || x.ticker === st.ticker);
    const un = (theme.undervalued || []).find(x => x.yahooSymbol === st.yahooSymbol || x.ticker === st.ticker);
    if (ov?.reasoning) reasons.push(ov.reasoning);
    if (un?.reasoning) reasons.push(un.reasoning);
  }
  const top = (theme?.top3 || []).find(x => x.yahooSymbol === st.yahooSymbol || x.ticker === st.ticker);
  const flags = (st.flags || []).filter(x => !/rüstung|defence|defense/i.test(x));
  const counter = [
    ...reasons,
    ...flags,
    isDefenceExposure(st) ? (DEFENCE_RULE + ' ' + defenceNote(st)) : '',
  ].filter(Boolean).join(' ');
  return {
    name: st.name,
    kurzname: st.name,
    ticker: st.ticker || st.yahooSymbol,
    yahooTicker: st.yahooSymbol,
    isin: st.isin,
    category: inferCategory(st, theme?.top3),
    counterThesis: counter || 'Keine gesonderte Gegenthese in der Entdecken-Datei — prüfe Bewertung, Verschuldung und Konzentration selbst.',
    metrics,
    thema: theme?.name,
    reasoning: top?.reasoning || null,
  };
}

export function defenceInTheme(theme) {
  return allStocks(theme).filter(isDefenceExposure);
}

export function overallLists(data) {
  const o = data?.overall || {};
  return {
    overvalued: o.overvalued || [],
    undervalued: o.undervalued || [],
    method: o.method || data?.scoringMethod?.mispricingIndex || '',
  };
}

export function weightsOf(data) {
  return { ...defaultWeights(), ...(data?.scoringMethod?.weights || {}) };
}

export function counts(data) {
  const themes = data?.themes || [];
  let stocks = 0;
  for (const t of themes) stocks += (t.stocks || []).length;
  return { themes: themes.length, stocks };
}
