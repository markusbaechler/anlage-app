// Parser-Test mit dem SYNTHETISCHEN Testbericht (tests/fixtures/saxo-testbericht.pdf, frei erfunden).
// Läuft mit dem gleichen pdf.js (vendor, Legacy-Build), das die App im Browser nutzt.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as pdfjs from '../app/vendor/pdfjs/pdf.min.mjs';
import * as SX from '../app/js/saxo-pdf.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('✓', name); };

await t('Zahlen und Daten im Saxo-Format', () => {
  assert.equal(SX.parseNum('12.345,60'), 12345.6);
  assert.equal(SX.parseNum('-7.891,81'), -7891.81);
  assert.equal(SX.parseNum('1.250'), 1250);
  assert.equal(SX.parseNum('-2,22 %'), -2.22);
  assert.equal(SX.parseNum('−20,00'), -20);
  assert.equal(SX.parseNum('-'), null);
  assert.equal(SX.parseDate('02-Dez-2026'), '2026-12-02');
  assert.equal(SX.parseDate('15-Mär-2026'), '2026-03-15');
  assert.equal(SX.maskId('CH-99999123'), '•••123');
});

const buf = readFileSync(new URL('./fixtures/saxo-testbericht.pdf', import.meta.url));
const x = await SX.extractPdfLines(buf, pdfjs);
const rep = SX.parseSaxoReport(x, { now: '2026-12-15T10:00:00Z' });

await t('Testbericht vollständig erkannt (7 Seiten, alle Abschnitte)', () => {
  assert.equal(rep.ok, true, JSON.stringify(rep.checks.filter(c => !c.ok)));
  assert.equal(rep.erkannt.seiten, 7);
  assert.deepEqual([...rep.erkannt.abschnitte].sort(), ['bestand', 'buch', 'konto', 'trans']);
  assert.equal(rep.zeitraum.von, '2026-01-01'); assert.equal(rep.zeitraum.bis, '2026-11-30');
  assert.equal(rep.generiert, '2026-12-02'); assert.equal(rep.waehrung, 'CHF');
  assert.ok(rep.checks.every(c => c.ok));
});

await t('Kontostand: Cash, Positionen, Kontowert, Einzahlungen', () => {
  const k = rep.kontostand;
  assert.equal(k.end.cash, 30121.41); assert.equal(k.end.positionen, 30662); assert.equal(k.end.kontowert, 60783.41);
  assert.equal(k.uebertragungen, 60000); assert.equal(k.einnahmen, 30); assert.equal(k.kosten, -71.59); assert.equal(k.realisiert, 70);
});

await t('Positionen über zwei Seiten, mehrere Währungen, mehrzeilige Namen', () => {
  assert.equal(rep.positionen.length, 5);
  const by = Object.fromEntries(rep.positionen.map(p => [p.ticker, p]));
  assert.deepEqual(Object.keys(by).sort(), ['AUUSI', 'MEUD', 'NESN', 'VALL', 'WRDUSW']);
  assert.equal(by.VALL.isin, 'IE000VAHT5T0'); assert.equal(by.VALL.ccy, 'USD'); assert.equal(by.VALL.menge, 2000);
  assert.equal(by.VALL.fx, 0.88); assert.equal(by.VALL.wert, 8272); assert.equal(by.VALL.name, 'Vanguard FTSE Global All-Cap UCITS ETF');
  assert.equal(by.MEUD.ccy, 'EUR'); assert.equal(by.MEUD.wert, 9300);
  assert.equal(by.NESN.gruppe, 'Aktien'); assert.equal(by.NESN.gv, -20);
  assert.equal(rep.positionenTotal.wert, 30662);
});

await t('Transaktionen: Kauf, Verkauf, Dividende, Einlage, Kosten', () => {
  assert.equal(rep.transaktionen.length, 8);
  const arten = rep.transaktionen.map(r => r.art);
  assert.deepEqual(arten, ['dividende', 'kauf', 'verkauf', 'kauf', 'kauf', 'kauf', 'kauf', 'einlage']);
  const v = rep.transaktionen.find(r => r.art === 'verkauf');
  assert.equal(v.menge, -10); assert.equal(v.realisiert, 70); assert.equal(v.betrag, 1244.06);
  const usd = rep.transaktionen.find(r => r.id === '2000000002');
  assert.equal(usd.fx, 0.875); assert.equal(usd.kosten, -16.81); assert.equal(usd.gesamtkosten, -36.5);
  assert.equal(rep.transaktionenTotal.kosten, -71.59);
});

await t('Buchungsnachweis: Provision und Stempel', () => {
  const g = typ => rep.buchungen.filter(b => b.art === typ).reduce((s, b) => s + b.gesamt, 0);
  assert.equal(Math.round(g('kommission') * 100) / 100, -30);
  assert.equal(Math.round(g('stempelAusland') * 100) / 100, -34.66);
  assert.equal(Math.round(g('stempelInland') * 100) / 100, -6.93);
});

await t('Datenschutz: Konto maskiert, kein Name, kein Rohtext', () => {
  const s = JSON.stringify(rep);
  assert.equal(rep.konto, '•••123');
  assert.ok(!s.includes('99999123'), 'volle Kontonummer darf nicht gespeichert werden');
  assert.ok(!s.includes('11111/999123'));
  assert.ok(!/Testweg|Zürich|Saxo Bank CH/.test(s), 'keine Adresse');
  assert.ok(!('lines' in rep) && !('text' in rep));
});

await t('Fremdes PDF: klare Meldung statt Absturz', () => {
  const r = SX.parseSaxoReport({ pages: 1, lines: [{ page: 1, y: 500, h: 10, cells: [{ x: 10, t: 'Rechnung Nr. 42' }] }] });
  assert.equal(r.ok, false); assert.ok(r.warnungen.length > 0);
});

console.log(n + ' Tests ok (saxo-pdf, synthetischer Testbericht)');
