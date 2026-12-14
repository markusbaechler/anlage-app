// Depot-Analyse: wertet einen gelesenen Saxo-Bericht gegen den Plan der App aus.
// Reine Funktionen (kein DOM), im Node-Test mit frei erfundenen Testdaten geprüft.
// Grundsatz: Jede Zahl stammt aus dem Bericht oder aus einer datierten Datendatei der App; Schätzungen sind markiert.

export const BAUSTEINE = ['basis', 'ideen', 'liq', 'gold'];
export const REGION_LABEL = {
  usa: 'USA', schweiz: 'Schweiz', europaExCh: 'Europa ohne Schweiz', japan: 'Japan', em: 'Schwellenländer und Asien',
  uebrigeDM: 'Übrige Industrieländer (z. B. Kanada)', rest: 'Nicht aufgeteilt', gold: 'Gold', unbekannt: 'Ohne Aufschlüsselung',
};
// Länder (Factsheet) -> Analyse-Region
const COUNTRY_REGION = {
  usa: 'usa', schweiz: 'schweiz', japan: 'japan', vereinigtesKoenigreich: 'europaExCh', frankreich: 'europaExCh', deutschland: 'europaExCh',
  niederlande: 'europaExCh', schweden: 'europaExCh', italien: 'europaExCh', spanien: 'europaExCh', daenemark: 'europaExCh', europaExCh: 'europaExCh',
  kanada: 'uebrigeDM', australien: 'uebrigeDM', taiwan: 'em', china: 'em', korea: 'em', indien: 'em', em: 'em',
  uebrigeDM: 'rest', uebrige: 'rest', rest: 'rest',
};
// Analyse-Region -> Block des Fundament-Genius (usa, europaRest, schweiz, japan, em)
export const REGION_BLOCK = { usa: 'usa', schweiz: 'schweiz', europaExCh: 'europaRest', uebrigeDM: 'europaRest', japan: 'japan', em: 'em' };
export const BLOCKS = [
  { block: 'usa', pref: 'usa', label: 'USA' },
  { block: 'europaRest', pref: 'europa', label: 'Europa und übrige Industrieländer' },
  { block: 'schweiz', pref: 'schweiz', label: 'Schweiz' },
  { block: 'japan', pref: 'japan', label: 'Japan' },
  { block: 'em', pref: 'em', label: 'Schwellenländer / Asien' },
];

const up = s => String(s || '').trim().toUpperCase();
const sum = a => a.reduce((s, x) => s + (Number(x) || 0), 0);
const r2 = n => Math.round(n * 100) / 100;
const pct = (a, b) => b > 0 ? a / b * 100 : null;

// ---------- Einordnung der Positionen ----------
const UNI_BAUSTEIN = {
  welt: 'basis', 'welt-acwi': 'basis', usa: 'basis', europa: 'basis', schweiz: 'basis', 'schweiz-large': 'basis', 'schweiz-mid': 'basis', japan: 'basis', em: 'basis', rohstoffe: 'basis',
  gold: 'gold', obligationen: 'obligationen', qualitaet: 'ideen', minvol: 'ideen', gesundheit: 'ideen', technologie: 'ideen', infrastruktur: 'ideen',
};
export function classifyPosition(p, ctx = {}) {
  const isin = up(p.isin);
  const app = (ctx.appEtfs || []).find(e => up(e.isin) === isin);
  if (app) {
    const b = app.rolle === 'gold' ? 'gold' : app.rolle === 'thema' ? 'ideen' : 'basis';
    return { baustein: b, quelle: 'ETF-Vorschläge der App', ter: app.ter ?? null, terQuelle: app.quelle || null, name: app.name, sixCcy: app.whg };
  }
  const da = ctx.daData?.etfs?.[isin];
  if (da) return { baustein: da.baustein || 'basis', quelle: 'Datei Depot-Analyse (' + (ctx.daData.stand || '') + ')', ter: da.ter ?? null, terQuelle: da.terQuelle || null, name: da.name, sixCcy: da.sixCcy, index: da.index };
  const uni = (ctx.universum || []).find(e => up(e.isin) === isin);
  if (uni) return { baustein: UNI_BAUSTEIN[uni.baustein] || 'basis', quelle: 'ETF-Universum der App', ter: uni.ter ?? null, terQuelle: 'justETF via ETF-Universum', name: uni.name, sixCcy: uni.sixCcy, index: uni.index, uniBaustein: uni.baustein };
  const nameGold = /gold/i.test(p.name || '');
  const isEtf = /ETF|ETC|ETN|Fonds|Fund/i.test((p.gruppe || '') + ' ' + (p.name || ''));
  return { baustein: nameGold ? 'gold' : isEtf ? 'basis' : 'ideen', quelle: 'Annahme (nicht in den Datendateien)', ter: null, annahme: true };
}

