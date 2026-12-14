#!/usr/bin/env python3
# Erzeugt tests/fixtures/saxo-testbericht.pdf: einen FREI ERFUNDENEN Bericht im Layout des Saxo-
# «Transaktions- und Saldenbericht» (A4 quer). Alle Zahlen, Konto- und Positionsnummern sind erfunden.
# Keine echten Kundendaten. Aufruf: python3 tests/fixtures/make-saxo-testbericht.py
import os
W, H = 841.9, 595.3
HELV = {c: 556 for c in '0123456789'}
HELV.update({',': 278, '.': 278, '-': 333, ' ': 278, '%': 889, '/': 278, ':': 278, '(': 333, ')': 333, '@': 1015})
def width(s, size):
    return sum(HELV.get(ch, 600 if ch.isupper() else 520) for ch in s) * size / 1000.0

class Page:
    def __init__(self): self.ops = []
    def t(self, x, y, s, size=7, right=False):
        if right: x = x - width(s, size)
        e = s.encode('cp1252').replace(b'\\', b'\\\\').replace(b'(', b'\\(').replace(b')', b'\\)')
        self.ops.append(b'BT /F1 %.1f Tf %.2f %.2f Td (' % (size, x, y) + e + b') Tj ET')

def fmt(n, dec=2):
    neg = n < 0; n = abs(n)
    s = ('%.' + str(dec) + 'f') % n
    i, _, f = s.partition('.')
    i = '{:,}'.format(int(i)).replace(',', '.')
    return ('-' if neg else '') + i + (',' + f if dec else '')

KUNDE = 'CH-99999123'; KONTO = '11111/999123'
ZR = '01-Jan-2026 - 30-Nov-2026'
pages = []
def footer(p, n, total):
    p.t(22.8, 30.2, 'Saxo Bank CH / Testweg 1 / 8000 Zürich / Switzerland', 8)
    p.t(636, 30.4, KUNDE, 8); p.t(751, 30.4, 'Berichtszeitraum', 8)
    p.t(633, 21.0, 'Währung: CHF', 8); p.t(713, 21.1, ZR, 8)
    p.t(400, 10.3, 'Seite %d von %d' % (n, total), 8); p.t(605, 11.3, 'Konten: ' + KONTO, 8); p.t(714, 11.9, 'Generiert um: 02-Dez-2026', 8)

# Seite 1: Deckblatt
p = Page(); pages.append(p)
p.t(330, 540, 'TESTDATEN - frei erfunden, kein echtes Konto', 10)
p.t(330, 520, KUNDE + ' - 99999123', 10)
p.t(330, 500, 'Transaktions- und Saldenbericht', 14)
p.t(330, 480, 'Berichtszeitraum: ' + ZR, 10)
p.t(330, 465, 'Generiert um: 02-Dez-2026 08:15:00 (W. Europe Standard Time)', 10)

