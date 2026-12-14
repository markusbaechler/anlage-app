// Saxo-Bericht (PDF) lesen: «Transaktions- und Saldenbericht» von Saxo Bank (Schweiz).
// Alles läuft im Browser. Die PDF-Datei wird mit pdf.js (lokal im Ordner vendor/) gelesen; nichts wird hochgeladen.
// Reine Funktionen, damit der Parser im Node-Test mit einem frei erfundenen Testbericht prüfbar ist.
// Gespeichert wird nur das Ergebnis, nie der Rohtext; Kontonummern nur maskiert, Name und Adresse gar nicht.

export const PARSER_VERSION = 1;

const MONTHS = { jan: 1, feb: 2, mar: 3, 'mär': 3, mrz: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
const DATE_RE = /^(\d{1,2})-([A-Za-zÄÖÜäöü]{3})-(\d{4})$/;

// «12.345,60» -> 12345.6, «2.000» -> 2000, «-5,9» -> -5.9, «-2,22 %» -> -2.22, «-» -> null
export function parseNum(s) {
  if (s == null) return null;
  let t = String(s).replace(/\u2212/g, '-').replace(/[\s\u00a0'’%]/g, '').replace(/CHF|USD|EUR/g, '');
  if (!t || t === '-' || t === '–') return null;
  if (!/^[-+]?[\d.]*,?\d*$/.test(t) || !/\d/.test(t)) return null;
  t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export const isNumCell = s => /^[-−+]?\d{1,3}(\.\d{3})*(,\d+)?\s*%?$|^[-−+]?\d+(,\d+)?\s*%?$/.test(String(s).trim());
const isDashOrNum = s => isNumCell(s) || /^[-–]$/.test(String(s).trim());

// «09-Dez-2026» -> «2026-12-09»
export function parseDate(s) {
  const m = String(s || '').trim().match(DATE_RE);
  if (!m) return null;
  const mo = MONTHS[m[2].toLowerCase()];
  if (!mo) return null;
  return m[3] + '-' + String(mo).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
}
export const isDateCell = s => !!parseDate(s);

// Nur die letzten drei Ziffern zeigen
export function maskId(s) {
  const d = String(s || '').replace(/\D/g, '');
  if (!d) return null;
  return '•••' + d.slice(-3);
}

// ---------- pdf.js-Textstücke -> Zeilen mit Zellen ----------
// pages: [{ height, items: [{ str, x, y, w, h }] }]
export function linesFromPages(pages) {
  const out = [];
  pages.forEach((pg, pi) => {
    const H = pg.height || 595;
    const items = (pg.items || []).filter(it => it && it.str != null && String(it.str).trim() !== '' && it.y > H * 0.075);
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      const tol = Math.max(1.5, (it.h || 8) * 0.3);
      let row = rows.find(r => Math.abs(r.y - it.y) <= tol);
      if (!row) { row = { y: it.y, h: it.h || 8, items: [] }; rows.push(row); }
      row.items.push(it); row.h = Math.max(row.h, it.h || 0);
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      const cells = [];
      for (const it of r.items) {
        const h = it.h || r.h || 8;
        const last = cells[cells.length - 1];
        const gap = last ? it.x - last.x2 : Infinity;
        const str = String(it.str);
        if (last && gap < h * 0.25) { last.t += str; last.x2 = Math.max(last.x2, it.x + (it.w || 0)); }
        else cells.push({ x: it.x, x2: it.x + (it.w || 0), t: str });
      }
      for (const c of cells) c.t = c.t.replace(/\s+/g, ' ').trim();
      const cl = cells.filter(c => c.t);
      if (cl.length) out.push({ page: pi + 1, y: r.y, h: r.h, cells: cl, text: cl.map(c => c.t).join('  ') });
    }
  });
  return out;
}

// Liest eine PDF-Datei (ArrayBuffer/Uint8Array) mit pdf.js und gibt Zeilen zurück. pdfjs = importiertes pdf.js-Modul.
export async function extractPdfLines(data, pdfjs) {
  const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)) : new Uint8Array(data);
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      pages.push({ height: vp.height, items: tc.items.filter(it => typeof it.str === 'string').map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.height) || Math.hypot(it.transform[2], it.transform[3]) })) });
    }
  } finally { try { await doc.destroy(); } catch { /* egal */ } }
  return { pages: pages.length, lines: linesFromPages(pages) };
}