// ---------- Look-through je Position ----------
export function lookThroughPosition(p, cls, ctx = {}) {
  const isin = up(p.isin);
  if (cls.baustein === 'gold') return { art: 'gold', regionen: { gold: 100 }, hinweis: 'Gold: keine Aktienregion.' };
  if (cls.baustein === 'obligationen') return { art: 'obligationen', regionen: { unbekannt: 100 }, hinweis: 'Obligationen: nicht Teil der Aktienregionen.' };
  const da = ctx.daData?.etfs?.[isin];
  if (da?.laender) {
    const reg = {};
    for (const [k, v] of Object.entries(da.laender)) { const r = COUNTRY_REGION[k] || 'rest'; reg[r] = (reg[r] || 0) + v; }
    if (da.laenderRest) reg.rest = (reg.rest || 0) + da.laenderRest;
    return { art: 'schaetzung', regionen: reg, quelle: da.laenderQuelle, url: da.url, stand: da.laenderStand, hinweis: da.laenderHinweis || null, europaMoeglich: da.laenderRest || 0 };
  }
  const lc = ctx.lookCatalog;
  const e = lc?.etfs?.[isin]; const idx = e && lc.indizes?.[e.index];
  if (idx?.regionen) {
    const reg = {};
    for (const [k, v] of Object.entries(idx.regionen)) { const r = COUNTRY_REGION[k] || 'rest'; reg[r] = (reg[r] || 0) + v; }
    return { art: 'index-naeherung', regionen: reg, quelle: idx.quelle, url: idx.url, stand: idx.stand, hinweis: e.hinweis || null, europaMoeglich: idx.regionen.uebrigeDM || 0 };
  }
  if (isin.startsWith('CH') && (lc?.ohneFactsheet?.[isin] || /SPI|SMI|Schweiz|Swiss|\(CH\)/i.test(p.name || ''))) return { art: 'definition', regionen: { schweiz: 100 }, hinweis: (lc?.ohneFactsheet?.[isin]) || 'Schweizer Aktien-ETF: Region Schweiz.' };
  const ub = cls.uniBaustein;
  const byIndex = { usa: 'usa', japan: 'japan', em: 'em', schweiz: 'schweiz', 'schweiz-large': 'schweiz', 'schweiz-mid': 'schweiz' }[ub];
  if (byIndex) return { art: 'definition', regionen: { [byIndex]: 100 }, hinweis: 'Region laut Index des ETF (' + (cls.index || ub) + ').' };
  return { art: 'unbekannt', regionen: { unbekannt: 100 }, hinweis: 'Keine geprüfte Aufschlüsselung in den Datendateien.' };
}