# Positionen (erfunden)
POS = [
  # name lines, isin, symbol, posId, ccy, qty, fx, open, cur, group
  (['UBS Core MSCI World', 'UCITS ETF (ISIN:', 'IE00BD4TXV59)'], 'WRDUSW:xswx', '1000000001', 'CHF', 200, 1.0, 30.10, 31.05, 'ETF'),
  (['Vanguard FTSE Global', 'All-Cap UCITS ETF', '(ISIN: IE000VAHT5T0)'], 'VALL:xswx', '1000000002', 'USD', 2000, 0.88, 4.50, 4.70, 'ETF'),
  (['Amundi Stoxx Europe 600', 'UCITS ETF (ISIN:', 'LU0908500753)'], 'MEUD:xpar', '1000000003', 'EUR', 40, 0.93, 245.00, 250.00, 'ETF'),
  (['UBS ETF (CH) Gold', '(ISIN: CH0106027193)'], 'AUUSI:xswx', '1000000004', 'CHF', 50, 1.0, 118.00, 120.00, 'ETF'),
  (['Nestle SA', '(ISIN: CH0038863350)'], 'NESN:xswx', '1000000005', 'CHF', 10, 1.0, 90.00, 88.00, 'AKTIE'),
]
GV = {'WRDUSW:xswx': 190.00, 'VALL:xswx': 397.00, 'MEUD:xpar': 180.00, 'AUUSI:xswx': 100.00, 'NESN:xswx': -20.00}
def pos_header(p, y=360.4):
    for x, s in [(28.4, 'Instrument'), (121.8, 'Symbol'), (177.1, 'Positions-ID'), (378.7, 'Menge'), (424.9, 'Umrechnungskurs'), (501.9, 'Eröffnungspreis'), (576.1, 'Aktueller Preis'), (735.4, 'G/V'), (786.4, 'Marktwert')]: p.t(x, y, s)
    for x, s in [(233.8, 'Instrumentenwä'), (304.4, 'Datum der'), (631.1, 'Kursänderung in')]: p.t(x, y + 6, s)
    for x, s in [(250.7, 'hrung'), (304.0, 'Eröffnung'), (681.1, '%')]: p.t(x, y - 6.1, s)
def pos_row(p, y, r):
    names, sym, pid, ccy, qty, fx, op, cur, _ = r
    val = round(qty * cur * fx, 2); pct = (cur / op - 1) * 100
    top = y + 12 * (len(names) - 1) / 2
    for i, nm in enumerate(names): p.t(28.4, top - 12 * i + (0 if len(names) % 2 else -6), nm)
    p.t(117.5, y, sym); p.t(177.1, y, pid); p.t(253.3, y, ccy); p.t(300.5, y, '15-Mär-2026')
    p.t(401, y, fmt(qty, 0), right=True); p.t(487, y, fmt(fx, 4), right=True); p.t(556, y, fmt(op, 4), right=True); p.t(625, y, fmt(cur, 4), right=True)
    p.t(687, y, fmt(pct, 2) + ' %', right=True); p.t(747, y, fmt(GV[sym]), right=True); p.t(820, y, fmt(val), right=True)
    return val

# Seite 3+4: Bestände über zwei Seiten
p3 = Page(); p4 = Page()
for pg in (p3, p4):
    pg.t(26, 559.4, 'Bestände -', 24); pg.t(168.7, 559.4, '(' + KONTO + '), CHF', 24); pg.t(26, 542.7, 'Ab', 8); pg.t(26, 532.1, '30-Nov-2026', 8)
p3.t(28.4, 467.3, 'Einführung', 16); p3.t(28.4, 455.5, 'In diesem Bereich werden alle Ihre aktuellen offenen Positionen in Kontowährung angezeigt.', 9)
p3.t(28.4, 393.1, 'Börsengehandelte Produkte (ETF, ETC, ETN)', 18)
pos_header(p3)
total_val = 0; total_gv = 0
y = 324.3
for r in POS[:3]:
    total_val += pos_row(p3, y, r); total_gv += GV[r[1]]; y -= 40
p4.t(28.4, 470, 'Börsengehandelte Produkte (ETF, ETC, ETN)', 18)
pos_header(p4, 440)
total_val += pos_row(p4, 405, POS[3]); total_gv += GV[POS[3][1]]
etf_val = total_val; etf_gv = total_gv
p4.t(28.4, 370, 'Gesamt', 8)
for x in (133.2, 195.3, 259.4, 319.4, 398.3, 484.4, 553.5, 622.6, 684.7): p4.t(x, 370, '-', 8)
p4.t(747, 370, fmt(etf_gv), 8, right=True); p4.t(820, 370, fmt(etf_val), 8, right=True)
p4.t(28.4, 330, 'Aktien', 18)
pos_header(p4, 300)
v = pos_row(p4, 265, POS[4]); total_val += v; total_gv += GV[POS[4][1]]
p4.t(28.4, 230, 'Gesamt', 8)
p4.t(747, 230, fmt(GV[POS[4][1]]), 8, right=True); p4.t(820, 230, fmt(v), 8, right=True)

