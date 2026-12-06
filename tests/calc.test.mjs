import assert from 'node:assert/strict';
import * as C from '../app/js/calc.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
const S = C.defaultSettings();
const fx = { rates: { USD: 0.85, EUR: 0.93 } };

t('Format CHF', () => {
  assert.equal(C.fmtCHF(500000), "CHF 500'000");
  assert.equal(C.fmtNum(-1234.5, 2), "−1'234.50");
  assert.equal(C.fmtDate('2027-01-05'), '05.01.2027');
});
t('parseNum', () => {
  assert.equal(C.parseNum("1'234.50"), 1234.5);
  assert.equal(C.parseNum('1.234,50'), 1234.5);
  assert.equal(C.parseNum('1,234.50'), 1234.5);
  assert.equal(C.parseNum('12,5'), 12.5);
  assert.equal(C.parseNum('(100)'), -100);
  assert.equal(C.parseNum('CHF 2 000'), 2000);
  assert.equal(C.parseNum(''), null);
});
t('waterfill: am stärksten untergewichtet zuerst', () => {
  const r = C.waterfill(100, [{ key: 'a', cur: 0, w: 50 }, { key: 'b', cur: 100, w: 50 }]);
  assert.equal(Math.round(r.a), 100); assert.equal(Math.round(r.b), 0);
  const r2 = C.waterfill(300, [{ key: 'a', cur: 0, w: 50 }, { key: 'b', cur: 100, w: 50 }]);
  assert.equal(Math.round(r2.a), 200); assert.equal(Math.round(r2.b), 100);
  const sum = Object.values(C.waterfill(1234, [{ key: 'a', cur: 10, w: 1 }, { key: 'b', cur: 70, w: 3 }, { key: 'c', cur: 0, w: 2 }])).reduce((s, x) => s + x, 0);
  assert.ok(Math.abs(sum - 1234) < 1e-6);
});
t('drain: übergewichtet zuerst', () => {
  const r = C.drain(50, [{ key: 'a', cur: 200, w: 50 }, { key: 'b', cur: 100, w: 50 }]);
  assert.equal(Math.round(r.a), 50); assert.equal(Math.round(r.b), 0);
});
const base = () => ({ settings: C.defaultSettings(), fx, liquiditaet: 25000, positions: [
  { id: '1', titel: 'Welt', baustein: 'basis', typ: 'etf', schweiz: false, waehrung: 'CHF', stueck: 400, kurs: 100, einstand: 90 },
  { id: '2', titel: 'SPI', baustein: 'basis', typ: 'etf', schweiz: true, waehrung: 'CHF', stueck: 100, kurs: 100 },
  { id: '3', titel: 'Aktie US', baustein: 'ideen', typ: 'aktie', kategorie: 'kern', thema: 'Robotik', schweiz: false, waehrung: 'USD', stueck: 100, kurs: 100 },
  { id: '4', titel: 'Gold', baustein: 'gold', typ: 'etf', waehrung: 'CHF', stueck: 50, kurs: 100 },
]});
t('Status: Anteile, Schweiz, Limiten, Stress', () => {
  const st = C.computeStatus(base());
  assert.equal(st.by.basis, 50000); assert.equal(st.by.ideen, 8500); assert.equal(st.by.gold, 5000);
  assert.equal(st.total, 88500);
  assert.ok(Math.abs(st.chShare - 10000 / 58500 * 100) < 1e-9);
  const kern = st.limits.find(l => l.typ === 'kern');
  assert.equal(kern.level, 'rot'); // 9.6 % > 3 %
  assert.ok(Math.abs(kern.excessCHF - (8500 - 0.03 * 88500)) < 1e-6);
  assert.ok(Math.abs(st.risk.loss - (-58500 * 0.5 / 88500 * 100)) < 1e-9);
  assert.equal(st.positions[0].gv, 4000);
});
t('Stress bei Zielaufteilung ≈ −35 % → gelb', () => {
  const r = C.stress({ basis: 50, ideen: 20, liq: 25, gold: 5 }, 100, S.limits);
  assert.equal(Math.round(r.loss), -35); assert.equal(r.level, 'gelb');
});
t('Einzahlung verteilt auf untergewichtete Bausteine', () => {
  const by = { basis: 50000, ideen: 0, liq: 25000, gold: 5000 };
  const r = C.rebalanceBausteine(by, S.targets, 'einzahlung', 10000);
  assert.ok(r.flows.ideen > 9999); assert.ok(r.flows.basis < 1);
  const s = Object.values(r.flows).reduce((a, b) => a + b, 0); assert.ok(Math.abs(s - 10000) < 1e-6);
});
t('Ordentlich: ausserhalb Band → Ziel, Ausgleich Liquidität', () => {
  const by = { basis: 60, ideen: 10, liq: 25, gold: 5 };
  const r = C.rebalanceBausteine(by, S.targets, 'ordentlich', 0);
  assert.ok(Math.abs(r.after.basis - 50) < 1e-9); assert.ok(Math.abs(r.after.ideen - 20) < 1e-9);
  assert.ok(Math.abs(r.after.liq - 25) < 1e-9);
  const sum = Object.values(r.after).reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum - 100) < 1e-9);
});
t('Ordentlich: alles im Band → keine Flüsse', () => {
  const r = C.rebalanceBausteine({ basis: 52, ideen: 18, liq: 25, gold: 5 }, S.targets, 'ordentlich', 0);
  for (const b of C.BAUSTEINE) assert.ok(Math.abs(r.flows[b]) < 1e-9);
});
t('Ordentlich: Liquidität zu tief → Verkauf aus Übergewicht', () => {
  const r = C.rebalanceBausteine({ basis: 54, ideen: 29, liq: 10, gold: 7 }, S.targets, 'ordentlich', 0);
  assert.ok(Math.abs(r.after.liq - 25) < 1e-9);
  assert.ok(r.flows.ideen < 0);
});
t('Aufbauplan 500k / 12 Monate monatlich', () => {
  const p = C.buildPlan({ kapital: 500000, monatlich: 0, dauer: 12, rhythmus: 'monatlich', start: '2027-01-15' }, S.targets);
  assert.equal(p.tranches.length, 12);
  assert.equal(p.tranches[11].datum, '2027-12-15');
  assert.ok(Math.abs(p.endInvested - 375000) < 0.1);
  const t1 = p.tranches[0];
  assert.ok(Math.abs(t1.invest - 31250) < 0.01);
  assert.ok(Math.abs(t1.bausteine.basis - 31250 * 50 / 75) < 0.01);
  assert.ok(Math.abs(t1.bausteine.gold - 31250 * 5 / 75) < 0.01);
});
t('Aufbauplan quartalsweise mit Einzahlungen', () => {
  const p = C.buildPlan({ kapital: 400000, monatlich: 2000, dauer: 12, rhythmus: 'quartalsweise', start: '2027-01-31' }, S.targets);
  assert.equal(p.tranches.length, 4);
  assert.equal(p.tranches[1].datum, '2027-04-30');
  assert.ok(Math.abs(p.endInvested - 0.75 * (400000 + 24000)) < 0.1);
  assert.equal(p.tranches[0].einzahlung, 6000);
});
t('Aufbauplan mit Bestand: füllt Untergewicht zuerst', () => {
  const p = C.buildPlan({ kapital: 100000, monatlich: 0, dauer: 1, rhythmus: 'monatlich', start: '2027-01-01' }, S.targets, { basis: 50000, ideen: 0, gold: 0 });
  // Ziel investiert = 0.75*150000 = 112500 → +62500; Ideen 30000, Gold 7500, Basis 25000
  const b = p.tranches[0].bausteine;
  assert.ok(Math.abs(b.ideen - 30000) < 0.1 && Math.abs(b.gold - 7500) < 0.1 && Math.abs(b.basis - 25000) < 0.1);
});
t('Tranche → ETFs: Schweiz 20 % der Aktien, Ideen geparkt', () => {
  const etfs = { welt: { key: 'w' }, schweiz: { key: 'c' }, gold: { key: 'g' }, themen: [{ key: 't1', aktiv: true, kriterienOk: true, thema: 'X' }] };
  const tr = { bausteine: { basis: 50000, ideen: 20000, gold: 5000 } };
  const it = C.trancheItems(tr, etfs, 20, true);
  const get = (k, b) => it.filter(i => i.etfKey === k && (!b || i.baustein === b)).reduce((s, i) => s + i.chf, 0);
  assert.equal(get('c'), 14000); assert.equal(get('w', 'basis'), 36000); assert.equal(get('w', 'ideen'), 20000); assert.equal(get('g'), 5000);
  const it2 = C.trancheItems(tr, etfs, 20, false);
  assert.equal(it2.find(i => i.etfKey === 't1').chf, 20000);
});
t('toOrders: Stück abgerundet, Verkäufe begrenzt', () => {
  const st = C.computeStatus(base());
  const o = C.toOrders({ basis: 1050, ideen: -850, gold: 0, liq: 0 }, st, fx, null);
  const w = o.find(x => x.titel === 'Welt'); assert.equal(w.stueck, Math.floor(840 / 100));
  const a = o.find(x => x.titel === 'Aktie US'); assert.equal(a.stueck, -10); assert.equal(a.aktion, 'Verkaufen');
});
t('limitOrders: Kürzen auf Limite', () => {
  const st = C.computeStatus(base());
  const o = C.limitOrders(st, fx);
  assert.equal(o.length, 1); assert.equal(o[0].aktion, 'Kürzen');
  assert.equal(o[0].stueck, -Math.ceil((8500 - 2655) / 85));
});
t('Drawdown', () => { assert.equal(Math.round(C.drawdown(100, 79)), -21); assert.equal(C.drawdown(0, 1), null); });
console.log(`\n${n} Tests bestanden`);