// ---------- Abschnitte ----------
const SECTION_DEFS = [
  { id: 'konto', re: /^Kontostand\b/i, label: 'Kontostand-Übersicht' },
  { id: 'bestand', re: /^Bestände\b/i, label: 'Bestände' },
  { id: 'trans', re: /^Transaktionen\b/i, label: 'Transaktionen' },
  { id: 'buch', re: /^Buchungsnachweis\b/i, label: 'Buchungsnachweis' },
];
function splitSections(lines) {
  const secs = []; let cur = { id: 'kopf', label: 'Deckblatt', lines: [] };
  for (const l of lines) {
    const first = l.cells[0]?.t || '';
    const def = SECTION_DEFS.find(d => d.re.test(first) && (l.h >= 12 || l.cells.length <= 3));
    const other = !def && l.h >= 16 && /^[A-ZÄÖÜ][\wäöüÄÖÜ\- ]+ -\s*(\(|$)/.test(l.text) && l.cells[0].x < 60;
    if (def || other) {
      secs.push(cur);
      cur = def ? { id: def.id, label: def.label, lines: [] } : { id: 'andere', label: first.replace(/\s*-\s*$/, '').replace(/\(.*$/, '').trim(), lines: [] };
      continue;
    }
    cur.lines.push(l);
  }
  secs.push(cur);
  return secs.filter(s => s.lines.length || s.id !== 'kopf');
}

// ---------- Tabellen ----------
const center = c => (c.x + c.x2) / 2;
function headerColumns(lines, idx) {
  const hl = lines[idx];
  const band = lines.filter(l => l.page === hl.page && Math.abs(l.y - hl.y) <= Math.max(14, hl.h * 1.8));
  const cells = band.flatMap(l => l.cells.map(c => ({ ...c, y: l.y })));
  cells.sort((a, b) => a.x - b.x);
  const cols = [];
  for (const c of cells) {
    const col = cols.find(k => c.x <= k.x2 + 3 && c.x2 >= k.x - 3);
    if (col) { col.parts.push(c); col.x = Math.min(col.x, c.x); col.x2 = Math.max(col.x2, c.x2); }
    else cols.push({ x: c.x, x2: c.x2, parts: [c] });
  }
  for (const k of cols) k.label = k.parts.sort((a, b) => b.y - a.y).map(p => p.t).join(' ').replace(/\s+/g, ' ').trim();
  return { cols: cols.sort((a, b) => a.x - b.x), band: new Set(band) };
}
function mapColumns(cols, defs) {
  const out = {};
  for (const [key, re] of Object.entries(defs)) {
    const c = cols.find(k => re.test(k.label) && !Object.values(out).includes(k));
    if (c) out[key] = c;
  }
  return out;
}
function cellColumn(cell, colMap) {
  let best = null, bestScore = -Infinity;
  for (const [key, col] of Object.entries(colMap)) {
    const ov = Math.min(cell.x2, col.x2) - Math.max(cell.x, col.x);
    const dist = Math.abs(center(cell) - center(col));
    const score = ov > 0 ? 1000 + ov - dist * 0.01 : -dist;
    if (score > bestScore) { bestScore = score; best = key; }
  }
  return best;
}
// Zeilen eines Abschnitts in Datensätze: Anker-Zeilen tragen die Zahlen, Text darüber/darunter (Namen über mehrere Zeilen) gehört zum nächstgelegenen Anker.
function parseTable(lines, { headerRe, colDefs, isAnchor, isTotal, isStop, maxDist = 20 }) {
  const records = []; const totals = []; let colMap = null; let headerSeen = false;
  const byPage = new Map();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (isStop && isStop(l)) break;
    if (headerRe.test(l.text)) {
      const hc = headerColumns(lines, i);
      colMap = mapColumns(hc.cols, colDefs); headerSeen = true;
      for (const b of hc.band) b._header = true;
      continue;
    }
    if (!colMap || l._header) continue;
    if (!byPage.has(l.page)) byPage.set(l.page, { colMap, lines: [] });
    byPage.get(l.page).lines.push(l);
  }
  for (const { colMap: cm, lines: pl } of byPage.values()) {
    const anchors = []; const loose = [];
    for (const l of pl) {
      if (isTotal(l)) { totals.push({ line: l, cm }); continue; }
      if (isAnchor(l, cm)) anchors.push({ line: l, attached: [] }); else loose.push(l);
    }
    for (const l of loose) {
      let best = null, bd = Infinity;
      for (const a of anchors) { const d = Math.abs(a.line.y - l.y); if (d < bd) { bd = d; best = a; } }
      if (best && bd <= maxDist) best.attached.push(l);
    }
    for (const a of anchors) {
      const num = {}; const txt = {};
      for (const c of a.line.cells) { const k = cellColumn(c, cm); if (k) (num[k] = num[k] || []).push(c.t); }
      const all = [a.line, ...a.attached].sort((x, y) => y.y - x.y);
      for (const l of all) for (const c of l.cells) { const k = cellColumn(c, cm); if (k) (txt[k] = txt[k] || []).push(c.t); }
      records.push({ num: Object.fromEntries(Object.entries(num).map(([k, v]) => [k, v.join(' ')])), txt: Object.fromEntries(Object.entries(txt).map(([k, v]) => [k, v.join(' ').replace(/\s+/g, ' ').trim()])), page: a.line.page, y: a.line.y });
    }
  }
  return { records, totals, headerSeen };
}

const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-_]*:[a-z0-9]{2,6}$/i;
const ISIN_RE = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/;
const numCount = l => l.cells.filter(c => isNumCell(c.t)).length;
const firstCell = l => (l.cells[0]?.t || '').trim();