# Transaktionen (neueste zuerst)
TX = [
  # date, valuta, id, produkt, instr lines, ccy, event lines, oc, qty, kurs, fx, realised, betrag, kosten, gesamt
  ('20-Nov-2026', '20-Nov-2026', '-', 'Barmittel', ['Nestle SA'], 'CHF', ['Bardividende'], '', None, 0, 1.0, None, 30.00, 0, 0),
  ('10-Okt-2026', '14-Okt-2026', '2000000006', 'Aktie', ['Nestle SA'], 'CHF', ['Kauf 10 @', '90,00 CHF'], 'To-Open', 10, 90.00, 1.0, None, -905.68, -5.68, -5.68),
  ('05-Sep-2026', '09-Sep-2026', '2000000005', 'ETF', ['UBS ETF (CH)', 'Gold'], 'CHF', ['Verkauf 10 @', '125,00 CHF'], 'To-Close', -10, 125.00, 1.0, 70.00, 1244.06, -5.94, -5.94),
  ('15-Mär-2026', '17-Mär-2026', '2000000004', 'ETF', ['UBS ETF (CH)', 'Gold'], 'CHF', ['Kauf 60 @', '118,00 CHF'], 'To-Open', 60, 118.00, 1.0, None, -7090.31, -10.31, -10.31),
  ('15-Mär-2026', '17-Mär-2026', '2000000003', 'ETF', ['Amundi Stoxx', 'Europe 600 UCITS', 'ETF'], 'EUR', ['Kauf 40 @', '245,00 EUR'], 'To-Open', 40, 245.00, 0.94, None, -9230.82, -18.82, -41.85),
  ('15-Mär-2026', '17-Mär-2026', '2000000002', 'ETF', ['Vanguard FTSE', 'Global All-Cap', 'UCITS ETF'], 'USD', ['Kauf 2000 @', '4,50 USD'], 'To-Open', 2000, 4.50, 0.875, None, -7891.81, -16.81, -36.50),
  ('15-Mär-2026', '17-Mär-2026', '2000000001', 'ETF', ['UBS Core MSCI', 'World UCITS ETF'], 'CHF', ['Kauf 200 @', '30,10 CHF'], 'To-Open', 200, 30.10, 1.0, None, -6034.03, -14.03, -14.03),
  ('01-Feb-2026', '01-Feb-2026', '-', 'Barmittel', [], 'CHF', ['Einlage'], '', None, 0, 1.0, None, 60000.00, 0, 0),
]
def tx_header(p, y=422.1):
    for x, s in [(285, 'Instrumenten'), (392, 'Eröffnung/Sc'), (613, 'Realisierte'), (666, 'Gebuchter'), (712, 'Gebuchte'), (755, 'Gesamtkoste')]: p.t(x, y + 6, s)
    for x, s in [(28, 'Trade-Datum'), (87, 'Valuta'), (128, 'Trade-ID'), (173, 'Produkt'), (227, 'Instrument'), (342, 'Ereignistyp'), (457, 'Menge'), (514, 'Kurs'), (535, 'Umrechnungskurs')]: p.t(x, y, s)
    for x, s in [(292, 'währung'), (405, 'hluss'), (636, 'G/V'), (679, 'Betrag'), (716, 'Kosten'), (795, 'n')]: p.t(x, y - 6, s)
