// Öffentliche Kursdatei (kurse.json) auf Positionen anwenden.
// Persönliche Depots bleiben im Browser. Manuelle Kurse haben Vorrang.

export function indexQuotes(kurse) {
  const out = { byIsin: new Map(), byTicker: new Map(), stand: kurse?.stand || kurse?.asOf || null, quelle: kurse?.quelle || null, fx: kurse?.fx || {} };
  if (!kurse) return out;
  const list = kurse.quotes || kurse.items || [];
  const push = (q) => {
    if (!q) return;
    if (q.isin) out.byIsin.set(String(q.isin).toUpperCase(), q);
    if (q.ticker) out.byTicker.set(String(q.ticker).toUpperCase(), q);
    if (q.yahooTicker) out.byTicker.set(String(q.yahooTicker).toUpperCase(), q);
  };
  if (Array.isArray(list)) list.forEach(push);
  else if (list && typeof list === 'object') Object.values(list).forEach(push);
  if (kurse.byIsin) for (const [k, v] of Object.entries(kurse.byIsin)) out.byIsin.set(String(k).toUpperCase(), v);
  if (kurse.byTicker) for (const [k, v] of Object.entries(kurse.byTicker)) out.byTicker.set(String(k).toUpperCase(), v);
  return out;
}

export function matchQuote(index, p) {
  const isin = (p.isin || '').toUpperCase();
  const tick = (p.ticker || '').toUpperCase();
  return (isin && index.byIsin.get(isin)) || (tick && index.byTicker.get(tick)) || (tick && index.byTicker.get(tick + '.SW')) || null;
}

/** Apply dated public quotes onto positions that are not manually overridden. */
export function applyKurseToState(state, kurse) {
  const idx = indexQuotes(kurse);
  let applied = 0, skippedFx = 0;
  if (!kurse) return { applied: 0, stand: null };
  for (const p of state.positions || []) {
    if (p.kursManuell) continue;
    const q = matchQuote(idx, p);
    const price = q && (q.price ?? q.kurs ?? q.close);
    if (price == null) continue;
    const qCcy = (q.currency || q.waehrung || p.waehrung || 'CHF').toUpperCase();
    const pCcy = (p.waehrung || 'CHF').toUpperCase();
    let kurs = Number(price);
    if (qCcy !== pCcy) {
      // Only convert when the feed ships an explicit FX pair; otherwise skip (do not invent).
      const fx = convertFx(idx.fx, qCcy, pCcy);
      if (fx == null) { skippedFx++; continue; }
      kurs = kurs * fx;
    }
    if (!Number.isFinite(kurs)) continue;
    p.kurs = kurs;
    p.kursDatum = q.date || q.stand || idx.stand;
    p.kursQuelle = kurse.quelle || 'kurse.json';
    applied++;
  }
  return { applied, skippedFx, stand: idx.stand, quelle: idx.quelle };
}

function convertFx(fx, from, to) {
  if (!fx || from === to) return from === to ? 1 : null;
  // fx rates as "CHF per 1 unit" like the app, or pairs USDCHF.
  if (to === 'CHF' && fx[from] != null) return Number(fx[from]);
  if (fx[from + to] != null) return Number(fx[from + to]);
  if (fx[from + '/' + to] != null) return Number(fx[from + '/' + to]);
  return null;
}

export function stampLabel(kurse) {
  if (!kurse) return null;
  return { stand: kurse.stand || kurse.asOf || null, quelle: kurse.quelle || 'kurse.json' };
}