function parseKonto(sec) {
  const res = { start: null, end: null, uebertragungen: null, aenderung: null, einnahmen: null, kosten: null, realisiert: null, gv: null, konten: 0 };
  const totals = sec.lines.filter(l => /^Gesamt$/i.test(firstCell(l)));
  const accLines = sec.lines.filter(l => /^\d{3,}\/\d{3,}$/.test(firstCell(l)));
  res.konten = new Set(accLines.map(l => firstCell(l))).size;
  const pick = (lines, n) => lines.find(l => numCount(l) >= n);
  const t8 = pick(totals, 8) || pick(accLines, 8);
  if (t8) {
    const v = t8.cells.filter(c => isNumCell(c.t)).map(c => parseNum(c.t));
    res.start = { cash: v[0], rueckstellungen: v[1], positionen: v[2], kontowert: v[3] };
    res.end = { cash: v[4], rueckstellungen: v[5], positionen: v[6], kontowert: v[7] };
  }
  const t6 = totals.find(l => l !== t8 && numCount(l) >= 5 && numCount(l) < 8) || accLines.find(l => l !== t8 && numCount(l) >= 5 && numCount(l) < 8);
  if (t6) {
    const v = t6.cells.filter(c => isNumCell(c.t)).map(c => parseNum(c.t));
    [res.uebertragungen, res.aenderung, res.einnahmen, res.kosten, res.realisiert, res.gv] = v;
  }
  return res;
}

