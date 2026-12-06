// BEISPIELDATEN – frei erfunden, nur zum Ausprobieren. Keine echten Depotdaten, keine Kursangaben mit Anspruch auf Richtigkeit.
import { emptyState } from './store.js';
export function demoState() {
  const s = emptyState();
  s.demo = true;
  s.liquiditaet = 110000;
  s.fx = { rates: { USD: 0.85, EUR: 0.93, GBP: 1.10 }, date: null, quelle: 'Beispielwerte' };
  const d = new Date().toISOString().slice(0, 10);
  s.positions = [
    { id: 'd1', titel: 'UBS Core MSCI World UCITS ETF', isin: 'IE00BD4TXV59', ticker: 'WRDUSW', baustein: 'basis', typ: 'etf', kategorie: '', thema: '', schweiz: false, waehrung: 'CHF', stueck: 1200, einstand: 140, kurs: 150, kursDatum: d, kaufdatum: '2024-03-15' },
    { id: 'd2', titel: 'iShares Core SPI (CH)', isin: 'CH0237935652', ticker: 'CHSPI', baustein: 'basis', typ: 'etf', kategorie: '', thema: '', schweiz: true, waehrung: 'CHF', stueck: 250, einstand: 170, kurs: 180, kursDatum: d, kaufdatum: '2024-06-01' },
    { id: 'd3', titel: 'Beispiel Industrie AG', isin: '', ticker: 'BSP1', baustein: 'ideen', typ: 'aktie', kategorie: 'kern', thema: 'Robotik, Drohnen, humanoide Roboter', schweiz: true, waehrung: 'CHF', stueck: 300, einstand: 48, kurs: 55, kursDatum: d, kaufdatum: '2024-09-12' },
    { id: 'd4', titel: 'iShares Automation & Robotics UCITS ETF', isin: 'IE00BYZK4552', ticker: 'RBOT', baustein: 'ideen', typ: 'etf', kategorie: '', thema: 'Robotik, Drohnen, humanoide Roboter', schweiz: false, waehrung: 'USD', stueck: 2000, einstand: 13, kurs: 14, kursDatum: d, kaufdatum: '2025-01-20' },
    { id: 'd5', titel: 'Beispiel Quantum Inc. (Wette)', isin: '', ticker: 'BSPQ', baustein: 'ideen', typ: 'aktie', kategorie: 'wette', thema: 'Quantencomputing', schweiz: false, waehrung: 'USD', stueck: 400, einstand: 30, kurs: 40, kursDatum: d, kaufdatum: '2025-06-02' },
    { id: 'd6', titel: 'UBS ETF (CH) Gold', isin: 'CH0106027193', ticker: 'AUUSI', baustein: 'gold', typ: 'etf', kategorie: '', thema: '', schweiz: false, waehrung: 'CHF', stueck: 250, einstand: 80, kurs: 85, kursDatum: d, kaufdatum: '2024-11-10' },
  ];
  s.lastRebalance = '2026-06-30';
  s.monatlichEinzahlung = 2000;
  s.ks36 = { startbestandJahr: 380000, umsatzJahr: 40000, reineinkommen: 180000, realisierteGewinne: 12000, fremdkapital: false, derivate: 'keine', jahr: 2026 };
  s.journal = { entries: [
    { id: 'j1', typ: 'kauf', date: '2025-06-02', titel: 'Beispiel Quantum Inc. (Wette)', isin: '', ticker: 'BSPQ', expectation: 'Die These trägt, wenn der Auftragseingang zwei Jahre wächst.', preMortem: 'Gescheitert, weil der Hype schneller war als der Umsatz und ich zu spät ausgestiegen bin.', review6: null, review12: null },
    { id: 'j2', typ: 'taktik', date: '2026-10-01', until: '2026-12-31', titel: 'Liquidität etwas höher parkieren', expectation: 'Bis Jahresende zurück auf das Zielband, sofern kein weiterer Schock kommt.', closed: false },
  ] };
  return s;
}