def tx_row(p, y, t):
    d, v, tid, prod, instr, ccy, ev, oc, qty, kurs, fx, real, bet, kos, ges = t
    p.t(28, y, d); p.t(77, y, v); p.t(122 if tid != '-' else 141, y, tid); p.t(180 if prod in ('ETF',) else 173, y, prod)
    top = y + 12 * (len(instr) - 1) / 2
    for i, nm in enumerate(instr): p.t(220, top - 12 * i + 4 * (len(instr) % 2 == 0), nm)
    p.t(299, y, ccy)
    etop = y + 6 * (len(ev) - 1)
    for i, e in enumerate(ev): p.t(340, etop - 12 * i, e)
    if oc: p.t(400, y, oc)
    p.t(480, y, fmt(qty, 0) if qty is not None else '-', right=True); p.t(533, y, fmt(kurs, 3), right=True); p.t(580, y, fmt(fx, 4), right=True)
    p.t(650, y, fmt(real) if real is not None else '-', right=True); p.t(700, y, fmt(bet), right=True)
    p.t(740, y, fmt(kos) if kos else '0', right=True); p.t(800, y, fmt(ges) if ges else '0', right=True)
p5 = Page(); p6 = Page()
for pg in (p5, p6):
    pg.t(26, 559.4, 'Transaktionen -', 24); pg.t(200, 559.4, '(' + KONTO + '), CHF', 24); pg.t(26, 542.7, 'Berichtszeitraum', 8); pg.t(26, 532.1, '01-Jan-2026 an 30-Nov-2026', 8)
tx_header(p5)
tsum = lambda k: round(sum((t[k] or 0) for t in TX), 2)
p5.t(28, 387.4, 'Gesamt', 8)
for x in (96, 141, 185, 244, 306, 360, 413, 477, 528, 565): p5.t(x, 387.4, '-', 8)
p5.t(650, 387.4, fmt(tsum(11)), 8, right=True); p5.t(700, 387.4, fmt(tsum(12)), 8, right=True); p5.t(740, 387.4, fmt(tsum(13)), 8, right=True); p5.t(800, 387.4, fmt(tsum(14)), 8, right=True)
y = 353.9
for t in TX[:5]:
    tx_row(p5, y, t); y -= 48
tx_header(p6, 470)
y = 420
for t in TX[5:]:
    tx_row(p6, y, t); y -= 48

# Kontostand-Übersicht (Seite 2)
cash_end = tsum(12)
kontowert = round(cash_end + total_val, 2)
p2 = Page()
p2.t(26, 559.4, 'Kontostand - Übersicht', 24); p2.t(26, 542.7, 'Berichtszeitraum', 8); p2.t(26, 532.1, '01-Jan-2026 an 30-Nov-2026', 8)
p2.t(28.4, 400, 'Konto-ID', 7); p2.t(110, 400, 'Konto', 7); p2.t(160, 400, 'Ccy', 7); p2.t(220, 400, 'Barguthaben', 7); p2.t(300, 400, 'Kontowert', 7)
row1 = [0, 0, 0, 0, cash_end, 0, total_val, kontowert, 0]
xs = [250, 320, 390, 455, 540, 610, 680, 745, 815]
for lab, yy in ((KONTO, 360), ('Gesamt', 330)):
    p2.t(28.4, yy, lab, 8)
    if lab == 'Gesamt': p2.t(120, yy, '-', 8)
    p2.t(160, yy, 'CHF', 8)
    for x, v in zip(xs, row1): p2.t(x, yy, fmt(v), 8, right=True)
row2 = [60000.00, kontowert, 30.00, tsum(13), 70.00, round(kontowert - 60000, 2)]
xs2 = [260, 360, 450, 540, 640, 740]
for lab, yy in ((KONTO, 220), ('Gesamt', 190)):
    p2.t(28.4, yy, lab, 8)
    if lab == 'Gesamt': p2.t(120, yy, '-', 8)
    p2.t(160, yy, 'CHF', 8)
    for x, v in zip(xs2, row2): p2.t(x, yy, fmt(v), 8, right=True)