const POS_COLS = {
  instrument: /^Instrument$/i, symbol: /^Symbol/i, posId: /Positions-?ID/i, ccy: /Instrumenten\s*w/i, datum: /Datum/i,
  menge: /^Menge/i, fx: /Umrechnungskurs/i, einstand: /Eröffnungspreis/i, kurs: /Aktueller/i, pct: /Kursänderung|%/i, gv: /^G\/V$/i, wert: /Marktwert/i,
};
function parseBestand(sec) {
  for (const l of sec.lines) if (l.h >= 12 && l.cells.length === 1 && !/^Ab$|Einführung/i.test(firstCell(l))) { l._group = firstCell(l); }
  const t = parseTable(sec.lines, {
    headerRe: /\bSymbol\b.*\bMarktwert\b|\bInstrument\b.*\bMarktwert\b/,
    colDefs: POS_COLS,
    isAnchor: l => !/^Gesamt$/i.test(firstCell(l)) && (l.cells.some(c => SYMBOL_RE.test(c.t)) || numCount(l) >= 5),
    isTotal: l => /^Gesamt$/i.test(firstCell(l)),
    maxDist: 22,
  });
  const groups = sec.lines.filter(l => l._group);
  const positions = t.records.map(r => {
    const instr = r.txt.instrument || '';
    const isin = (instr.match(ISIN_RE) || (Object.values(r.txt).join(' ').match(ISIN_RE)) || [])[1] || null;
    const name = instr.replace(/\(\s*ISIN:?\s*[A-Z0-9]*\s*\)?/gi, '').replace(/\s+/g, ' ').trim();
    const sym = (r.num.symbol || '').split(' ').find(s => SYMBOL_RE.test(s)) || r.num.symbol || '';
    const group = groups.filter(g => g.page < r.page || (g.page === r.page && g.y > r.y)).pop()?._group || null;
    return {
      id: (r.num.posId || '').replace(/\D/g, '') || null,
      name: name || isin || sym, isin, symbol: sym || null, ticker: sym ? sym.split(':')[0].toUpperCase() : null, boerse: sym && sym.includes(':') ? sym.split(':')[1].toLowerCase() : null,
      ccy: (r.num.ccy || '').match(/[A-Z]{3}/)?.[0] || null, eroeffnung: parseDate(r.num.datum),
      menge: parseNum(r.num.menge), fx: parseNum(r.num.fx), einstand: parseNum(r.num.einstand), kurs: parseNum(r.num.kurs),
      pct: parseNum(r.num.pct), gv: parseNum(r.num.gv), wert: parseNum(r.num.wert), gruppe: group, seite: r.page,
    };
  });
  let gvTotal = null, wertTotal = null;
  for (const { line } of t.totals) {
    const v = line.cells.filter(c => isNumCell(c.t)).map(c => parseNum(c.t));
    if (v.length >= 2) { gvTotal = (gvTotal || 0) + v[v.length - 2]; wertTotal = (wertTotal || 0) + v[v.length - 1]; }
  }
  return { positions, gvTotal, wertTotal, headerSeen: t.headerSeen };
}

