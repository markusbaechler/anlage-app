// CSV-Import mit flexibler Spaltenzuordnung (Saxo-Exportformat noch unbekannt)
export function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find(l => l.trim()) || '';
  const c = { ';': 0, ',': 0, '\t': 0 };
  let q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (!q && ch in c) c[ch]++; }
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(c).sort((a, b) => b[1] - a[1])[0][0] : ',';
}
export function parseCSV(text, delim) {
  text = text.replace(/^\uFEFF/, '');
  delim = delim || detectDelimiter(text);
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const clean = rows.filter(r => r.some(c => c.trim() !== ''));
  const headers = (clean.shift() || []).map(h => h.trim());
  return { headers, rows: clean.map(r => r.map(c => c.trim())), delim };
}
export const FIELDS = [
  { key: 'titel', label: 'Titel / Name', hints: ['instrument', 'name', 'titel', 'bezeichnung', 'description', 'security', 'produkt'] },
  { key: 'isin', label: 'ISIN', hints: ['isin'] },
  { key: 'ticker', label: 'Ticker / Symbol', hints: ['symbol', 'ticker', 'kürzel', 'code'] },
  { key: 'stueck', label: 'Stückzahl', hints: ['quantity', 'amount', 'anzahl', 'stück', 'stueck', 'menge', 'position', 'units', 'nominal'] },
  { key: 'einstand', label: 'Einstandspreis', hints: ['open price', 'avg', 'average', 'einstand', 'kaufkurs', 'cost price', 'entry'] },
  { key: 'kurs', label: 'Aktueller Kurs', hints: ['current price', 'last', 'market price', 'kurs', 'price', 'letzter'] },
  { key: 'waehrung', label: 'Währung', hints: ['currency', 'währung', 'waehrung', 'ccy', 'whg'] },
  { key: 'thema', label: 'Thema (optional)', hints: ['thema', 'theme'] },
];
export function guessMapping(headers) {
  const map = {}; const used = new Set();
  for (const f of FIELDS) {
    const idx = headers.findIndex((h, i) => !used.has(i) && f.hints.some(k => h.toLowerCase().includes(k)));
    if (idx >= 0) { map[f.key] = idx; used.add(idx); } else map[f.key] = -1;
  }
  return map;
}