// ---------- Hauptanalyse ----------
// ctx: { targets, limits, prefs, mixWeights, recommended, appEtfs, universum, lookCatalog, daData, plan, defence(ticker,name), viewLabel(v) }
export function analyseReport(rep, ctx = {}) {
  const ks = rep.kontostand || {};
  const end = ks.end || {};
  const positions = (rep.positionen || []).map(p => {
    const cls = classifyPosition(p, ctx);
    const lt = lookThroughPosition(p, cls, ctx);
    const def = ctx.defence ? ctx.defence(p.ticker, p.name) : null;
    return { ...p, cls, lt, defence: def };
  });
  const invested = positions.length ? sum(positions.map(p => p.wert)) : (end.positionen || 0);
  const kontowert = end.kontowert ?? r2(invested + (end.cash || 0));
  const cash = end.cash ?? null;
  const overview = {
    kontowert, cash, invested: r2(invested), cashPct: pct(cash || 0, kontowert), investedPct: pct(invested, kontowert),
    gvPositionen: rep.positionenTotal?.gv ?? r2(sum(positions.map(p => p.gv))), gvKonto: ks.gv ?? null, einlagen: ks.uebertragungen ?? null,
    kosten: ks.kosten ?? null, einnahmen: ks.einnahmen ?? null, stichtag: rep.stichtag, generiert: rep.generiert, zeitraum: rep.zeitraum, waehrung: rep.waehrung || 'CHF',
  };

  // Bausteine
  const by = { basis: 0, ideen: 0, liq: Math.max(0, cash || 0), gold: 0, obligationen: 0 };
  for (const p of positions) by[p.cls.baustein] = (by[p.cls.baustein] || 0) + (p.wert || 0);
  const T = ctx.targets || {};
  const total = kontowert || 0;
  // v15: Liquidität bleibt draussen. Anteile vom investierten Kapital; Ziele ohne Liquidität umgerechnet (Ziel ÷ (100 − Liquiditätsziel)).
  const liqT = Number(T.liq?.target) || 0; const fz = liqT < 100 ? 100 / (100 - liqT) : 1;
  const sc = n => n == null ? n : Math.round(n * fz * 10) / 10;
  const bausteine = ['basis', 'ideen', 'gold'].map(b => {
    const v = by[b] || 0; const pc = pct(v, invested) ?? 0; const t = T[b] || {};
    const target = sc(t.target), min = sc(t.min), max = sc(t.max);
    return { b, chf: r2(v), pct: pc, target, min, max, targetGesamt: t.target, minGesamt: t.min, maxGesamt: t.max, inBand: min != null ? pc >= min - 1e-9 && pc <= max + 1e-9 : null };
  });
  const bausteineBasis = { liqTarget: liqT, faktor: fz, invested: r2(invested) };

  // Regionen (nur Aktien: Basisplan + Eigene Ideen)
  const reg = {}; let equity = 0; let covered = 0;
  const sources = new Map();
  for (const p of positions) {
    if (!['basis', 'ideen'].includes(p.cls.baustein) || !(p.wert > 0)) continue;
    equity += p.wert;
    if (p.lt.art !== 'unbekannt') covered += p.wert;
    for (const [k, v] of Object.entries(p.lt.regionen)) reg[k] = (reg[k] || 0) + p.wert * v / 100;
    if (p.lt.quelle) sources.set(p.lt.quelle, { quelle: p.lt.quelle, url: p.lt.url, stand: p.lt.stand, art: p.lt.art, titel: p.ticker || p.name });
  }
  const regionen = Object.entries(reg).map(([k, chf]) => ({ key: k, label: REGION_LABEL[k] || k, chf: r2(chf), pct: pct(chf, equity) ?? 0 })).sort((a, b) => b.chf - a.chf);
  const regPct = k => (regionen.find(r => r.key === k)?.pct) || 0;
  const regChf = k => (regionen.find(r => r.key === k)?.chf) || 0;
  // Europa ohne Schweiz: sicher erkannt (min) und höchstens (inkl. nicht aufgeteilter Rest)
  let euMaxChf = regChf('europaExCh');
  for (const p of positions) if (['basis', 'ideen'].includes(p.cls.baustein) && p.lt.europaMoeglich) euMaxChf += (p.wert || 0) * p.lt.europaMoeglich / 100;
  const europa = { minChf: regChf('europaExCh'), minPct: regPct('europaExCh'), maxChf: r2(euMaxChf), maxPct: pct(euMaxChf, equity) ?? 0 };
  const prefs = ctx.prefs || {};
  const mw = ctx.mixWeights || null;
  const vsTarget = BLOCKS.map(d => {
    const ist = Object.entries(REGION_BLOCK).filter(([, b]) => b === d.block).reduce((s, [k]) => s + regPct(k), 0);
    return { ...d, ist, ziel: mw && mw[d.block] != null ? Number(mw[d.block]) : null, einstellung: prefs.regionen ? prefs.regionen[d.pref] : null };
  });
  const regionsOut = { equity: r2(equity), coveragePct: pct(covered, equity) ?? 0, items: regionen, europa, vsTarget, sources: [...sources.values()], restPct: regPct('rest') };

  // Kosten
  const bu = rep.buchungen || [];
  const bsum = arts => -sum(bu.filter(b => arts.includes(b.art)).map(b => b.gesamt));
  const trades = (rep.transaktionen || []).filter(t => (t.art === 'kauf' || t.art === 'verkauf') && t.betrag != null);
  const gross = t => Math.abs((t.betrag || 0) - (t.kosten || 0));
  const volumen = r2(sum(trades.map(gross)));
  const kommission = r2(bsum(['kommission'])); const stempelInland = r2(bsum(['stempelInland'])); const stempelAusland = r2(bsum(['stempelAusland', 'stempel']));
  const andereGeb = r2(bsum(['gebuehr', 'fx']));
  const gebucht = r2(kommission + stempelInland + stempelAusland + andereGeb) || r2(-sum(trades.map(t => t.kosten)));
  const acc = rep.waehrung || 'CHF';
  const fxSaxo = ctx.daData?.saxoFx || null;
  const fxTrades = trades.filter(t => t.ccy && t.ccy !== acc).map(t => {
    const g = gross(t);
    const extra = t.gesamtkosten != null && t.kosten != null ? r2(Math.abs(t.gesamtkosten) - Math.abs(t.kosten)) : null;
    const posFx = positions.find(p => p.ccy === t.ccy && p.fx)?.fx ?? null;
    const sameDay = rep.stichtag && t.datum === rep.stichtag;
    const vsPos = posFx && t.fx ? (t.fx / posFx - 1) * 100 : null;
    const mid = fxSaxo && t.fx ? t.fx / (1 + (t.art === 'verkauf' ? -1 : 1) * fxSaxo.pct / 100) : null;
    return { datum: t.datum, instrument: t.instrument, ccy: t.ccy, fx: t.fx, gross: r2(g), extra, extraPct: extra != null && g > 0 ? extra / g * 100 : null, posFx, posFxDatum: rep.stichtag, vsPosPct: vsPos, vsPosAussagekraeftig: !!(sameDay && vsPos > 0), mid };
  });
  const fxKosten = r2(sum(fxTrades.map(f => f.extra)));
  const fxVol = sum(fxTrades.map(f => f.gross));
  const costs = {
    kommission, stempelInland, stempelAusland, andere: andereGeb, gebucht, volumen, pct: pct(gebucht, volumen),
    gesamtkostenBericht: rep.transaktionenTotal?.gesamtkosten != null ? Math.abs(rep.transaktionenTotal.gesamtkosten) : null,
    fxKosten: fxTrades.length ? fxKosten : null, fxPct: fxTrades.length ? pct(fxKosten, fxVol) : null, fxTrades, fxSaxo,
    trades: trades.map(t => ({ datum: t.datum, id: t.id, instrument: t.instrument, art: t.art, ccy: t.ccy, menge: t.menge, kurs: t.kurs, fx: t.fx, gross: r2(gross(t)), kosten: t.kosten != null ? Math.abs(t.kosten) : null, gesamtkosten: t.gesamtkosten != null ? Math.abs(t.gesamtkosten) : null, pct: t.kosten != null ? pct(Math.abs(t.kosten), gross(t)) : null })),
  };

  // Aufbau
  const kaufVol = sum(trades.filter(t => t.art === 'kauf').map(gross)); const verkaufVol = sum(trades.filter(t => t.art === 'verkauf').map(gross));
  const investiertNetto = trades.length ? r2(kaufVol - verkaufVol) : null;
  const pl = ctx.plan || null;
  const aufbau = {
    investiertNetto, marktwert: r2(invested), plan: pl ? { active: pl.active, planned: pl.planned, done: pl.done, next: pl.next ? { nr: pl.next.nr, datum: pl.next.datum, chf: pl.next.chf, offen: pl.next.offen } : null, overdue: !!pl.overdue } : null,
    anteilVomPlan: pl && pl.planned > 0 && investiertNetto != null ? investiertNetto / pl.planned * 100 : null,
  };

  // Vergleich mit den Vorschlägen der App
  const recIsins = new Set((ctx.recommended || []).map(e => up(e.isin)));
  const vergleich = positions.filter(p => p.isin && !recIsins.has(up(p.isin)) && p.cls.baustein !== 'liq').map(p => {
    const sameRole = (ctx.recommended || []).filter(e => p.cls.baustein === 'gold' ? e.rolle === 'gold' : (e.rolle !== 'gold' && e.rolle !== 'thema'));
    return { pos: { name: p.name, ticker: p.ticker, isin: p.isin, ccy: p.ccy }, ter: p.cls.ter, terQuelle: p.cls.terQuelle, index: p.cls.index || ctx.daData?.etfs?.[up(p.isin)]?.index || null, sixCcy: p.cls.sixCcy || p.ccy, info: ctx.daData?.etfs?.[up(p.isin)] || null, alternativen: sameRole };
  });

  // Hinweise (höchstens das Wichtigste, in Klartext)
  const flags = [];
  const L = ctx.limits || {};
  const planActive = !!pl?.active;
  const vl = v => (ctx.viewLabel ? ctx.viewLabel(v) : v);
  for (const d of BLOCKS) {
    if (prefs.regionen?.[d.pref] !== 'raus') continue;
    if (d.block === 'europaRest') {
      if (europa.minChf > 0 || europa.maxChf > 0) flags.push({ level: 'rot', id: 'raus-europa', titel: 'Europa steckt drin, obwohl du «raus» gewählt hast', text: 'Über deine ETF stecken ' + (europa.minChf > 0 ? 'mindestens ' : 'bis zu ') + fmtP(europa.minChf > 0 ? europa.minPct : europa.maxPct) + ' deiner Aktien in Europa ohne Schweiz' + (europa.maxPct > europa.minPct + 0.05 ? ', möglicherweise bis ' + fmtP(europa.maxPct) : '') + '. Schätzung aus Factsheet-Daten.', schaetzung: true });
    } else {
      const v = vsTarget.find(x => x.block === d.block);
      if (v && v.ist > 0.05) flags.push({ level: 'rot', id: 'raus-' + d.pref, titel: d.label + ' steckt drin, obwohl du «raus» gewählt hast', text: 'Etwa ' + fmtP(v.ist) + ' deiner Aktien liegen in ' + d.label + '. Schätzung aus Factsheet-Daten.', schaetzung: true });
    }
  }
  const ch = regPct('schweiz');
  if (equity > 0 && L.chMax != null && ch > L.chMax + 1e-9) flags.push({ level: planActive ? 'info' : 'gelb', id: 'schweiz-hoch', titel: 'Viel Schweiz', text: 'Die Schweiz macht ' + fmtP(ch) + ' deiner Aktien aus. Dein Ziel sind ' + L.chShare + ' %, taktisch höchstens ' + L.chMax + ' %.' + (planActive ? ' Der Aufbau läuft noch; die nächsten Tranchen verschieben das.' : '') });
  else if (equity > 0 && L.chMin != null && ch < L.chMin - 1e-9) flags.push({ level: planActive ? 'info' : 'gelb', id: 'schweiz-tief', titel: 'Wenig Schweiz', text: 'Die Schweiz macht ' + fmtP(ch) + ' deiner Aktien aus. Dein Ziel sind ' + L.chShare + ' % (mindestens ' + L.chMin + ' %).' });
  // v15: kein Cash-Hinweis (Liquidität bleibt in der Analyse vorerst draussen)
  if (by.obligationen > 0) flags.push({ level: 'gelb', id: 'obligationen', titel: 'Obligationen im Depot', text: 'Dein Konzept sieht keine Obligationen vor.' });
  for (const p of positions) if (p.defence) flags.push({ level: 'gelb', id: 'ruestung-' + (p.ticker || p.isin), titel: 'Rüstung direkt: bewusst nicht', text: (p.name || p.ticker) + ': ' + p.defence, ruestung: true });
  const etfBewertung = bewerteEtfs(positions, ctx, { chPct: ch, equity });
  for (const e of etfBewertung) if (e.urteil === 'nein') flags.push({ level: 'gelb', id: 'etf-nein-' + (e.ticker || e.isin), titel: (e.ticker || e.name) + ' ' + e.urteilText, text: e.gruende[0] || '' });
  const titel = titelLookThrough(positions, ctx, invested);
  if (titel.ueberLimit.length) {
    const u = titel.ueberLimit; const via = [...new Set(u.flatMap(t => t.quellen.map(q => q.ticker)))];
    flags.push({ level: 'info', id: 'titel-gross', titel: (u.length === 1 ? u[0].name + ' liegt' : u.length + ' Einzeltitel liegen') + ' über ' + titel.limit + ' % deines investierten Kapitals', text: u.map(t => t.name + ' ' + fP(t.pct, 1)).join(', ') + ' (über ' + via.join(', ') + '). Deine Kernposition-Limite von ' + titel.limit + ' % gilt in der App für direkt gehaltene Einzeltitel; über ETF ist das nur ein Hinweis.' + (u.some(t => t.ruestung) ? ' Titel mit Rüstungsbezug: nur Information, keine Kaufempfehlung.' : ''), schaetzung: true });
  }
  const bad = (rep.checks || []).filter(c => !c.ok);
  if (bad.length || (rep.warnungen || []).length) flags.push({ level: 'gelb', id: 'abgleich', titel: 'Bericht nicht ganz abgeglichen', text: bad.length ? bad.length + ' Kontrollsumme' + (bad.length > 1 ? 'n stimmen' : ' stimmt') + ' nicht. Details unten.' : (rep.warnungen || [])[0] });
  const unknown = positions.filter(p => p.lt.art === 'unbekannt' && ['basis', 'ideen'].includes(p.cls.baustein));
  if (unknown.length) flags.push({ level: 'info', id: 'unbekannt', titel: unknown.length + ' Position' + (unknown.length > 1 ? 'en' : '') + ' ohne Aufschlüsselung', text: unknown.map(p => p.ticker || p.name).join(', ') + ': Regionen nicht in den Datendateien, deshalb «ohne Aufschlüsselung».' });
  const rank = { rot: 0, gelb: 1, info: 2 };
  flags.sort((a, b) => rank[a.level] - rank[b.level]);

  return { overview, positions, bausteine, bausteineBasis, by, regions: regionsOut, costs, aufbau, vergleich, flags, etfBewertung, titel };
}
function fmtN(n, d = 0) { if (n == null || !isFinite(n)) return '–'; const neg = n < 0; const [i, f] = Math.abs(n).toFixed(d).split('.'); return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, "'") + (f ? '.' + f : ''); }
function fmtP(n) { return n == null ? '–' : fmtN(n, n < 10 ? 1 : 0) + ' %'; }