const TX_COLS = {
  datum: /Trade-?Datum/i, valuta: /^Valuta/i, id: /Trade-?ID/i, produkt: /^Produkt/i, instrument: /^Instrument$/i, ccy: /Instrumenten\s*w/i,
  ereignis: /Ereignis/i, oc: /Eröffnung\s*\/?\s*Sc|Schluss/i, menge: /^Menge/i, kurs: /^Kurs$/i, fx: /Umrechnungskurs/i,
  realisiert: /Realisierte/i, betrag: /Gebuchter/i, kosten: /Gebuchte\s*Kosten/i, gesamtkosten: /Gesamtkoste/i,
};
export function classifyEvent(s) {
  const t = String(s || '');
  if (/Einlage|Einzahlung/i.test(t)) return 'einlage';
  if (/Auszahlung|Abhebung/i.test(t)) return 'auszahlung';
  if (/Verkauf|Sell/i.test(t)) return 'verkauf';
  if (/Kauf|Buy/i.test(t)) return 'kauf';
  if (/Dividend|Ausschüttung/i.test(t)) return 'dividende';
  if (/Zins/i.test(t)) return 'zins';
  if (/Steuer|Gebühr|Kosten|Provision/i.test(t)) return 'gebuehr';
  if (/Split|Kapitalma|Corporate|Fusion|Spin/i.test(t)) return 'kapitalmassnahme';
  return 'andere';
}
function parseTrans(sec) {
  const t = parseTable(sec.lines, {
    headerRe: /Trade-?Datum/,
    colDefs: TX_COLS,
    isAnchor: l => l.cells.length >= 2 && isDateCell(l.cells[0].t) && l.cells.slice(1, 3).some(c => isDateCell(c.t)),
    isTotal: l => /^Gesamt$/i.test(firstCell(l)),
    maxDist: 22,
  });
  const tx = t.records.map(r => {
    const art = classifyEvent(r.txt.ereignis || r.txt.produkt);
    let menge = parseNum(r.num.menge);
    if (menge == null) { const m = String(r.txt.ereignis || '').match(/(?:Kauf|Verkauf)\s+([\d.,]+)/i); if (m) menge = parseNum(m[1]); }
    return {
      datum: parseDate(r.num.datum), valuta: parseDate(r.num.valuta), id: (r.num.id || '').replace(/\D/g, '') || null, produkt: r.txt.produkt || null,
      instrument: (r.txt.instrument || '').trim() || null, ccy: (r.num.ccy || r.txt.ccy || '').match(/[A-Z]{3}/)?.[0] || null,
      ereignis: (r.txt.ereignis || '').trim() || null, art, oc: r.num.oc || null, menge, kurs: parseNum(r.num.kurs), fx: parseNum(r.num.fx),
      realisiert: parseNum(r.num.realisiert), betrag: parseNum(r.num.betrag), kosten: parseNum(r.num.kosten), gesamtkosten: parseNum(r.num.gesamtkosten), seite: r.page,
    };
  });
  let totals = null;
  for (const { line } of t.totals) {
    const v = line.cells.filter(c => isDashOrNum(c.t)).map(c => parseNum(c.t));
    if (v.length >= 4) { const z = v.slice(-4); totals = { realisiert: z[0], betrag: z[1], kosten: z[2], gesamtkosten: z[3] }; }
  }
  return { transactions: tx, totals, headerSeen: t.headerSeen };
}

const BU_COLS = { produkt: /^Produkt/i, typ: /^Typ/i, debit: /^Debit/i, kredit: /^Kredit/i, gesamt: /^Gesamt/i };
export function classifyBooking(s) {
  const t = String(s || '');
  if (/Stempel.*Ausland/i.test(t)) return 'stempelAusland';
  if (/Stempel.*Inland/i.test(t)) return 'stempelInland';
  if (/Stempel/i.test(t)) return 'stempel';
  if (/Provision|Kommission|Courtage|Commission/i.test(t)) return 'kommission';
  if (/Aktienbetrag|Wertpapierbetrag|Handelsbetrag/i.test(t)) return 'handel';
  if (/Barbetrag|Einlage|Einzahlung/i.test(t)) return 'bar';
  if (/Quellensteuer|Verrechnungssteuer/i.test(t)) return 'steuer';
  if (/Dividend|Ausschüttung/i.test(t)) return 'dividende';
  if (/Zins/i.test(t)) return 'zins';
  if (/Währung|Devisen|Umrechnung|FX/i.test(t)) return 'fx';
  if (/Gebühr|Kosten|Depot|Fee/i.test(t)) return 'gebuehr';
  return 'andere';
}
function parseBuch(sec) {
  const t = parseTable(sec.lines, {
    headerRe: /^Produkt\b.*\bTyp\b.*\bDebit\b/,
    colDefs: BU_COLS,
    isAnchor: l => l.cells.slice(-3).filter(c => isDashOrNum(c.t)).length >= 2 && l.cells.some(c => isNumCell(c.t)) && !/^Gesamt$/i.test(firstCell(l)),
    isTotal: l => /^Gesamt$/i.test(firstCell(l)),
    isStop: l => /Nicht gebuchte|Rückstellungen ab/i.test(l.text),
    maxDist: 16,
  });
  const rows = t.records.map(r => {
    const typ = (r.txt.typ || '').trim();
    return { produkt: (r.txt.produkt || '').trim() || null, typ: typ || null, art: classifyBooking(typ), debit: parseNum(r.num.debit), kredit: parseNum(r.num.kredit), gesamt: parseNum(r.num.gesamt) };
  });
  let totals = null;
  for (const { line } of t.totals) {
    const v = line.cells.filter(c => isDashOrNum(c.t)).map(c => parseNum(c.t));
    if (v.length >= 3) { const z = v.slice(-3); totals = { debit: z[0], kredit: z[1], gesamt: z[2] }; }
  }
  return { rows, totals, headerSeen: t.headerSeen };
}