# Buchungsnachweis (Seite 7)
p7 = Page()
p7.t(26, 559.4, 'Buchungsnachweis -', 24); p7.t(250, 559.4, '(' + KONTO + '), CHF', 24)
p7.t(30, 470, 'Produkt', 7); p7.t(200, 470, 'Typ', 7); p7.t(400, 470, 'Debit', 7); p7.t(540, 470, 'Kredit', 7); p7.t(690, 470, 'Gesamt', 7)
BU = [
  (['Börsengehandelte Produkte (ETF,', 'ETC, ETN)'], ['Aktienbetrag'], -30187.00, 1250.00),
  (['Aktien'], ['Aktienbetrag'], -900.00, None),
  (['Bar'], ['Barbetrag'], None, 60000.00),
  (['Aktien'], ['Bardividende'], None, 30.00),
  (['Börsengehandelte Produkte (ETF,', 'ETC, ETN)'], ['Provision'], -30.00, None),
  (['Börsengehandelte Produkte (ETF,', 'ETC, ETN)'], ['Schweizerische Stempelgebühr', 'Ausland'], -34.66, None),
  (['Börsengehandelte Produkte (ETF,', 'ETC, ETN)'], ['Schweizerische Stempelgebühr', 'Inland'], -6.93, None),
]
deb = round(sum(b[2] or 0 for b in BU), 2); kre = round(sum(b[3] or 0 for b in BU), 2)
p7.t(30, 440, 'Gesamt', 8); p7.t(200, 440, '-', 8); p7.t(440, 440, fmt(deb), 8, right=True); p7.t(580, 440, fmt(kre), 8, right=True); p7.t(730, 440, fmt(round(deb + kre, 2)), 8, right=True)
y = 405
for prod, typ, d, k in BU:
    for i, s in enumerate(prod): p7.t(30, y + 6 * (len(prod) - 1) - 12 * i, s)
    for i, s in enumerate(typ): p7.t(200, y + 6 * (len(typ) - 1) - 12 * i, s)
    p7.t(440, y, fmt(d) if d is not None else '-', right=True); p7.t(580, y, fmt(k) if k is not None else '-', right=True); p7.t(730, y, fmt(round((d or 0) + (k or 0), 2)), right=True)
    y -= 32
p7.t(30, y - 10, 'Nicht gebuchte Rückstellungen ab 30-Nov-2026', 10)
p7.t(30, y - 30, 'Keine Daten für den ausgewählten Zeitraum', 8)

pages = [pages[0], p2, p3, p4, p5, p6, p7]
for i, pg in enumerate(pages): footer(pg, i + 1, len(pages))

# PDF schreiben
objs = []
def obj(b): objs.append(b); return len(objs)
font = obj(b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
pages_id = len(objs) + 1 + 2 * len(pages)
kids = []
for pg in pages:
    data = b'\n'.join(pg.ops)
    c = obj(b'<< /Length %d >>\nstream\n' % len(data) + data + b'\nendstream')
    kids.append(obj(b'<< /Type /Page /Parent %d 0 R /MediaBox [0 0 841.9 595.3] /Contents %d 0 R /Resources << /Font << /F1 %d 0 R >> >> >>' % (pages_id, c, font)))
assert obj(b'<< /Type /Pages /Kids [' + b' '.join(b'%d 0 R' % k for k in kids) + b'] /Count %d >>' % len(kids)) == pages_id
cat = obj(b'<< /Type /Catalog /Pages %d 0 R >>' % pages_id)
info = obj(b'<< /Title (TESTDATEN Saxo-Layout, frei erfunden) /Producer (anlage-app tests) >>')
out = bytearray(b'%PDF-1.4\n')
offs = []
for i, b in enumerate(objs):
    offs.append(len(out)); out += b'%d 0 obj\n' % (i + 1) + b + b'\nendobj\n'
x = len(out)
out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objs) + 1) + b''.join(b'%010d 00000 n \n' % o for o in offs)
out += b'trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objs) + 1, cat, info, x)
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saxo-testbericht.pdf')
open(dst, 'wb').write(bytes(out))
print('geschrieben:', dst, 'Kontowert', kontowert, 'Cash', cash_end, 'Positionen', round(total_val, 2))