// ---------- v15: ETF-Bewertung und grösste Positionen (Look-through Einzeltitel) ----------
const RANK = { ok: 0, info: 0, teilweise: 1, nein: 2 };
const worse = (a, b) => (RANK[b] > RANK[a] ? b : a);
const fP = (n, d) => fmtN(n, d == null ? (Math.abs(n) < 10 ? 1 : 0) : d) + ' %';
const chfMio = n => n >= 1000 ? 'CHF ' + fmtN(n / 1000, 1) + ' Mrd.' : 'CHF ' + fmtN(n, 0) + ' Mio.';
const NON_REGION = new Set(['rest', 'unbekannt', 'gold']);
export const URTEIL = { gut: 'passt gut zu deinem Plan', teilweise: 'passt teilweise zu deinem Plan', nein: 'passt nicht zu deinem Plan', offen: 'nicht bewertbar' };
export function isEtfPosition(p, ctx = {}) {
  const isin = up(p.isin);
  if (ctx.daData?.bewertung?.etfs?.[isin] || ctx.daData?.etfs?.[isin]) return true;
  if ((ctx.appEtfs || []).some(e => up(e.isin) === isin) || (ctx.universum || []).some(e => up(e.isin) === isin)) return true;
  return /\bETF|ETC|ETN|Fonds|Fund\b/i.test((p.gruppe || '') + ' ' + (p.name || ''));
}
function regionOverlap(a, b) {
  let s = 0;
  for (const [k, v] of Object.entries(a || {})) if (!NON_REGION.has(k) && b && b[k]) s += Math.min(v, b[k]);
  return s;
}
// positions: aus analyseReport (mit cls und lt); info: { chPct, equity }
export function bewerteEtfs(positions, ctx = {}, info = {}) {
  const BD = ctx.daData?.bewertung?.etfs || {};
  const RG = ctx.daData?.bewertung?.regeln || {};
  const gOk = RG.groesseOk ?? 1000, gMin = RG.groesseMin ?? 100, breit = RG.top10Breit ?? 40, kGleich = RG.kostenGleich ?? 0.02, kTeil = RG.kostenTeilweise ?? 0.15, ovOk = RG.ueberschneidungOk ?? 15, ovViel = RG.ueberschneidungViel ?? 50;
  const prefs = ctx.prefs?.regionen || {};
  const L = ctx.limits || {};
  const vl = v => (ctx.viewLabel ? ctx.viewLabel(v) : v);
  const recIsin = new Set((ctx.recommended || []).map(e => up(e.isin)));
  const picks = Object.entries(BD).filter(([, d]) => d.vorschlag).map(([isin, d]) => ({ isin, ...d }));
  const held = new Set(positions.map(p => up(p.isin)));
  const etfPos = positions.filter(p => p.wert > 0 && isEtfPosition(p, ctx));
  const fx = ctx.daData?.saxoFx?.pct ?? 0.25;
  return etfPos.map(p => {
    const isin = up(p.isin); const d = BD[isin];
    const base = { ticker: p.ticker || '', name: p.name, isin, wert: p.wert, baustein: p.cls?.baustein };
    if (!d) return { ...base, urteil: 'offen', urteilText: URTEIL.offen, gruende: ['Für diesen ETF stehen keine geprüften Daten in der Datendatei (TER, Grösse, Bestände). Die App schätzt hier nichts.'], kriterien: [], alternativen: [], vorschlag: recIsin.has(isin) };
    const isPick = !!d.vorschlag || recIsin.has(isin);
    const K = []; const alt = [];
    const add = (k, label, s, t, extra) => K.push({ k, label, s, t, ...(extra || {}) });
    // 1) Kosten
    const sameGroup = picks.filter(x => x.gruppe === d.gruppe && x.isin !== isin && x.ter != null).sort((a, b) => a.ter - b.ter);
    const cheapest = sameGroup[0];
    if (d.ter != null) {
      if (cheapest && cheapest.ter < d.ter) {
        const diff = d.ter - cheapest.ter;
        const s = diff <= kGleich ? 'ok' : diff <= kTeil ? 'teilweise' : 'nein';
        add('kosten', 'Kosten', s, 'TER ' + fmtN(d.ter, 2) + ' % gegenüber ' + fmtN(cheapest.ter, 2) + ' % beim günstigsten vergleichbaren Vorschlag der App (' + cheapest.ticker + '): ' + fmtN(diff, 2) + ' Prozentpunkte mehr pro Jahr' + (s === 'ok' ? ', praktisch gleich.' : '.'));
        if (s !== 'ok' && !held.has(cheapest.isin)) alt.push({ ticker: cheapest.ticker, name: cheapest.name, ter: cheapest.ter, sixCcy: cheapest.sixCcy, grund: 'tiefere Kosten (TER ' + fmtN(cheapest.ter, 2) + ' %)' });
      } else add('kosten', 'Kosten', 'ok', 'TER ' + fmtN(d.ter, 2) + ' %' + (isPick ? '; selbst ein Vorschlag der App.' : cheapest ? '; günstiger oder gleich wie der vergleichbare Vorschlag ' + cheapest.ticker + ' (' + fmtN(cheapest.ter, 2) + ' %).' : '; kein vergleichbarer Vorschlag der App.'));
    }
    // 2) Grösse
    if (d.groesseChfMio != null) add('groesse', 'Grösse', d.groesseChfMio >= gOk ? 'ok' : d.groesseChfMio >= gMin ? 'teilweise' : 'nein', 'Fondsvermögen ' + chfMio(d.groesseChfMio) + (d.groesseChfMio >= gOk ? ' (gross genug).' : ' (unter CHF 1 Mrd.).'), { quelle: d.groesseQuelle });
    // 3) Handelslinie
    if (d.sixCcy) add('handel', 'Handel an der SIX', d.sixCcy === 'CHF' ? 'ok' : 'teilweise', d.sixCcy === 'CHF' ? 'Linie in CHF: keine Umrechnung bei Saxo.' : 'Linie in ' + d.sixCcy + ': Saxo rechnet jeden Kauf und Verkauf um (bis ' + fmtN(fx, 2) + ' %).' + (cheapest && cheapest.sixCcy === 'CHF' && !held.has(cheapest.isin) ? ' ' + cheapest.ticker + ' hat eine CHF-Linie.' : ''));
    // 4) Replikation und Domizil
    if (d.replikation || d.domizil) add('struktur', 'Replikation, Domizil', /synth/i.test(d.replikation || '') ? 'teilweise' : 'ok', 'Replikation ' + (d.replikation || '–') + ', Domizil ' + (d.domizil || '–') + '.');
    // 5) Passt zu deinen Regionen
    let euProblem = false;
    if (d.gruppe !== 'gold') {
      const reg = p.lt?.regionen || {};
      const eu = reg.europaExCh || 0; const euMax = eu + (p.lt?.europaMoeglich || 0);
      const ch = reg.schweiz || 0; const jp = reg.japan || 0;
      const est = p.lt && p.lt.art !== 'definition';
      let s = 'ok'; const t = [];
      if (prefs.europa === 'raus') {
        if (eu >= 50) { s = 'nein'; euProblem = true; t.push('Rund ' + fP(eu) + ' Europa ohne Schweiz, obwohl du Europa «raus» gewählt hast.'); }
        else if (euMax >= 0.5) { s = worse(s, 'teilweise'); euProblem = true; t.push('Enthält ' + (euMax > eu + 0.05 ? fP(eu, 1) + ' bis ' + fP(euMax, 1) : fP(eu, 1)) + ' Europa ohne Schweiz; deine Einstellung: «' + vl('raus') + '».'); }
        else t.push('Kein nennenswerter Europa-Anteil, passt zu «' + vl('raus') + '».');
      } else if (/unter/.test(prefs.europa || '') && eu >= 50) { s = worse(s, 'teilweise'); euProblem = true; t.push('Reiner Europa-ETF, deine Einstellung zu Europa: «' + vl(prefs.europa) + '».'); }
      if (ch >= 50) {
        if (L.chMax != null && info.chPct > L.chMax) { s = worse(s, 'teilweise'); t.push('Mit diesem ETF liegt die Schweiz bei ' + fP(info.chPct) + ' deiner Aktien; dein Maximum sind ' + L.chMax + ' % (Ziel ' + L.chShare + ' %).'); }
        else t.push('Schweiz-Anteil deiner Aktien ' + fP(info.chPct) + ' (Ziel ' + L.chShare + ' %, Maximum ' + L.chMax + ' %).');
      }
      if (/ueber/.test(prefs.japan || '')) {
        if (jp >= 50) t.push('Deckt dein Japan-Übergewicht («' + vl(prefs.japan) + '») ab.');
        else if (d.gruppe === 'welt') t.push('Japan nur ' + fP(jp) + ': dein Japan-Übergewicht («' + vl(prefs.japan) + '») deckt dieser ETF allein nicht ab.');
      }
      add('regionen', 'Passt zu deinen Regionen', s, t.join(' ') || 'Keine Region-Einstellung betroffen.', { schaetzung: est });
      // 6) Überschneidung mit deinen anderen Positionen
      const others = etfPos.filter(o => o !== p && o.cls?.baustein !== 'gold');
      const ids = new Set((d.top10 || []).map(h => h.id));
      let maxOv = 0; const tt = [];
      for (const o of others) {
        const ov = regionOverlap(reg, o.lt?.regionen);
        maxOv = Math.max(maxOv, ov);
        const od = BD[up(o.isin)];
        const shared = [...new Set((od?.top10 || []).filter(h => ids.has(h.id)).map(h => h.id))].map(id => String((d.top10.find(h => h.id === id) || {}).name || id).replace(/ \((A|C|Vorzug)\)$/, ''));
        tt.push((o.ticker || o.name) + ': ' + (o.lt?.art === 'unbekannt' ? 'Regionen nicht bekannt' : fP(ov) + ' gleiche Regionen') + (shared.length ? ', gemeinsame Top-Titel ' + shared.join(', ') : ', keine gemeinsamen Top-10-Titel'));
      }
      const isinMap = ctx.daData?.bewertung?.aktienIsin || {};
      const direct = positions.filter(o => !isEtfPosition(o, ctx) && ids.has(isinMap[up(o.isin)])).map(o => o.ticker || o.name);
      if (direct.length) tt.push('Direkt gehalten und auch in den Top 10: ' + direct.join(', '));
      add('ueberschneidung', 'Überschneidung', maxOv < ovOk ? 'ok' : maxOv < ovViel ? 'teilweise' : 'nein', others.length || direct.length ? tt.join('; ') + '.' : 'Keine weiteren Aktien-ETF im Bericht.', { schaetzung: true });
      // 7) Konzentration
      if (d.top10Summe != null && d.top10?.length) {
        const top3 = [...d.top10].sort((a, b) => b.gewicht - a.gewicht).slice(0, 3);
        add('konzentration', 'Konzentration', d.top10Summe <= breit ? 'ok' : 'teilweise', 'Die zehn grössten Titel machen ' + fP(d.top10Summe, 1) + ' aus' + (d.top10Summe > breit ? '; allein ' + top3.map(h => h.name).join(', ') + ' ' + fP(top3.reduce((s, h) => s + h.gewicht, 0), 1) + '.' : ' (breit gestreut).'), { quelle: d.top10Quelle });
      }
    }
    // 8) Bewertung (nur Information)
    const bw = d.bewertung || {};
    if (bw.kgv != null) add('bewertung', 'Bewertung', 'info', bw.kgvArt + ' ' + fmtN(bw.kgv, 1) + (bw.kbv != null ? ', Kurs-Buchwert ' + fmtN(bw.kbv, 1) : '') + ' (' + bw.art + ', Stand ' + bw.stand + '). Nur zur Einordnung, kein Urteil.', { quelle: bw.quelle, url: bw.url });
    else add('bewertung', 'Bewertung', 'info', bw.hinweis || 'Keine verlässliche Bewertungszahl mit Datum vorhanden; die App erfindet keine.');
    // Alternativen bei Europa-Problem: die regionalen Vorschläge der App ohne Europa
    if (euProblem) {
      for (const x of picks.filter(x => ['usa', 'japan', 'em'].includes(x.gruppe) && !held.has(x.isin))) alt.push({ ticker: x.ticker, name: x.name, ter: x.ter, sixCcy: x.sixCcy, grund: x.index + ', ohne Europa' });
    }
    // Urteil
    const core = K.filter(k => k.s !== 'info');
    const reg = K.find(k => k.k === 'regionen');
    const nNein = core.filter(k => k.s === 'nein').length;
    const urteil = (reg && reg.s === 'nein') || nNein >= 2 ? 'nein' : core.some(k => k.s !== 'ok') ? 'teilweise' : 'gut';
    const neg = core.filter(k => k.s !== 'ok').sort((a, b) => RANK[b.s] - RANK[a.s]);
    const gruende = (neg.length ? neg : core.filter(k => ['kosten', 'regionen', 'groesse'].includes(k.k))).slice(0, 3).map(k => k.label + ': ' + k.t);
    return { ...base, urteil, urteilText: URTEIL[urteil], gruende, kriterien: K, alternativen: alt, vorschlag: isPick, daten: { ter: d.ter, groesseChfMio: d.groesseChfMio, sixCcy: d.sixCcy, index: d.index, top10Summe: d.top10Summe, top10Stand: d.top10Stand, top10Art: d.top10Art, top10Quelle: d.top10Quelle, top10Url: d.top10Url, groesseQuelle: d.groesseQuelle, terQuelle: d.terQuelle } };
  });
}
// Grösste Positionen: Gewicht im ETF × dein ETF-Wert, plus direkt gehaltene Aktien. % vom investierten Kapital (ohne Cash).
export function titelLookThrough(positions, ctx = {}, invested = 0) {
  const BD = ctx.daData?.bewertung?.etfs || {};
  const isinMap = ctx.daData?.bewertung?.aktienIsin || {};
  const map = new Map(); const perEtf = []; const ohne = []; let goldChf = 0;
  const addRow = (id, name, chf, src) => {
    const r = map.get(id) || { id, name, chf: 0, quellen: [] };
    if (!map.has(id)) map.set(id, r);
    if (/\((A|C|Vorzug)\)$/.test(r.name)) r.name = name.replace(/ \((A|C|Vorzug)\)$/, '');
    r.chf += chf; r.quellen.push(src);
  };
  for (const p of positions) {
    if (!(p.wert > 0)) continue;
    if (p.cls?.baustein === 'gold') { goldChf += p.wert; continue; }
    const d = BD[up(p.isin)];
    if (d?.top10?.length) {
      let c = 0;
      for (const h of d.top10) { const chf = p.wert * h.gewicht / 100; c += chf; addRow(h.id, h.name.replace(/ \((A|C|Vorzug)\)$/, ''), chf, { ticker: p.ticker || p.name, gewicht: h.gewicht, stand: d.top10Stand, art: d.top10Art }); }
      perEtf.push({ ticker: p.ticker || p.name, wert: p.wert, chf: r2(c), top10Summe: d.top10Summe, stand: d.top10Stand, art: d.top10Art, quelle: d.top10Quelle, url: d.top10Url });
    } else if (!isEtfPosition(p, ctx)) {
      const id = isinMap[up(p.isin)] || ('isin:' + (up(p.isin) || p.name));
      let nm = p.name;
      for (const d2 of Object.values(BD)) { const h = (d2.top10 || []).find(x => x.id === id); if (h) { nm = h.name.replace(/ \((A|C|Vorzug)\)$/, ''); break; } }
      addRow(id, nm, p.wert, { ticker: p.ticker || p.name, gewicht: 100, direkt: true });
    } else ohne.push(p.ticker || p.name);
  }
  const L = ctx.limits || {}; const limit = L.kernMax ?? 3;
  const rows = [...map.values()].map(r => ({ ...r, chf: r2(r.chf), pct: pct(r.chf, invested) ?? 0, ruestung: ctx.defence ? ctx.defence(null, r.name) : null })).sort((a, b) => b.chf - a.chf);
  const coveredChf = r2(sum(rows.map(r => r.chf)));
  return { rows, top: rows.slice(0, 10), coveredChf, coveragePct: pct(coveredChf, invested) ?? 0, perEtf, ohne, goldChf: r2(goldChf), goldPct: pct(goldChf, invested) ?? 0, limit, ueberLimit: rows.filter(r => r.pct > limit + 1e-9), invested: r2(invested) };
}