const near = (a, b, tol = 0.011) => a != null && b != null && Math.abs(a - b) <= tol;
const sum = arr => arr.reduce((s, x) => s + (Number(x) || 0), 0);
const r2 = n => Math.round(n * 100) / 100;

// Hauptfunktion: Zeilen -> Bericht (ohne Rohtext, Konto maskiert)
export function parseSaxoReport(input, opts = {}) {
  const lines = Array.isArray(input) ? input : (input?.lines || []);
  const pages = input?.pages || (lines.length ? Math.max(...lines.map(l => l.page)) : 0);
  const all = lines.map(l => l.text).join('\n');
  const warnungen = [];
  const isSaxo = /Saxo/i.test(all);
  const isReport = /Transaktions-\s*und\s*Saldenbericht|Kontostand\s*-\s*Übersicht|Bestände\s*-/i.test(all);
  const zr = all.match(/Berichtszeitraum:?\s*(\d{1,2}-[A-Za-zÄÖÜäöü]{3}-\d{4})\s*(?:-|an|bis)\s*(\d{1,2}-[A-Za-zÄÖÜäöü]{3}-\d{4})/);
  const gen = all.match(/Generiert um:?\s*(\d{1,2}-[A-Za-zÄÖÜäöü]{3}-\d{4})(?:\s+(\d{2}:\d{2})(?::\d{2})?)?/);
  const kunde = all.match(/\b[A-Z]{2}-(\d{5,})\b/);
  const konten = [...new Set([...all.matchAll(/\b(\d{3,})\/(\d{3,})\b/g)].map(m => maskId(m[2])))];
  const ccy = (all.match(/Währung:\s*([A-Z]{3})/) || [])[1] || (all.match(/\),\s*([A-Z]{3})\b/) || [])[1] || 'CHF';
  const secs = splitSections(lines);
  const found = [...new Set(secs.filter(s => s.id !== 'kopf').map(s => s.id))];
  const sec = id => secs.filter(s => s.id === id).reduce((acc, s) => ({ id, lines: acc.lines.concat(s.lines) }), { id, lines: [] });
  const konto = found.includes('konto') ? parseKonto(sec('konto')) : null;
  const bestand = found.includes('bestand') ? parseBestand(sec('bestand')) : { positions: [], gvTotal: null, wertTotal: null };
  const trans = found.includes('trans') ? parseTrans(sec('trans')) : { transactions: [], totals: null };
  const buch = found.includes('buch') ? parseBuch(sec('buch')) : { rows: [], totals: null };
  const andere = secs.filter(s => s.id === 'andere').map(s => s.label);

  const checks = [];
  const add = (id, ok, text) => checks.push({ id, ok: !!ok, text });
  const pos = bestand.positions;
  if (pos.length) {
    const sw = r2(sum(pos.map(p => p.wert)));
    if (bestand.wertTotal != null) add('pos-summe', near(sw, bestand.wertTotal, 0.05), 'Summe der Positionen = «Gesamt» der Bestände');
    if (konto?.end?.positionen != null) add('pos-konto', near(sw, konto.end.positionen, 0.05), 'Positionen = «Wert der Positionen» in der Kontostand-Übersicht');
    for (const p of pos) if (p.menge != null && p.kurs != null && p.fx != null && p.wert != null) {
      const calc = p.menge * p.kurs * p.fx;
      if (Math.abs(calc - p.wert) > Math.max(1, p.wert * 0.003)) warnungen.push(p.name + ': Menge × Kurs × Umrechnungskurs (' + calc.toFixed(2) + ') weicht vom Marktwert (' + p.wert.toFixed(2) + ') ab.');
    }
  }
  if (konto?.end) add('kontowert', near(r2((konto.end.cash || 0) + (konto.end.positionen || 0) + (konto.end.rueckstellungen || 0)), konto.end.kontowert, 0.05), 'Barguthaben + Positionen = Kontowert');
  if (trans.totals && trans.transactions.length) add('tx-kosten', near(r2(sum(trans.transactions.map(t => t.kosten))), trans.totals.kosten, 0.05), 'Kosten der Transaktionen = «Gesamt» der Transaktionen');
  const costBook = buch.rows.filter(r => ['kommission', 'stempelAusland', 'stempelInland', 'stempel', 'gebuehr', 'fx'].includes(r.art));
  if (costBook.length && konto?.kosten != null) add('kosten-konto', near(r2(sum(costBook.map(r => r.gesamt))), konto.kosten, 0.05), 'Gebühren im Buchungsnachweis = «Kosten» in der Kontostand-Übersicht');

  if (!isReport) warnungen.unshift('Das sieht nicht wie ein Saxo-«Transaktions- und Saldenbericht» aus.');
  if (!found.includes('bestand')) warnungen.push('Abschnitt «Bestände» nicht gefunden.');
  if (!found.includes('konto')) warnungen.push('Abschnitt «Kontostand-Übersicht» nicht gefunden.');
  if (found.includes('bestand') && !pos.length) warnungen.push('Im Abschnitt «Bestände» wurde keine Position erkannt.');
  for (const p of pos) if (!p.isin) warnungen.push((p.name || p.symbol || 'Position') + ': keine ISIN erkannt.');

  const ok = isReport && !!konto?.end && (found.includes('bestand') || found.includes('trans'));
  return {
    app: 'anlage-app-saxo-bericht', parser: PARSER_VERSION, ok, istSaxo: isSaxo,
    berichtsart: /Transaktions-\s*und\s*Saldenbericht/i.test(all) ? 'Transaktions- und Saldenbericht' : null,
    konto: kunde ? maskId(kunde[1]) : null, konten, waehrung: ccy,
    zeitraum: zr ? { von: parseDate(zr[1]), bis: parseDate(zr[2]) } : null,
    generiert: gen ? parseDate(gen[1]) : null, generiertZeit: gen && gen[2] ? gen[2] : null,
    stichtag: zr ? parseDate(zr[2]) : null,
    kontostand: konto, positionen: pos, positionenTotal: { gv: bestand.gvTotal, wert: bestand.wertTotal },
    transaktionen: trans.transactions, transaktionenTotal: trans.totals,
    buchungen: buch.rows, buchungenTotal: buch.totals,
    checks, warnungen,
    erkannt: { seiten: pages, abschnitte: found, andere, positionen: pos.length, transaktionen: trans.transactions.length, buchungen: buch.rows.length },
    geladenAm: opts.now || new Date().toISOString(),
  };
}
