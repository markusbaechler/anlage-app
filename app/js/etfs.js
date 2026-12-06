// ETF-Vorschläge. Daten: justETF (justetf.com/ch), abgerufen am 06.12.2026.
// Fondsgrösse in Mio. CHF gemäss justETF. Spread und SIX-Handelsvolumen sind NICHT verifiziert.
// Vorschlag, editierbar in Einstellungen. Keine Anlageberatung.
const Q = 'justETF, abgerufen 06.12.2026';
export const ETF_KRITERIEN = [
  'Liquide: grosse Fonds (Fondsvolumen idealerweise über 1 Mrd., Minimum mehrere hundert Mio.), enge Spreads, gutes Handelsvolumen an der SIX.',
  'Günstig: tiefe Gesamtkostenquote (TER); breite Markt-ETF idealerweise ≤ 0.20 % p.a., Gold-ETF ebenfalls tief.',
  'Handel an der SIX Swiss Exchange, wenn möglich in CHF (spart Wechselkursspesen bei Saxo).',
  'Physische Replikation, bei Gold physisch hinterlegt.',
];
export const DEFAULT_ETFS = [
  { key: 'welt', rolle: 'welt', name: 'UBS Core MSCI World UCITS ETF USD acc', isin: 'IE00BD4TXV59', ticker: 'WRDUSW', whg: 'CHF', ter: 0.06, groesse: 11667, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false,
    hinweis: 'Rund 1\'500 Titel aus 23 Industrieländern; enthält selbst ca. 2–3 % Schweiz. Alternative: iShares Core MSCI World (IE00B4L5Y983, SWDA, TER 0.20 %, CHF 120.8 Mrd., an der SIX nur in USD).' },
  { key: 'schweiz', rolle: 'schweiz', name: 'iShares Core SPI (CH)', isin: 'CH0237935652', ticker: 'CHSPI', whg: 'CHF', ter: 0.10, groesse: 6542, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: true,
    hinweis: 'Gesamter Schweizer Aktienmarkt (SPI), ausschüttend.' },
  { key: 'gold', rolle: 'gold', name: 'UBS ETF (CH) Gold (USD) A-dis', isin: 'CH0106027193', ticker: 'AUUSI', whg: 'CHF', ter: 0.23, groesse: 4407, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false,
    hinweis: 'Physisch hinterlegt, an der SIX auch in CHF handelbar. Alternativen: Swisscanto (CH) Gold ETF EA CHF (CH0139101593, ZGLD, TER 0.40 %, CHF 5.8 Mrd.); iShares Gold (CH) (CH0104136236, CSGOLD, TER 0.19 %, CHF 1.2 Mrd., an der SIX nur USD).' },
  // Themen-ETF (Platzhalter für «Eigene Ideen», bis Etappe 2 Einzeltitel bringt)
  { key: 'th-energie', rolle: 'thema', thema: 'Energie', name: 'iShares Global Clean Energy Transition UCITS ETF USD (Dist)', isin: 'IE00B1XNHC34', ticker: 'INRG', whg: 'USD', ter: 0.65, groesse: 2197, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'TER hoch (typisch für Themen-ETF). An der SIX in USD.' },
  { key: 'th-gesundheit', rolle: 'thema', thema: 'Gesundheit', name: 'Xtrackers MSCI World Health Care UCITS ETF 1C', isin: 'IE00BM67HK77', ticker: 'XDWH', whg: 'CHF', ter: 0.25, groesse: 3714, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'Breiter Gesundheitssektor, an der SIX in CHF.' },
  { key: 'th-quanten', rolle: 'thema', thema: 'Quantencomputing', name: 'VanEck Quantum Computing UCITS ETF A', isin: 'IE0007Y8Y157', ticker: 'QNTM', whg: 'CHF', ter: 0.55, groesse: 629, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'Unter 1 Mrd., Minimum (mehrere hundert Mio.) erfüllt. Junger, schwankungsreicher Fonds.' },
  { key: 'th-nahrung', rolle: 'thema', thema: 'Nahrung', name: 'Rize Sustainable Future of Food UCITS ETF', isin: 'IE00BLRPQH31', ticker: 'ESSN', whg: 'CHF', ter: 0.45, groesse: 48, quelle: Q, verifiziert: true, kriterienOk: false, aktiv: false, schweiz: false, hinweis: 'Erfüllt die Kriterien NICHT (nur ca. CHF 48 Mio.). iShares Agribusiness (IE00B6R52143) ist an der SIX nicht kotiert. Anteil bleibt im Basisplan geparkt, bis eine Lösung gefunden ist.' },
  { key: 'th-wasser', rolle: 'thema', thema: 'Wasser', name: 'iShares Global Water UCITS ETF', isin: 'IE00B1TXK627', ticker: 'IH2O', whg: 'USD', ter: 0.65, groesse: 1867, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'TER hoch. An der SIX in USD.' },
  { key: 'th-robotik', rolle: 'thema', thema: 'Robotik, Drohnen, humanoide Roboter', name: 'iShares Automation & Robotics UCITS ETF', isin: 'IE00BYZK4552', ticker: 'RBOT', whg: 'USD', ter: 0.40, groesse: 4129, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'An der SIX in USD.' },
  { key: 'th-qualitaet', rolle: 'thema', thema: 'Solide Titel (Qualitätsaktien)', name: 'iShares Edge MSCI World Quality Factor UCITS ETF (Acc)', isin: 'IE00BP3QZ601', ticker: 'IWQU', whg: 'USD', ter: 0.25, groesse: 5589, quelle: Q, verifiziert: true, kriterienOk: true, aktiv: true, schweiz: false, hinweis: 'An der SIX in USD.' },
];