// ---------- In Mein Depot übernehmen (idempotent) ----------
// cls(p) -> Einordnung; gibt eine Vorschau zurück, ohne etwas zu verändern.
export function planImport(rep, state, ctx = {}) {
  const existing = state.positions || [];
  const rows = []; const touched = new Set();
  for (const p of rep.positionen || []) {
    if (!(p.menge > 0)) continue;
    const cls = classifyPosition(p, ctx);
    const bySaxo = existing.filter(x => p.id && x.saxoPosId === p.id);
    const matches = bySaxo.length ? bySaxo : existing.filter(x => p.isin && up(x.isin) === up(p.isin));
    matches.forEach(m => touched.add(m.id));
    const base = { titel: p.name, isin: p.isin || '', ticker: p.ticker || '', waehrung: p.ccy || 'CHF', kurs: p.kurs, einstand: p.einstand, kursDatum: rep.stichtag, saxoPosId: p.id || null };
    if (!matches.length) {
      rows.push({ action: 'neu', p, pos: { id: 'saxo-' + (p.id || up(p.isin) || p.ticker), ...base, baustein: cls.baustein === 'obligationen' ? 'basis' : cls.baustein, typ: /Aktie/i.test(p.gruppe || '') ? 'aktie' : 'etf', kategorie: '', thema: '', schweiz: up(p.isin).startsWith('CH'), stueck: p.menge, kaufdatum: p.eroeffnung || null, kursManuell: false, quelle: 'Saxo-Bericht' }, cls });
      continue;
    }
    const have = sum(matches.map(m => m.stueck));
    const same = Math.abs(have - p.menge) < 1e-9 && matches.every(m => m.saxoPosId === (p.id || null) && (m.kursDatum && rep.stichtag && m.kursDatum >= rep.stichtag));
    const updates = matches.map(m => ({ id: m.id, titel: m.titel, from: m.stueck, to: matches.length === 1 || !(have > 0) ? p.menge : (m === matches[matches.length - 1] ? null : Math.round(p.menge * (m.stueck / have) * 1e6) / 1e6) }));
    if (updates.length > 1) { const assigned = sum(updates.slice(0, -1).map(u => u.to)); updates[updates.length - 1].to = Math.round((p.menge - assigned) * 1e6) / 1e6; }
    rows.push({ action: same ? 'gleich' : 'aktualisieren', p, base, updates, cls, mehrfach: matches.length > 1 });
  }
  const untouched = existing.filter(x => !touched.has(x.id) && !rows.some(r => r.action === 'neu' && r.pos.id === x.id));
  const txIds = new Set((state.transactions || []).map(t => t.id));
  const tx = (rep.transaktionen || []).filter(t => (t.art === 'kauf' || t.art === 'verkauf') && t.id).map(t => ({ id: 'saxo-tx-' + t.id, date: t.datum, typ: t.art, chf: r2(Math.abs((t.betrag || 0) - (t.kosten || 0))), kosten: t.kosten != null ? Math.abs(t.kosten) : null, titel: t.instrument || '', menge: t.menge, quelle: 'Saxo-Bericht' }));
  const txNeu = tx.filter(t => !txIds.has(t.id));
  const cash = rep.kontostand?.end?.cash;
  const fxNeu = {};
  for (const p of rep.positionen || []) if (p.ccy && p.ccy !== 'CHF' && p.fx > 0 && !(state.fx?.rates?.[p.ccy] > 0)) fxNeu[p.ccy] = p.fx;
  return {
    rows, untouched, txNeu, txAlt: tx.length - txNeu.length, fxNeu,
    liquiditaet: cash != null ? { von: state.liquiditaet || 0, nach: cash, stichtag: rep.stichtag, gleich: Math.abs((state.liquiditaet || 0) - cash) < 0.005 && state.liquiditaetQuelle?.art === 'saxo' && state.liquiditaetQuelle?.stichtag === rep.stichtag } : null,
    stichtag: rep.stichtag,
    nichts: rows.every(r => r.action === 'gleich') && !txNeu.length && !Object.keys(fxNeu).length && (cash == null || (Math.abs((state.liquiditaet || 0) - cash) < 0.005 && state.liquiditaetQuelle?.art === 'saxo' && state.liquiditaetQuelle?.stichtag === rep.stichtag)),
  };
}
export function applyImport(state, plan, opts = {}) {
  let neu = 0, akt = 0;
  state.positions = state.positions || [];
  for (const r of plan.rows) {
    if (r.action === 'neu') { if (!state.positions.some(x => x.id === r.pos.id)) { state.positions.push({ ...r.pos }); neu++; } continue; }
    if (r.action !== 'aktualisieren' && r.action !== 'gleich') continue;
    for (const u of r.updates) {
      const m = state.positions.find(x => x.id === u.id); if (!m) continue;
      m.stueck = u.to; m.saxoPosId = r.base.saxoPosId;
      if (!m.kursDatum || !r.base.kursDatum || m.kursDatum <= r.base.kursDatum) { m.kurs = r.base.kurs; m.kursDatum = r.base.kursDatum; m.kursManuell = false; }
      if (r.updates.length === 1 && r.base.einstand != null) m.einstand = r.base.einstand;
      if (!m.waehrung) m.waehrung = r.base.waehrung;
      if (!m.kaufdatum && r.p.eroeffnung) m.kaufdatum = r.p.eroeffnung;
    }
    if (r.action === 'aktualisieren') akt++;
  }
  if (opts.liquiditaet !== false && plan.liquiditaet && !plan.liquiditaet.gleich) { state.liquiditaet = plan.liquiditaet.nach; state.liquiditaetQuelle = { art: 'saxo', stichtag: plan.liquiditaet.stichtag || plan.stichtag || null }; }
  let tx = 0;
  if (opts.transaktionen !== false) {
    state.transactions = state.transactions || [];
    const ids = new Set(state.transactions.map(t => t.id));
    for (const t of plan.txNeu) if (!ids.has(t.id)) { state.transactions.push({ ...t }); tx++; }
  }
  if (Object.keys(plan.fxNeu || {}).length) {
    state.fx = state.fx || { rates: {}, date: null, quelle: null };
    state.fx.rates = state.fx.rates || {};
    for (const [c, v] of Object.entries(plan.fxNeu)) state.fx.rates[c] = v;
    if (!state.fx.date) { state.fx.date = plan.stichtag; state.fx.quelle = 'Saxo-Bericht (Umrechnungskurs)'; }
  }
  return { neu, aktualisiert: akt, transaktionen: tx };
}
