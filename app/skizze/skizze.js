// Skizze: vier Bereiche, ein Schritt pro Bildschirm. Nutzt die echten öffentlichen Datendateien
// und die Rechenmodule der App (lesend). Persönliches liegt nur im localStorage unter «anlage-skizze-v1».
import * as C from '../js/calc.js';
import * as A from '../js/analyse.js';
import * as BL from '../js/bl.js';
import * as E from '../js/entdecken.js';
import { emptyState } from '../js/store.js';
import { AREAS, MAPPING } from './mapping.js';

const { fmtCHF, fmtNum, fmtPct, fmtDate } = C;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, el = document) => el.querySelector(s);
const J = n => fetch(new URL('../data/' + n, import.meta.url)).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); });

// ---------- Daten ----------
const [kurse, thesen, ideas, entRaw, lage, look, stress, ann] = await Promise.all([
  J('kurse.json'), J('thesen-status.json'), J('ideas.json'), J('entdecken-2026-12.json'), J('lagebild-2026-12.json'),
  J('etf-lookthrough-2026-12.json'), J('stress-szenarien-2026-12.json'), J('bl-annahmen-2026-12.json').catch(() => null),
]);
const ent = E.normalize(entRaw);
const quoteBy = new Map();
for (const q of kurse.quotes) for (const k of [q.requestedTicker, q.yahooTicker, q.resolvedTicker, q.isin]) if (k) quoteBy.set(String(k).toUpperCase(), q);
const quote = k => quoteBy.get(String(k || '').toUpperCase());
const nowIso = new Date().toISOString().slice(0, 10);
const TODAY = nowIso > kurse.stand ? nowIso : kurse.stand;
const daysUntil = iso => Math.round((new Date(iso + 'T00:00:00Z') - new Date(TODAY + 'T00:00:00Z')) / 864e5);

// ---------- Persönlicher Zustand (nur localStorage) ----------
const KEY = 'anlage-skizze-v1';
const S = (() => { try { return { fach: false, helusChecked: {}, monthDone: null, journal: [], watch: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { fach: false, helusChecked: {}, monthDone: null, journal: [], watch: [] }; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ignore */ } };

// ---------- Beispiel-Depot: echte Kurse (Yahoo), erfundene Stückzahlen ----------
function exampleState() {
  const s = emptyState();
  s.fx = { rates: { USD: kurse.fx.USD, EUR: kurse.fx.EUR, JPY: kurse.fx.JPY }, date: kurse.stand, quelle: 'Yahoo Finance (inoffiziell), ' + fmtDate(kurse.stand) };
  s.liquiditaet = 95000;
  s.lastRebalance = '2026-06-30';
  s.monatlichEinzahlung = 2000;
  s.settings.vermoegenZiel = 500000;
  s.ks36 = { startbestandJahr: 380000, umsatzJahr: 40000, reineinkommen: 180000, realisierteGewinne: 12000, fremdkapital: false, derivate: 'keine', jahr: 2026 };
  const add = (id, titel, isin, ticker, baustein, typ, kat, thema, ch, key, targetCHF, kaufdatum, stk) => {
    const q = quote(key); if (!q) return;
    const rate = q.currency === 'CHF' ? 1 : (s.fx.rates[q.currency] || 1);
    s.positions.push({ id, titel, isin, ticker, baustein, typ, kategorie: kat, thema, schweiz: ch, waehrung: q.currency, stueck: stk || Math.max(1, Math.round(targetCHF / (q.price * rate))), einstand: Math.round(q.price * 0.93 * 100) / 100, kurs: q.price, kursDatum: q.date, kaufdatum });
  };
  add('e1', 'UBS Core MSCI World UCITS ETF', 'IE00BD4TXV59', 'WRDUSW', 'basis', 'etf', '', '', false, 'IE00BD4TXV59', 165000, '2024-03-15');
  add('e2', 'UBS Core SPI ETF CHF', 'CH0131872431', 'SPICHA', 'basis', 'etf', '', '', true, 'CH0131872431', 45000, '2024-06-01');
  add('e3', 'UBS ETF (CH) Gold', 'CH0106027193', 'AUUSI', 'gold', 'etf', '', '', false, 'CH0106027193', 21000, '2024-11-10');
  add('e4', 'Xtrackers MSCI World Health Care ETF', 'IE00BM67HK77', 'XDWH', 'ideen', 'etf', '', 'Gesundheit', false, 'IE00BM67HK77', 28000, '2025-02-10');
  add('e5', 'iShares Global Infrastructure ETF', 'IE00B1FZS467', 'INFR', 'ideen', 'etf', '', 'Stromnetze und Elektrifizierung', false, 'IE00B1FZS467', 24000, '2025-05-05');
  add('e6', 'Xylem', 'US98419M1009', 'XYL', 'ideen', 'aktie', 'kern', 'Wasser', false, 'XYL', 9000, '2025-09-12');
  add('e7', 'Helus Pharma', 'CA4234921076', 'HELP', 'ideen', 'aktie', 'wette', 'Gesundheit', false, 'HELP', 0, '2026-11-20', 400);
  s.positions.find(p => p.id === 'e7').einstand = 8.0;
  return s;
}
const STATE = exampleState();
const ST = C.computeStatus(STATE);
const LT = A.lookThroughPortfolio(ST.positions, STATE.fx, look);
const TARGETS = STATE.settings.targets;

// ---------- Hilfen ----------
const LV = { gruen: ['✓', 'Auf Kurs'], gelb: ['!', 'Bald prüfen'], rot: ['✕', 'Jetzt handeln'], grau: ['–', 'Keine Daten'] };
const status = (lv, text) => `<span class="status ${lv}"><i aria-hidden="true">${LV[lv][0]}</i>${esc(text || LV[lv][1])}</span>`;
const orb = lv => `<div class="orb ${lv}" role="img" aria-label="${esc(LV[lv][1])}">${LV[lv][0]}</div>`;
const example = '<span class="example">Beispiel</span>';
const first = (t, n = 170) => { const s = String(t || '').trim(); const m = s.match(/^.+?[.!?](\s|$)/); const x = m ? m[0].trim() : s; return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, '') + ' …' : x; };
const shortName = n => String(n || '').replace(/\s*\(.*$/, '').replace(/,?\s+(Inc\.?|Corporation|Corp\.?|Co\.,? Ltd\.?|Limited|Ltd\.?|plc|AG|Holdings?|Company|JSC|Incorporated)\.?$/gi, '').trim();
const more = (title, inner, hint = '') => `<details class="more" data-fach="1"><summary>${esc(title)}${hint ? ` <small>${esc(hint)}</small>` : ''}</summary><div class="body">${inner}</div></details>`;
const term = (key, label) => `<button type="button" class="term" data-term="${key}">${esc(label)}</button>`;
const TERMS = {
  cvar: ['CVaR 95 % (Expected Shortfall)', 'Der durchschnittliche Verlust in den schlechtesten 5 von 100 Jahren. Er wird aus Renditeannahmen und Schwankungen geschätzt (Normalverteilung). Echte Krisen können dickere Enden haben, deshalb ist es eine Schätzung und keine Prognose.'],
  var: ['VaR 95 %', 'Die Verlustschwelle, die in 95 von 100 Jahren nicht unterschritten wird. Es sagt nichts darüber, wie schlimm die restlichen 5 Jahre sind (dafür gibt es den CVaR).'],
  score: ['Recherche-Score', 'Jede Kennzahl wird innerhalb des Themas in ein Perzentil von 0 bis 100 umgerechnet (100 = am attraktivsten), dann mit festen Gewichten zusammengezählt: Bewertung 25, Qualität 20, Wachstum 15, Bilanz 10, Momentum 10, Analysten 10, wenig Hype 10. Er sagt, wie ein Titel im Vergleich zu den anderen im Thema dasteht, nicht, wohin der Kurs geht.'],
  band: ['Zielband', 'Jeder Baustein hat ein Ziel und einen Bereich darum (zum Beispiel Basisplan 50 %, erlaubt 40 bis 55 %). Solange du im Bereich bist, musst du nichts tun.'],
  lookthrough: ['Look-through (Durchblick)', 'Ein Welt-ETF enthält hunderte Firmen. Die App rechnet auf, wie viel von welcher Firma, Region und Währung am Ende in deinem Depot steckt. Grundlage ist das Index-Factsheet vom 30.11.2026, eine Näherung und nicht die exakte Fondsliste.'],
  rebal: ['Rebalancing', 'Zurück zum Ziel: Was zu gross geworden ist, wird verkleinert, was zu klein ist, bekommt neues Geld. Die App schlägt das nur vor, gehandelt wird von Hand bei Saxo.'],
  premortem: ['Pre-Mortem', 'Du stellst dir vor, die Wette sei in zwei Jahren gescheitert, und schreibst auf, warum. Das macht blinde Flecken sichtbar, bevor du Geld einsetzt.'],
  mc: ['Szenario-Rechnung (Monte-Carlo)', '2000 zufällige Marktverläufe, aus Renditeannahmen von J.P. Morgan, Vanguard und anderen Häusern. Der Anteil, der dein Ziel erreicht, ist die Wahrscheinlichkeit. Eine Schätzung, keine Prognose.'],
};

function nextActions() {
  const out = [];
  for (const t of thesen.ideas || []) {
    if (t.level !== 'gelb' && t.level !== 'rot') continue;
    const held = ST.positions.find(p => (p.ticker || '').toUpperCase() === (t.ticker || '').toUpperCase());
    if (!held) continue;
    const done = S.helusChecked[t.ticker];
    if (done && daysUntil(done) > -30) continue;
    out.push({ id: 'these-' + t.ticker, level: t.level, titel: `${shortName(t.name)}: These prüfen`, warum: `Der Kurs steht ${quote(t.yahooTicker)?.drawdown52 != null ? fmtNum(Math.abs(quote(t.yahooTicker).drawdown52 * 100), 0) + ' % unter dem Hoch' : 'deutlich unter dem Hoch'}. Du hältst den Titel, und dein Ausstiegskriterium ist teils nur von Hand prüfbar.`, cta: 'These prüfen', href: `#heute/these/${encodeURIComponent(t.ticker)}`, t });
  }
  if (S.monthDone !== TODAY.slice(0, 7)) out.push({ id: 'monat', level: 'todo', titel: 'Monat abschliessen', warum: `Die Dezember-Einzahlung von ${fmtCHF(STATE.monatlichEinzahlung)} verteilen.`, cta: 'Monat abschliessen', href: '#monat/1' });
  const rank = { rot: 0, gelb: 1, todo: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
const onTrack = () => Object.values(ST.inBand).every(Boolean) && !ST.limits.some(l => l.level === 'rot');

// ---------- Ideen-Auflösung ----------
function resolve(themeId, sym) {
  const th = E.findTheme(ent, themeId); if (!th) return null;
  const stock = E.findStock(th, sym);
  const ith = (ideas.themen || []).find(t => t.id === themeId);
  const idea = (ith?.ideas || []).find(i => String(i.id) === String(sym) || String(i.ticker) === String(stock?.ticker || sym) || i.yahooTicker === (stock?.yahooSymbol || sym));
  if (!stock && !idea) return null;
  const q = quote(stock?.yahooSymbol || idea?.yahooTicker);
  const top = (th.top3 || []).find(t => t.yahooSymbol === stock?.yahooSymbol);
  const asIdea = stock ? E.asIdea(stock, th) : null;
  const defence = stock ? E.isDefenceExposure(stock) : false;
  const name = idea?.kurzname || shortName(stock?.name || idea?.name);
  return {
    th, ith, stock, idea, themeId, color: E.THEME_COLORS[themeId] || ith?.farbe || '#1f6b5c', name,
    full: idea?.name || stock?.name, ticker: stock?.ticker || idea?.ticker, yahoo: stock?.yahooSymbol || idea?.yahooTicker,
    isin: stock?.isin || idea?.isin, ccy: stock?.currency || idea?.currency || q?.currency,
    price: q?.price ?? stock?.price?.v ?? null, priceDate: q?.date || stock?.price?.date, quote: q,
    cat: idea?.category || E.inferCategory(stock || {}, th.top3), score: stock?.scores?.total, rank: stock?.rank,
    thesis: idea?.thesis || top?.reasoning || (th.undervalued || []).find(x => x.yahooSymbol === stock?.yahooSymbol)?.reasoning || (th.overvalued || []).find(x => x.yahooSymbol === stock?.yahooSymbol)?.reasoning || '',
    counter: idea?.counterThesis || asIdea?.counterThesis || '', exit: idea?.exitCriterion || '',
    defence, defenceText: stock && defence ? E.defenceNote(stock) : '', advIdea: idea || asIdea,
    key: `${themeId}/${stock?.yahooSymbol || idea?.id}`,
  };
}
const themeShort = th => String(th.name || '').split(' (')[0].replace('Robotik, Drohnen, humanoide Roboter', 'Robotik und Drohnen').replace('Stromnetze und Elektrifizierung', 'Stromnetze').replace('Alternde Gesellschaft und Langlebigkeit', 'Alternde Gesellschaft').replace('Antibiotika-Resistenzen', 'Antibiotika-Resistenz').replace('Kritische Metalle', 'Kupfer und Metalle').replace('Solide Titel', 'Solide Titel');
const stockHref = (tid, s) => `#ideen/${tid}/${encodeURIComponent(s.yahooSymbol || s.ticker)}`;
function themeOfSymbol(sym) { for (const t of ent.themes) { const s = E.findStock(t, sym); if (s) return { t, s }; } return null; }

// ---------- Ansichten ----------
const views = {};

views.heute = (p) => {
  if (p[0] === 'these') return viewThese(p[1]);
  const acts = nextActions();
  const main = acts[0];
  const lv = main?.level === 'rot' ? 'rot' : onTrack() ? 'gruen' : 'gelb';
  const reb = A.nextRebalanceDate(STATE.lastRebalance, 6, TODAY);
  const d = new Date(TODAY + 'T12:00:00');
  const datum = d.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = `<p class="cap" style="margin:.2rem 0 .5rem">${esc(datum)}</p>`;
  h += `<section class="card hero"><div class="row"><div class="orb ${lv}" role="img" aria-label="${esc(LV[lv][1])}">${LV[lv][0]}</div><div class="grow"><p class="label">Dein Stand</p><p class="statement" style="color:#fff;margin:0">${lv === 'gruen' ? 'Du bist auf Kurs.' : lv === 'gelb' ? 'Weitgehend auf Kurs.' : 'Nicht ganz auf Kurs.'}</p></div></div>
    <div class="big" style="margin-top:1rem">${fmtCHF(ST.total)}</div><p class="cap">Gesamtvermögen ${example} · Kurse Yahoo, ${fmtDate(kurse.stand)}</p></section>`;
  if (main) {
    h += `<section class="card"><p class="label">Als Nächstes</p>${main.level !== 'todo' ? '<div style="margin-bottom:.5rem">' + status(main.level) + '</div>' : ''}<h2 style="font-size:1.25rem;margin-bottom:.2rem">${esc(main.titel)}</h2><p class="muted">${esc(main.warum)}</p><a class="btn primary" style="margin-top:.8rem" href="${main.href}">${esc(main.cta)}</a></section>`;
    const rest = acts.slice(1);
    if (rest.length) h += `<section class="card flat"><p class="label">Danach</p><ul class="list">${rest.map(a => `<li><a href="${a.href}"><div class="grow"><b>${esc(a.titel)}</b><div class="cap">${esc(a.warum)}</div></div><span class="chev">›</span></a></li>`).join('')}</ul></section>`;
  } else {
    h += `<section class="card"><div class="done-burst"><div class="orb gruen">✓</div><h2 style="font-size:1.3rem">Alles erledigt.</h2><p class="muted">Heute ist nichts offen. Schön, wenn Geld einfach arbeitet.</p></div><a class="btn" href="#ideen">Ideen ansehen</a></section>`;
  }
  h += `<p class="cap" style="text-align:center;margin-top:.8rem">Alles andere ist im grünen Bereich. Nächstes Rebalancing: ${fmtDate(reb.due)} (in ${daysUntil(reb.due)} Tagen).</p>`;
  h += more('Warum ist das so?', `<p>Auf «Heute» erscheint nur, was du jetzt tun kannst: Hinweise zu Titeln, die du hältst, und fällige Termine. Gelbe Hinweise zu Titeln, die du nicht hältst (zum Beispiel Cameco: Kurs −49 % vom Hoch), stehen nur unter Ideen.</p>
    <p class="cap">Regel: ein nächster Schritt, andere offene Punkte klein darunter, Erledigtes verschwindet.</p><div class="fach-only">${tabelleBausteine()}</div>`);
  return h;
};

function viewThese(ticker) {
  const t = (thesen.ideas || []).find(x => x.ticker === ticker);
  if (!t) return `<a class="crumb" href="#heute">‹ Heute</a><p>Nicht gefunden.</p>`;
  const q = quote(t.yahooTicker);
  const dd = q?.drawdown52 != null ? Math.round(q.drawdown52 * 100) : null;
  return `<a class="crumb" href="#heute">‹ Heute</a>
  <section class="card"><p class="label">${esc(shortName(t.name))} · These prüfen</p><div class="big">${dd != null ? fmtNum(dd) + ' %' : '–'}</div><p class="cap">unter dem 52-Wochen-Hoch · Yahoo, ${fmtDate(q?.date || t.stand)}</p>
  <p class="statement">Das allein ist noch kein Ausstieg. Es ist ein Anlass, dein Ausstiegskriterium zu lesen.</p>
  <div class="note"><b>Dein Ausstiegskriterium:</b> ${esc(t.exitCriterion)}</div>
  <div class="stack"><button class="btn primary" data-act="these-ok" data-t="${esc(t.ticker)}">Geprüft: Die These bleibt</button><button class="btn ghost" data-act="toast" data-m="In der echten App würde hier der Verkauf erfasst.">Ausstieg erfassen</button></div></section>
  ${more('Details', `<p>${esc(t.grund)}</p><p class="cap">Quelle: ${esc(t.quelle)}, ${fmtDate(t.stand)}. Prüfung: ${esc(t.pruefung)} (Teile des Kriteriums nur von Hand prüfbar).</p>`)}`;
}

// ---- Mein Depot ----
const BLOCK_ICON = { basis: '🌍', ideen: '💡', liq: '💧', gold: '🪙' };
function tabelleBausteine() {
  return `<div class="tablewrap"><table><thead><tr><th>Baustein</th><th class="r">Ist CHF</th><th class="r">Ist</th><th class="r">Ziel</th><th class="r">Band</th></tr></thead><tbody>${C.BAUSTEINE.map(b => `<tr><td>${C.LABEL[b]}</td><td class="r">${fmtCHF(ST.by[b])}</td><td class="r">${fmtPct(ST.pct[b])}</td><td class="r">${TARGETS[b].target} %</td><td class="r">${TARGETS[b].min}–${TARGETS[b].max} %</td></tr>`).join('')}</tbody></table></div>`;
}
const depotTabs = cur => `<nav class="seg" aria-label="Mein Depot">${[['', 'Überblick'], ['gleichgewicht', 'Ausgleich'], ['aufbau', 'Aufbau'], ['positionen', 'Positionen']].map(([k, l]) => `<a href="#depot${k ? '/' + k : ''}" class="${(cur || '') === k ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
function meter(b) {
  const T = TARGETS[b], p = ST.pct[b], ok = ST.inBand[b];
  const lv = ok ? 'gruen' : 'gelb';
  const max = Math.max(60, T.max + 5);
  return `<div class="meter"><div class="mhead"><span>${BLOCK_ICON[b]} <b>${C.LABEL[b]}</b></span><span class="num">${fmtPct(p, 0)} ${status(lv, ok ? 'im Band' : 'ausserhalb')}</span></div>
    <div class="bar" role="img" aria-label="${C.LABEL[b]} ${fmtPct(p, 0)}, Ziel ${T.target} Prozent"><span class="band" style="left:${T.min / max * 100}%;width:${(T.max - T.min) / max * 100}%"></span><span class="fill ${ok ? '' : 'gelb'}" style="width:${Math.min(100, p / max * 100)}%"></span><span class="tick" style="left:${T.target / max * 100}%"></span></div>
    <p class="cap" style="margin:.25rem 0 0">Ziel ${T.target} % · ${term('band', 'Zielband')} ${T.min}–${T.max} %</p></div>`;
}
views.depot = (p) => {
  const sub = p[0] || '';
  let h = `<h1>Mein Depot</h1>${depotTabs(sub)}`;
  if (sub === '') {
    h += `<section class="card"><p class="label">Gesamtvermögen ${example}</p><div class="big">${fmtCHF(ST.total)}</div><p class="statement">${onTrack() ? 'Alle vier Bausteine liegen in ihrem Zielband. Du musst heute nichts verschieben.' : 'Mindestens ein Baustein liegt ausserhalb seines Bands.'}</p>
      ${C.BAUSTEINE.map(meter).join('')}
      <a class="btn primary" style="margin-top:.8rem" href="#monat/1">Monat abschliessen</a></section>`;
    h += more('Details', tabelleBausteine() + `<h3 style="margin-top:1rem">Limiten je Titel und Thema</h3><div class="tablewrap"><table><thead><tr><th>Was</th><th class="r">Ist</th><th class="r">Max.</th><th></th></tr></thead><tbody>${ST.limits.map(l => `<tr><td>${esc(l.name)}</td><td class="r">${fmtPct(l.ist, 1)}</td><td class="r">${l.max} %</td><td>${status(l.level, '')}</td></tr>`).join('')}</tbody></table></div>`, 'Tabelle und Limiten');
  } else if (sub === 'gleichgewicht') {
    const reb = A.nextRebalanceDate(STATE.lastRebalance, 6, TODAY);
    const plan = C.rebalanceBausteine(ST.by, TARGETS, 'ordentlich', 0);
    h += `<section class="card"><p class="label">Nächstes ${term('rebal', 'Rebalancing')}</p><div class="big">${daysUntil(reb.due)} <small>Tage</small></div><p class="cap">am ${fmtDate(reb.due)} (zweimal pro Jahr)</p><p class="statement">Heute ist nichts nötig. Alle Bausteine sind im Band, keine Limite ist verletzt.</p>
      <a class="btn primary" href="#monat/1">Neue Einzahlung verteilen</a></section>`;
    h += more('Details und Rechenweg', `<p>${esc(plan.steps.join(' '))}</p>${tabelleBausteine()}<div class="fach-only"><p class="cap">Wasserfall: zuerst wird der am stärksten untergewichtete Baustein aufgefüllt, dann der nächste.</p></div>`);
  } else if (sub === 'aufbau') {
    const fl = C.rebalanceBausteine(ST.by, TARGETS, 'einzahlung', STATE.monatlichEinzahlung).flows;
    h += `<section class="card"><p class="label">Monatliche Einzahlung ${example}</p><div class="big">${fmtCHF(STATE.monatlichEinzahlung)}</div><p class="statement">Der Plan verteilt sie jeden Monat dorthin, wo am meisten fehlt.</p>
      <ul class="list">${C.BAUSTEINE.filter(b => fl[b] > 0.5).map(b => `<li><div class="item" style="cursor:default"><span>${BLOCK_ICON[b]}</span><div class="grow"><b>${C.LABEL[b]}</b></div><span class="num">${fmtCHF(fl[b])}</span></div></li>`).join('')}</ul>
      <a class="btn primary" style="margin-top:.8rem" href="#monat/1">Monat abschliessen</a></section>`;
    h += more('Details', `<p class="cap">Bei Saxo wird von Hand gekauft. Die Aufteilung folgt den Zielgewichten und den aktuellen Abweichungen.</p>${tabelleBausteine()}`);
  } else {
    h += `<section class="card"><p class="label">${ST.positions.length} Positionen ${example}</p><ul class="list">${ST.positions.map(pos => {
      const gv = pos.gv != null ? pos.gv / pos.kosten * 100 : null;
      const flag = nextActions().some(a => a.t && a.t.ticker === pos.ticker);
      return `<li><div class="item" style="cursor:default"><div class="grow"><b>${esc(shortName(pos.titel))}</b><div class="cap">${C.LABEL[pos.baustein]}${pos.thema ? ' · ' + esc(pos.thema) : ''}${flag ? ' · ' + status('gelb', 'These prüfen').replace('class="status', 'class="status') : ''}</div></div><div style="text-align:right"><div class="num"><b>${fmtCHF(pos.wert)}</b></div><div class="cap">${gv != null ? (gv >= 0 ? '+' : '') + fmtNum(gv, 0) + ' %' : ''}</div></div></div></li>`;
    }).join('')}</ul></section>`;
    h += more('Details und Tabelle', `<div class="tablewrap"><table><thead><tr><th>Titel</th><th class="r">Stück</th><th class="r">Kurs</th><th class="r">Wert CHF</th></tr></thead><tbody>${ST.positions.map(pos => `<tr><td>${esc(shortName(pos.titel))}</td><td class="r">${fmtNum(pos.stueck)}</td><td class="r">${fmtNum(pos.kurs, 2)} ${esc(pos.waehrung)}</td><td class="r">${fmtNum(pos.wert)}</td></tr>`).join('')}</tbody></table></div><p class="cap">Kurse: Yahoo Finance (inoffiziell), ${fmtDate(kurse.stand)}. Stückzahlen sind erfunden (Beispiel). CSV-Import und Wechselkurse sind in der echten App unter «Positionen».</p>`);
  }
  return h;
};

// ---- Ideen ----
const ideenTabs = cur => `<nav class="seg" aria-label="Ideen">${[['', 'Themen'], ['entdecken', 'Entdecken'], ['merkliste', `Merkliste${S.watch.length ? ' (' + S.watch.length + ')' : ''}`]].map(([k, l]) => `<a href="#ideen${k ? '/' + k : ''}" class="${(cur || '') === k ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
const star = key => `<button type="button" class="star ${S.watch.includes(key) ? 'on' : ''}" data-act="star" data-key="${esc(key)}" aria-pressed="${S.watch.includes(key)}" aria-label="Merken">${S.watch.includes(key) ? '★' : '☆'}</button>`;
function mispCard(r, kind) {
  const f = themeOfSymbol(r.yahooSymbol);
  const href = f ? stockHref(f.t.id, f.s) : '#ideen';
  return `<li><a href="${href}"><div class="grow"><b>${esc(shortName(r.name))}</b><div class="cap">${esc(first(r.reasoning, 150))}</div></div><span class="pill ${kind === 'unter' ? 'kern' : 'rot'}">${kind === 'unter' ? 'günstig' : 'teuer'}</span></a></li>`;
}
views.ideen = (p) => {
  const [a, b] = p;
  if (a && a !== 'entdecken' && a !== 'merkliste') return viewTheme(a, b);
  let h = `<h1>Ideen</h1>${ideenTabs(a || '')}`;
  if (!a) {
    const m = ideas.ideeDesMonats;
    h += `<section class="card hero"><p class="label">Idee des Monats</p><h2 style="color:#fff;font-size:1.35rem;margin:.1rem 0 .3rem">${esc(m.kurzname)}</h2><p style="margin:.2rem 0 .8rem">${esc(first(m.teaser, 200))}</p><a class="btn warm" href="#ideen/${m.themaId}/${m.ideaId}">Ansehen</a></section>`;
    h += `<div class="tiles">${ent.themes.map(t => `<a class="tile" style="--c:${E.THEME_COLORS[t.id] || '#1f6b5c'}" href="#ideen/${t.id}"><b>${esc(themeShort(t))}</b><span>${(t.top3 || []).map(x => shortName(x.name).split(' ').slice(0, 2).join(' ')).join(' · ')}</span></a>`).join('')}</div>`;
  } else if (a === 'entdecken') {
    const o = E.overallLists(ent);
    h += `<section class="card"><p class="label">Günstig bewertet, über alle Themen</p><ul class="list">${o.undervalued.map(r => mispCard(r, 'unter')).join('')}</ul></section>
      <section class="card"><p class="label">Teuer bewertet, über alle Themen</p><ul class="list">${o.overvalued.map(r => mispCard(r, 'ueber')).join('')}</ul></section>`;
    h += more('So rechnet die Recherche', `<p>${esc(ent.scoringMethod.mispricingIndex)}</p><p class="cap">${esc(ent.asOf)}. Modellzahlen aus Yahoo-Daten, keine Prognose und keine Anlageberatung.</p>`);
  } else {
    h += S.watch.length ? `<section class="card"><ul class="list">${S.watch.map(k => { const [tid, ...r] = k.split('/'); const x = resolve(tid, r.join('/')); return x ? `<li><a href="#ideen/${k.split('/').map(encodeURIComponent).join('/')}"><div class="grow"><b>${esc(x.name)}</b><div class="cap">${esc(themeShort(x.th))}</div></div><span class="chev">›</span></a></li>` : ''; }).join('')}</ul></section>` : `<section class="card"><p class="statement">Noch nichts gemerkt.</p><p class="muted">Tippe bei einer Idee auf den Stern, dann erscheint sie hier.</p></section>`;
  }
  return h;
};
function viewTheme(tid, b) {
  const th = E.findTheme(ent, tid);
  if (!th) return `<a class="crumb" href="#ideen">‹ Ideen</a><p>Thema nicht gefunden.</p>`;
  if (b && !['_alle', '_misp'].includes(b)) return viewIdea(tid, b);
  const ith = (ideas.themen || []).find(t => t.id === tid);
  const c = E.THEME_COLORS[tid] || '#1f6b5c';
  const def = E.defenceInTheme(th);
  const sub = b || '';
  let h = `<a class="crumb" href="#ideen">‹ Ideen</a><h1 style="border-left:6px solid ${c};padding-left:.7rem">${esc(themeShort(th))}</h1>`;
  h += `<section class="card"><p class="statement" style="margin-top:0">${esc(first(ith?.hypeCheck || ith?.teaser || '', 200))}</p><p class="cap">Aufmerksamkeit am Markt (Hype): ${esc(ith?.hypeLevel || 'k. A.')}</p></section>`;
  if (def.length) h += `<div class="warn"><b>${esc(E.DEFENCE_RULE)}</b> In diesem Thema markiert: ${def.map(s => esc(shortName(s.name))).join(', ')}. Sichtbar zur Transparenz, keine Kaufempfehlung.</div>`;
  h += `<nav class="seg"><a class="${sub === '' ? 'on' : ''}" href="#ideen/${tid}">Top 3</a><a class="${sub === '_alle' ? 'on' : ''}" href="#ideen/${tid}/_alle">Alle 10</a><a class="${sub === '_misp' ? 'on' : ''}" href="#ideen/${tid}/_misp">Günstig / teuer</a></nav>`;
  if (sub === '') {
    h += (th.top3 || []).map((t, i) => {
      const x = resolve(tid, t.yahooSymbol);
      return `<section class="card"><div class="row start"><span style="font-family:Fraunces,serif;font-size:1.6rem;color:var(--brand2)">${i + 1}</span><div class="grow"><h3 style="font-size:1.1rem"><a style="text-decoration:none;color:inherit" href="${stockHref(tid, x.stock)}">${esc(x.name)}</a></h3><span class="pill ${x.cat === 'Wette' ? 'wette' : 'kern'}">${esc(x.cat)}</span> ${x.defence ? '<span class="pill rot">Rüstung</span>' : ''}</div>${star(x.key)}</div>
        <p>${esc(first(t.reasoning, 210))}</p><div class="row"><div class="cap grow">${term('score', 'Score')} <b class="num" style="font-size:1.4rem;font-family:Fraunces,serif;color:var(--ink)">${fmtNum(x.score, 0)}</b> von 100</div><a class="btn inline ghost" href="${stockHref(tid, x.stock)}">Ansehen ›</a></div></section>`;
    }).join('');
  } else if (sub === '_alle') {
    h += `<section class="card"><ul class="list">${(th.stocks || []).map(s => `<li><a href="${stockHref(tid, s)}"><div class="grow"><b>${esc(shortName(s.name))}</b><div class="cap">${esc(s.yahooSymbol)}${E.isDefenceExposure(s) ? ' · ' + esc(E.DEFENCE_RULE) : ''}</div></div><span class="val">${fmtNum(s.scores?.total, 0)}</span></a></li>`).join('')}</ul></section>`;
    h += more('Vergleichstabelle', `<div class="tablewrap"><table><thead><tr><th>Titel</th><th class="r">Score</th><th class="r">EV/EBITDA</th><th class="r">Marge %</th><th class="r">Potenzial %</th></tr></thead><tbody>${(th.comparison?.rows || []).map(r => `<tr><td>${esc(shortName(r.name))}</td><td class="r">${fmtNum(r.score, 0)}</td><td class="r">${r.evEbitda != null ? fmtNum(r.evEbitda, 1) : '–'}</td><td class="r">${r.operatingMargin != null ? fmtNum(r.operatingMargin, 0) : '–'}</td><td class="r">${r.upside != null ? fmtNum(r.upside, 0) : '–'}</td></tr>`).join('')}</tbody></table></div>`, 'Zahlen im Vergleich');
  } else {
    h += `<section class="card"><p class="label">Günstig bewertet</p><ul class="list">${(th.undervalued || []).map(r => mispCard(r, 'unter')).join('')}</ul></section><section class="card"><p class="label">Teuer bewertet</p><ul class="list">${(th.overvalued || []).map(r => mispCard(r, 'ueber')).join('')}</ul></section>`;
  }
  return h;
}
function viewIdea(tid, sym) {
  const x = resolve(tid, decodeURIComponent(sym));
  if (!x) return `<a class="crumb" href="#ideen/${tid}">‹ Thema</a><p>Titel nicht gefunden.</p>`;
  const s = x.stock, a = s?.analysts || {}, f = s?.fundamentals || {};
  const held = ST.positions.find(p => (p.ticker || '').toUpperCase() === String(x.ticker).toUpperCase());
  const m = (n, kind) => E.fmtMetric(n, kind, fmtNum, fmtPct);
  let h = `<a class="crumb" href="#ideen/${tid}">‹ ${esc(themeShort(x.th))}</a>`;
  if (x.defence) h += `<div class="warn"><b>${esc(E.DEFENCE_RULE)}</b> ${esc(x.defenceText)} Das ist keine Kaufempfehlung.</div>`;
  h += `<section class="card"><div class="row start"><div class="grow"><h1 style="margin:0;font-size:1.6rem">${esc(x.name)}</h1><p class="cap" style="margin:.2rem 0">${esc(x.yahoo || '')} · ${esc(x.th ? themeShort(x.th) : '')}</p><span class="pill ${x.cat === 'Wette' ? 'wette' : 'kern'}">${esc(x.cat)}</span>${held ? ' <span class="pill beispiel">im Beispiel-Depot</span>' : ''}</div>${star(x.key)}</div>
    <div class="big" style="margin-top:.8rem">${fmtNum(x.score, 0)} <small>von 100 · ${term('score', 'Score')}</small></div>
    <p class="statement">${esc(first(x.thesis, 240))}</p>
    <div class="stack"><a class="btn primary" href="#kauf/1/${tid}/${encodeURIComponent(x.yahoo || sym)}">Kauf erfassen</a></div></section>`;
  if (x.counter) h += `<section class="card"><p class="label">Was dagegen spricht</p><p>${esc(first(x.counter, 260))}</p></section>`;
  const detail = `${x.price != null ? `<p><b>Kurs</b> ${fmtNum(x.price, 2)} ${esc(x.ccy || '')} · Yahoo, ${fmtDate(x.priceDate)}</p>` : ''}
    <p><b>Analysten</b> ${a.consensus?.v ? esc(a.consensus.v) : 'kein Konsens'}${a.nAnalysts?.v != null ? ` · ${a.nAnalysts.v} Analysten` : ''}${a.targetMean?.v != null ? ` · Ziel ${fmtNum(a.targetMean.v, 2)}` : ''}${a.upside?.v != null ? ` · Potenzial ${fmtPct(a.upside.v, 0)}` : ''} <span class="cap">(Yahoo, ${fmtDate(a.consensus?.date || ent.asOf)}; ungeprüft, wenn markiert)</span></p>
    ${x.exit ? `<p><b>Ausstiegskriterium</b> ${esc(x.exit)}</p>` : ''}
    ${s ? `<h3 style="margin-top:1rem">Kennzahlen</h3><div class="tablewrap"><table><tbody>${[['KGV Forward', m(f.peForward)], ['EV/EBITDA', m(f.evEbitda)], ['Operative Marge', m(f.operatingMargin, 'pct')], ['ROIC', m(f.roic, 'pct')], ['Umsatz 3 J. p.a.', m(f.revenueCagr3y, 'pct')], ['Nettoschuld/EBITDA', m(f.netDebtEbitda)], ['vs. 52W-Hoch', m(f.vsHigh52w, 'pct')]].map(([k, v]) => `<tr><td>${k}</td><td class="r">${v}</td></tr>`).join('')}</tbody></table></div>
    <h3 style="margin-top:1rem">Score-Zerlegung (Gewichte in %)</h3><ul class="score-bars">${E.SCORE_ORDER.map(k => `<li><span>${E.SCORE_LABELS[k]} <span class="muted">${E.weightsOf(ent)[k]}</span></span><span class="t"><i style="width:${s.scores[k] || 0}%"></i></span><span class="num">${fmtNum(s.scores[k], 0)}</span></li>`).join('')}</ul>
    ${(s.flags || []).length ? `<ul class="cap">${s.flags.map(t => `<li>${/ungeprüft/i.test(t) ? '<b>ungeprüft</b> · ' : ''}${esc(t)}</li>`).join('')}</ul>` : ''}` : ''}`;
  h += more('Details', detail, 'Analysten, Kennzahlen, Score');
  return h;
}

// ---- Verstehen ----
function riskNums() {
  try {
    const lt = { ...LT, ter: 0.1 };
    const muBl = BL.expectedReturns(ann), cov = BL.covariance(ann);
    const total = ST.total, eqW = {};
    for (const k of A.BLOCKS) eqW[k] = ((LT.regionBlocks?.[k] || 0) / 100) * ((ST.by.basis + ST.by.ideen) / total);
    const goldW = ST.by.gold / total, cashW = ST.by.liq / total;
    const vol = A.portfolioVolFromWeights(eqW, cov);
    const volTotal = Math.sqrt(vol * vol + (goldW * A.GOLD_VOL) ** 2);
    const mu = A.expectedMuFromWeights(eqW, muBl, goldW, cashW);
    const v = A.varCvarNormal(total, mu, volTotal, 0.95, 1);
    const mc = A.runMonteCarlo(A.buildMcInputs(STATE, ST, ann, { nPaths: 1500, seed: 42 }, lt));
    return { v, vol: volTotal, mu, mc };
  } catch (e) { console.warn(e); return null; }
}
let _risk; const risk = () => (_risk ??= riskNums());
const verstehenTabs = cur => `<a class="crumb" href="#verstehen">‹ Verstehen</a>`;
views.verstehen = (p) => {
  const sub = p[0];
  if (sub === 'risiko') return viewRisiko();
  if (sub === 'lage') return viewLage();
  if (sub === 'ziel') return viewZiel();
  if (sub === 'durchblick') return viewDurchblick();
  if (sub === 'journal') return viewJournal();
  if (sub) return viewStub(sub);
  const r = risk();
  const mc = r?.mc;
  const ks = A.ks36({ ...STATE.ks36, holdings: ST.positions.map(x => ({ kaufdatum: x.kaufdatum })), today: TODAY });
  const tiles = [
    ['#verstehen/lage', '☁️', '#2a7aa8', 'Lage', first(lage.leitSatz, 90), '', ''],
    ['#verstehen/risiko', '🛡️', '#c45b6c', 'Risiko', 'Was in einem schlechten Jahr passieren kann', r ? fmtCHF(Math.round(r.v.cvarLoss / 1000) * 1000) : '', ''],
    ['#verstehen/ziel', '🎯', '#1f6b5c', 'Ziel', `Dein Ziel: ${fmtCHF(STATE.settings.vermoegenZiel)}`, mc?.pHitEnd != null ? Math.round(mc.pHitEnd * 10) + ' von 10' : '', ''],
    ['#verstehen/durchblick', '🔍', '#6b5ea7', 'Was steckt drin', 'Regionen und grösste Firmen deiner ETFs', LT.regionen?.usa ? 'USA ' + fmtNum(LT.regionen.usa.pct, 0) + ' %' : '', ''],
    ['#verstehen/rueckblick', '🪞', '#b87333', 'Rückblick', 'Wie ist es gelaufen, was hat ein Nein gekostet?', '', ''],
    ['#verstehen/journal', '📓', '#8a6a2a', 'Journal', 'Deine Entscheide und ihre Gründe', String(S.journal.length + 2), ''],
    ['#verstehen/steuern', '🧾', '#4a6e5c', 'Kosten & Steuern', 'Steuer-Ampel nach Kreisschreiben 36', ks.level === 'gruen' ? '✓' : '!', ''],
    ['#verstehen/brief', '✉️', '#7a5a7d', 'Monatsbrief', 'Drei Dinge für diesen Monat', '', ''],
  ];
  let h = `<h1>Verstehen</h1><p class="muted" style="margin-top:-.4rem">Warum sagt dir die App etwas? Hier steht es in Klartext.</p>`;
  h += tiles.map(([href, ico, c, t, s, n]) => `<a class="big-tile" style="--c:${c}" href="${href}"><span class="ico">${ico}</span><div><b>${esc(t)}</b><span class="cap">${esc(s)}</span></div><span class="n">${esc(n)}</span></a>`).join('');
  h += `<p class="foot"><a href="#system">Designregeln der Skizze</a> · <a href="#karte">Wo ist mein altes Feature?</a></p>`;
  return h;
};
function viewRisiko() {
  const r = risk();
  const res = A.applyAllStress(ST.positions, STATE.fx, stress, look, ST.by.liq, STATE.settings.limits).filter(x => x.scenario.schocks && Object.keys(x.scenario.schocks).length && x.lossCHF != null);
  const worst = [...res].sort((a, b) => a.lossPct - b.lossPct)[0];
  const tol = STATE.settings.limits.lossTolerance;
  const lv = worst && worst.lossPct < tol ? 'gelb' : 'gruen';
  let h = `${verstehenTabs()}<h1>Risiko</h1>`;
  h += `<section class="card"><p class="label">In einem schlechten Jahr</p><div class="big">${r ? fmtCHF(Math.round(r.v.cvarLoss / 1000) * 1000) : '–'}</div><p class="statement">In einem schlechten Jahr wären etwa ${r ? fmtCHF(Math.round(r.v.cvarLoss / 1000) * 1000) : '…'} weg, gemessen an ${fmtCHF(ST.total)} ${example}.</p>
    <p class="cap">«Schlecht» heisst: eines der schlechtesten 5 von 100 Jahren. Schätzung aus Modellannahmen, keine Prognose. Tippe auf den Fachbegriff: ${term('cvar', 'CVaR 95 %')}${r ? `<span class="fach-only inline"> = ${fmtPct(r.v.cvarPct)}, ${term('var', 'VaR 95 %')} = ${fmtPct(r.v.varPct)}, Volatilität ${fmtPct(r.vol * 100)}</span>` : ''}.</p></section>`;
  if (worst) h += `<section class="card"><p class="label">Wie in der Vergangenheit</p><p class="statement" style="margin-top:0">Wie in der «${esc(worst.scenario.titel)}» wären etwa <b>${fmtCHF(Math.round(-worst.lossCHF / 1000) * 1000)}</b> weg (${fmtPct(worst.lossPct, 0)}).</p><p>${status(lv, lv === 'gruen' ? 'Innerhalb deiner Toleranz' : `Über deiner Toleranz von ${fmtPct(tol, 0)}`)}</p><p class="cap">Quelle: ${esc(worst.scenario.quelle || '').slice(0, 140)} (Stand ${esc(worst.scenario.stand)}). Historische Analogie, kein Ausblick.</p></section>`;
  h += more('Details', `<div class="tablewrap"><table><thead><tr><th>Szenario</th><th class="r">Verlust</th><th class="r">CHF</th></tr></thead><tbody>${res.map(x => `<tr><td>${esc(x.scenario.titel)}</td><td class="r">${fmtPct(x.lossPct, 0)}</td><td class="r">${fmtCHF(x.lossCHF)}</td></tr>`).join('')}</tbody></table></div><p class="cap">Taiwan-Annahmen, Korrelationen und der Median-Drawdown der Szenario-Rechnung${r?.mc ? ' (' + fmtPct(r.mc.maxDdMedian * 100, 0) + ')' : ''} stehen in der Fachansicht der echten App unter Analyse › Risiko.</p>`);
  return h;
}
function viewZiel() {
  const r = risk(); const mc = r?.mc;
  let h = `${verstehenTabs()}<h1>Ziel</h1>`;
  if (!mc) return h + '<p>Keine Rechnung möglich.</p>';
  const n = Math.round(mc.pHitEnd * 10);
  h += `<section class="card"><p class="label">${term('mc', 'Szenario-Rechnung')} ${example}</p><div class="big">${n} von 10</div><p class="statement">In ${n} von 10 Szenarien erreichst du ${fmtCHF(STATE.settings.vermoegenZiel)}, wenn du jeden Monat ${fmtCHF(STATE.monatlichEinzahlung)} einzahlst.</p>${status(mc.pHitEnd >= 0.6 ? 'gruen' : mc.pHitEnd >= 0.35 ? 'gelb' : 'rot', mc.pHitEnd >= 0.6 ? 'Gut möglich' : mc.pHitEnd >= 0.35 ? 'Knapp' : 'Unwahrscheinlich')}<p class="cap">Eine Schätzung (Modell), keine Prognose.</p></section>`;
  h += more('Details', `<p>Mittleres Ergebnis nach ${mc.fan.length - 1} Jahren: ${fmtCHF(mc.median)}. Schlechter Fall (5 %): ${fmtCHF(mc.p5)}, guter Fall (95 %): ${fmtCHF(mc.p95)}.</p><p class="cap">Annahmen: Renditen der Häuser (J.P. Morgan LTCMA 2026 und andere) in bl-annahmen-2026-12.json; ${mc.nPaths} Pfade, Seed ${mc.seed}.</p>`);
  return h;
}
function viewLage() {
  const pick = (arr, id) => (arr || []).find(x => x.id === id);
  const pts = [['Bewertung', pick(lage.markt.bewertung, 'cape-us') || lage.markt.bewertung[0]], ['Stimmung', pick(lage.stimmung, 'vix') || lage.stimmung[0]], ['Geopolitik', pick(lage.geopolitik, 'zoelle') || lage.geopolitik[0]]];
  let h = `${verstehenTabs()}<h1>Lage</h1><section class="card"><p class="label">Lagebild · Stand ${esc(lage.stand)}</p><p class="statement" style="margin-top:0;font-size:1.25rem">${esc(lage.leitSatz)}</p></section>`;
  h += `<section class="card"><ul class="list">${pts.map(([k, x]) => x ? `<li><div class="item" style="cursor:default;align-items:flex-start"><div class="grow"><b>${k}</b><div class="cap">${esc(first(x.text, 190))}</div></div></div></li>` : '').join('')}</ul><a class="btn primary" href="#mix/1" style="margin-top:.8rem">Mix neu rechnen</a></section>`;
  h += more('Details und Quellen', `<div class="tablewrap"><table><thead><tr><th>Region</th><th class="r">Verschiebung</th></tr></thead><tbody>${lage.tilts.map(t => `<tr><td>${esc(t.block)}</td><td class="r">${t.pp > 0 ? '+' : ''}${t.pp} pp</td></tr>`).join('')}</tbody></table></div>${[...lage.markt.bewertung.slice(0, 2), ...lage.stimmung.slice(0, 1)].map(x => `<p class="cap">${esc(x.quelle)}</p>`).join('')}`);
  return h;
}
function viewDurchblick() {
  const reg = Object.entries(LT.regionen || {}).sort((a, b) => b[1].pct - a[1].pct).slice(0, 5);
  const NAMES = { usa: 'USA', japan: 'Japan', vereinigtesKoenigreich: 'Grossbritannien', kanada: 'Kanada', schweiz: 'Schweiz', uebrigeDM: 'Übrige entwickelte Länder', em: 'Schwellenländer' };
  let h = `${verstehenTabs()}<h1>Was steckt drin?</h1><section class="card"><p class="label">${term('lookthrough', 'Durchblick')} ${example}</p><div class="big">${reg[0] ? fmtNum(reg[0][1].pct, 0) + ' %' : '–'}</div><p class="statement">${reg[0] ? `Etwa ${fmtNum(reg[0][1].pct, 0)} % deiner Aktien stecken in ${NAMES[reg[0][0]] || reg[0][0]}.` : ''}</p>${reg.map(([k, v]) => `<div class="meter"><div class="mhead"><span>${NAMES[k] || k}</span><span class="num">${fmtNum(v.pct, 0)} %</span></div><div class="bar"><span class="fill" style="width:${v.pct}%"></span></div></div>`).join('')}<p class="cap">Index-Näherung, Stand ${esc(look.stand)}.</p></section>`;
  h += more('Grösste Firmen', `<ol>${(LT.top10?.items || []).slice(0, 8).map(i => `<li>${esc(i.name)}: ${fmtNum(i.pct, 1)} %</li>`).join('')}</ol>`);
  return h;
}
function viewJournal() {
  const ex = [{ id: 'x1', date: '2026-10-01', titel: 'Liquidität etwas höher parkieren', typ: 'taktik', ex: true }, { id: 'x2', date: '2026-11-20', titel: 'Helus Pharma kaufen (Wette)', typ: 'kauf', ex: true }];
  const all = [...S.journal.slice().reverse(), ...ex];
  return `${verstehenTabs()}<h1>Journal</h1><section class="card"><ul class="list">${all.map(e => `<li><div class="item" style="cursor:default"><div class="grow"><b>${esc(e.titel)}${e.ex ? example : ''}</b><div class="cap">${fmtDate(e.date)} · ${e.typ === 'kauf' ? 'Kauf' : 'Taktik'}${e.amount ? ' · ' + fmtCHF(e.amount) : ''}</div>${e.preMortem ? `<div class="cap">Pre-Mortem: ${esc(e.preMortem)}</div>` : ''}</div></div></li>`).join('')}</ul></section>`;
}
function viewStub(sub) {
  const T = { rueckblick: ['Rückblick', 'Wie ist es gelaufen, und was hat ein Nein gekostet? In der echten App: Analyse › Performance und Scoreboard.'], steuern: ['Kosten & Steuern', 'Steuer-Ampel nach Kreisschreiben 36 und Gesamtkosten. In der echten App: Analyse › Kosten.'], brief: ['Monatsbrief', 'Drei Dinge für den Monat, eine Entscheidung. In der echten App: Analyse › Bericht.'] }[sub] || ['Verstehen', ''];
  return `${verstehenTabs()}<h1>${T[0]}</h1><section class="card"><p class="statement">Dieser Teil ist in der Skizze nur angedeutet.</p><p class="muted">${T[1]}</p><p class="cap">Ein Bildschirm würde eine Zahl, einen Satz und einen Knopf zeigen; Tabellen hinter «Details».</p></section>`;
}

// ---- Abläufe ----
const flow = { kauf: null, amount: null, pm: '', ack: false };
function flowHead(n, total, label, back) {
  return `<div class="flowhead"><a class="x" href="${back}" aria-label="Abbrechen">✕</a><div class="progress"><div class="track"><i style="width:${Math.round(n / total * 100)}%"></i></div><small>Schritt ${n} von ${total} · ${esc(label)}</small></div></div>`;
}
views.kauf = (p) => {
  const n = Number(p[0]) || 1;
  if (p[1] && p[2]) { const x = resolve(p[1], decodeURIComponent(p[2])); if (x) { if (!flow.kauf || flow.kauf.key !== x.key) { flow.amount = null; flow.pm = ''; flow.ack = false; } flow.kauf = x; } }
  if (!flow.kauf) flow.kauf = resolve(ideas.ideeDesMonats.themaId, ideas.ideeDesMonats.ideaId);
  const x = flow.kauf; if (!x) return '<p>Keine Idee gewählt.</p>';
  const back = `#ideen/${x.themeId}/${encodeURIComponent(x.yahoo || x.ticker)}`;
  const held = ST.positions.find(pp => (pp.ticker || '').toUpperCase() === String(x.ticker).toUpperCase());
  const lim = x.cat === 'Wette' ? STATE.settings.limits.wetteMax : STATE.settings.limits.kernMax;
  const maxCHF = Math.max(0, lim / 100 * ST.total - (held?.wert || 0));
  if (flow.amount == null) flow.amount = Math.min(3000, Math.floor(maxCHF / 250) * 250);
  if (n === 1) {
    return flowHead(1, 4, 'Was?', back) + `<section class="card"><p class="label">Du willst kaufen</p><h1 style="margin:.1rem 0">${esc(x.name)}</h1><span class="pill ${x.cat === 'Wette' ? 'wette' : 'kern'}">${esc(x.cat)}</span> <span class="cap">${esc(x.yahoo || '')} · ${esc(themeShort(x.th))}</span>
      <p class="statement">${esc(first(x.thesis, 230))}</p>${x.price != null ? `<p class="cap">Kurs ${fmtNum(x.price, 2)} ${esc(x.ccy || '')} · Yahoo, ${fmtDate(x.priceDate)}</p>` : ''}
      ${x.defence ? `<div class="warn"><b>${esc(E.DEFENCE_RULE)}</b> ${esc(x.defenceText)}</div>` : ''}
      <a class="btn primary" href="#kauf/2">Weiter: Gegenargumente</a></section>`;
  }
  if (n === 2) {
    const args = A.advocatusArgs(x.advIdea || { name: x.name, counterThesis: x.counter, metrics: [] }, LT);
    const hits = [...A.alreadyInEtfs(x.full, LT), ...A.alreadyInEtfs(x.name, LT)];
    const hit = hits[0];
    const label = { gegenthese: 'Gegenthese', bewertung: 'Bewertung', verschuldung: 'Verschuldung', momentum: 'Momentum', konzentration: 'Konzentration', prozess: 'Frage an dich' };
    return flowHead(2, 4, 'Gegenargumente', '#kauf/1') + `<section class="card"><p class="label">Der Anwalt des Teufels</p><p class="statement" style="margin-top:0">Drei Gründe, warum das schiefgehen kann.</p><ol class="adv">${args.map(a => `<li><b>${esc(label[a.typ] || a.typ)}.</b> ${esc(a.text)}${a.quelle ? `<small>${esc(a.quelle)}${a.stand ? ', ' + esc(a.stand) : ''}</small>` : ''}</li>`).join('')}</ol>
      <div class="${hit ? 'note' : 'card flat'}" style="${hit ? '' : 'margin:.6rem 0 0'}"><b>${term('lookthrough', 'Durchblick')}:</b> ${hit ? `${esc(hit.name)} steckt über deine ETFs schon zu etwa ${fmtNum(hit.pct, 1)} % in deinem Depot.` : `${esc(x.name)} steckt nach den Daten nicht in deinen ETFs (Index-Näherung, Stand ${esc(look.stand)}).`}</div>
      <a class="btn primary" style="margin-top:.8rem" href="#kauf/3">Gelesen, weiter: Betrag</a></section>`;
  }
  if (n === 3) {
    const rate = !x.ccy || x.ccy === 'CHF' ? 1 : STATE.fx.rates[x.ccy];
    const after = ((held?.wert || 0) + flow.amount) / ST.total * 100;
    const lv = after > lim ? 'rot' : after > lim * 0.9 ? 'gelb' : 'gruen';
    const stk = x.price != null && rate ? Math.floor(flow.amount / (x.price * rate)) : null;
    return flowHead(3, 4, 'Wie viel?', '#kauf/2') + `<section class="card"><p class="label">Betrag in CHF</p><div class="stepper"><button type="button" data-act="amt" data-d="-250" aria-label="250 weniger">−</button><div class="v num">${fmtNum(flow.amount)}</div><button type="button" data-act="amt" data-d="250" aria-label="250 mehr">+</button></div>
      <p class="statement">${fmtNum(after, 2)} % deines Vermögens ${status(lv, lv === 'rot' ? 'Über der Limite' : lv === 'gelb' ? 'Fast an der Limite' : 'Im Rahmen')}</p><p class="cap">Limite für eine ${x.cat === 'Wette' ? 'Wette' : 'Kernposition'}: ${lim} % je Titel (deine Einstellung). ${stk != null ? `Etwa ${fmtNum(stk)} Stück.` : 'Stückzahl bei Saxo nach Kurs.'}</p>
      <button class="btn primary" style="margin-top:.8rem" data-act="go" data-to="#kauf/4" ${lv === 'rot' || flow.amount <= 0 ? 'disabled' : ''}>Weiter: Pre-Mortem</button>${lv === 'rot' ? '<p class="cap" style="color:var(--rot)">Verkleinere den Betrag, dann geht es weiter.</p>' : ''}</section>`;
  }
  if (n === 4) {
    const ok = flow.pm.trim().length > 5 && (!x.defence || flow.ack);
    return flowHead(4, 4, 'Pre-Mortem', '#kauf/3') + `<section class="card"><p class="label">${term('premortem', 'Pre-Mortem')}</p><p class="statement" style="margin-top:0">Stell dir vor, es sind zwei Jahre vergangen und die Wette ist gescheitert. Warum?</p>
      <label class="field"><span>Ich habe übersehen, dass …</span><textarea id="pm" placeholder="… der Hype schneller war als der Umsatz">${esc(flow.pm)}</textarea></label>
      ${x.defence ? `<label class="check"><input type="checkbox" id="ack" ${flow.ack ? 'checked' : ''}><span>Ich weiss, dass dieser Titel Rüstungsnähe hat und meiner Regel «${esc(E.DEFENCE_RULE)}» widerspricht.</span></label>` : ''}
      <div class="card flat" style="margin:.6rem 0"><b>Zusammenfassung</b><div class="cap">${esc(x.name)} · ${fmtCHF(flow.amount)} · ${esc(x.cat)}</div></div>
      <button class="btn primary" id="saveKauf" ${ok ? '' : 'disabled'}>Im Journal festhalten</button></section>`;
  }
  return flowHead(4, 4, 'Fertig', '#heute') + `<section class="card"><div class="done-burst"><div class="sparks">${sparks()}</div><div class="orb gruen">✓</div><h1 style="margin:0">Festgehalten.</h1><p class="muted">Jetzt bei Saxo von Hand kaufen.</p></div>
    <ul class="list"><li><div class="item" style="cursor:default"><span>1</span><div class="grow">Saxo öffnen und «${esc(x.name)}» suchen</div></div></li><li><div class="item" style="cursor:default"><span>2</span><div class="grow">Etwa ${fmtCHF(flow.amount)} kaufen, Ticker ${esc(x.yahoo || x.ticker)}</div></div></li><li><div class="item" style="cursor:default"><span>3</span><div class="grow">Review in 6 Monaten (${fmtDate(A.addMonths(TODAY, 6))}) und 12 Monaten, die App erinnert dich</div></div></li></ul>
    <a class="btn primary" href="#heute" style="margin-top:.8rem">Zurück zu Heute</a></section>`;
};
const sparks = () => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<span style="left:50%;top:44px;--x:${Math.round(Math.cos(a) * 110)}px;--y:${Math.round(Math.sin(a) * 70 - 20)}px;animation-delay:${i * 40}ms">✦</span>`; }).join('');

views.monat = (p) => {
  const n = Number(p[0]) || 1;
  const dep = STATE.monatlichEinzahlung;
  const fl = C.rebalanceBausteine(ST.by, TARGETS, 'einzahlung', dep).flows;
  if (n === 1) return flowHead(1, 3, 'Einzahlung', '#heute') + `<section class="card"><p class="label">Dezember ${example}</p><div class="big">${fmtCHF(dep)}</div><p class="statement">Ist die monatliche Einzahlung auf dem Saxo-Konto eingegangen?</p><div class="stack"><a class="btn primary" href="#monat/2">Ja, ist da</a><a class="btn ghost" href="#heute">Noch nicht, später</a></div></section>`;
  if (n === 2) return flowHead(2, 3, 'Verteilen', '#monat/1') + `<section class="card"><p class="label">So verteilst du sie</p><ul class="list">${C.BAUSTEINE.filter(b => fl[b] > 0.5).map(b => `<li><label class="check" style="width:100%"><input type="checkbox" class="chk"><span class="grow"><b>${BLOCK_ICON[b]} ${C.LABEL[b]}</b><br><span class="cap">${b === 'liq' ? 'bleibt als Liquidität auf dem Konto' : 'bei Saxo von Hand kaufen'}</span></span><b class="num">${fmtCHF(fl[b])}</b></label></li>`).join('')}</ul><p class="cap">Haken setzen, sobald gekauft. Die Verteilung füllt zuerst, was am stärksten untergewichtet ist.</p><button class="btn primary" style="margin-top:.6rem" data-act="go" data-to="#monat/3">Alles gekauft, weiter</button></section>${more('Rechenweg', `<p class="cap">${esc(C.rebalanceBausteine(ST.by, TARGETS, 'einzahlung', dep).steps.join(' '))}</p>${tabelleBausteine()}`)}`;
  return flowHead(3, 3, 'Fertig', '#heute') + `<section class="card"><div class="done-burst"><div class="sparks">${sparks()}</div><div class="orb gruen">✓</div><h1 style="margin:0">Dezember abgeschlossen.</h1><p class="muted">Der Punkt ist von «Heute» verschwunden.</p></div><button class="btn primary" data-act="month-done">Zurück zu Heute</button></section>`;
};
views.mix = (p) => {
  const n = Number(p[0]) || 1;
  const NAMES = { usa: 'USA', europaRest: 'Europa', japan: 'Japan', em: 'Schwellenländer', schweiz: 'Schweiz' };
  if (n === 1) return flowHead(1, 3, 'Lage', '#verstehen/lage') + `<section class="card"><p class="label">Was hat sich geändert?</p><p class="statement" style="margin-top:0">${esc(lage.leitSatz)}</p><p class="cap">Lagebild vom ${esc(lage.stand)}</p><a class="btn primary" href="#mix/2">Weiter: Vorschlag</a></section>`;
  if (n === 2) return flowHead(2, 3, 'Vorschlag', '#mix/1') + `<section class="card"><p class="label">Kleine Verschiebungen</p><ul class="list">${lage.tilts.map(t => `<li><div class="item" style="cursor:default;align-items:flex-start"><b class="val" style="color:${t.pp > 0 ? 'var(--gruen)' : t.pp < 0 ? 'var(--rot)' : 'inherit'}">${t.pp > 0 ? '+' : ''}${t.pp}</b><div class="grow"><b>${esc(NAMES[t.block] || t.block)}</b><div class="cap">${esc(first(t.grund, 150))}</div></div></div></li>`).join('')}</ul><p class="cap">Prozentpunkte gegenüber dem neutralen Mix.</p><a class="btn primary" href="#mix/3">Weiter</a></section>`;
  return flowHead(3, 3, 'Übernehmen', '#mix/2') + `<section class="card"><p class="statement" style="margin-top:0">Soll der Basisplan so angepasst werden?</p><p class="muted">In der echten App würde jetzt der Aufbauplan neu verteilt. Bereits gekaufte Positionen bleiben unverändert.</p><div class="stack"><button class="btn primary" data-act="toast" data-m="Skizze: Hier würde der Basisplan angepasst." data-go="#heute">Ja, übernehmen</button><a class="btn ghost" href="#verstehen/lage">Nein, so lassen</a></div></section>`;
};

// ---- Karte und Designregeln ----
views.karte = () => `<a class="crumb" href="#verstehen">‹ Verstehen</a><h1>Karte: alt → neu</h1><p class="muted">Kein Feature geht verloren. Vier Bereiche statt neun.</p>
  <div class="tiles" style="margin-bottom:1rem">${AREAS.map(a => `<a class="tile" href="${a.href}"><b>${esc(a.name)}</b><span>${esc(a.frage)}</span></a>`).join('')}</div>
  <div class="card map"><div class="tablewrap"><table><thead><tr><th>Bisher</th><th>Jetzt</th></tr></thead><tbody>${MAPPING.map(([a, n, w]) => `<tr><td style="white-space:normal;font-weight:500">${esc(a)}</td><td style="white-space:normal"><b>${esc(n)}</b><div class="cap">${esc(w)}</div></td></tr>`).join('')}</tbody></table></div></div>`;
views.system = () => `<a class="crumb" href="#verstehen">‹ Verstehen</a><h1>Designregeln</h1>
  <section class="card"><h2>Grün, Gelb, Rot gelten überall gleich</h2><div class="legend"><div>${status('gruen', 'Grün: nichts zu tun')}</div><div>${status('gelb', 'Gelb: bald prüfen')}</div><div>${status('rot', 'Rot: jetzt handeln')}</div></div><p class="cap">Immer Farbe, Symbol und Wort zusammen, nie nur Farbe.</p></section>
  <section class="card"><h2>Ein Bildschirm, eine Aufgabe</h2><p class="label">Beschriftung</p><div class="big">CHF 123'456</div><p class="statement">Ein Satz, der sagt, was die Zahl bedeutet.</p><button class="btn primary">Ein Knopf</button><p class="cap">Alles andere steht hinter «Details» oder in der Fachansicht (Schalter oben rechts, standardmässig aus).</p></section>
  <section class="card"><h2>Fachbegriffe in Klartext</h2><p>In einem schlechten Jahr wären etwa CHF … weg. Fachbegriff: ${term('cvar', 'CVaR 95 %')}.</p></section>
  <section class="card"><h2>Grösse und Karten</h2><p>Tippflächen mindestens 48 Pixel, Hauptknopf 52 Pixel, Karten mit 20 Pixel Rundung, Zahlen in Fraunces, Text in Instrument Sans (wie die echte App).</p></section>
  ${more('Beispiel für Details', '<p>So sieht aufgeklappter Inhalt aus: Tabellen, Quellen, Rechenwege.</p>')}`;

// ---------- Router ----------
const NAVI = [['heute', 'Heute', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>'],
  ['depot', 'Mein Depot', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V8h4v10M10 18V5h4v13M16 18v-7h4v7"/></svg>'],
  ['ideen', 'Ideen', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>'],
  ['verstehen', 'Verstehen', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>']];
const AREA_OF = { heute: 'heute', depot: 'depot', ideen: 'ideen', verstehen: 'verstehen', kauf: 'ideen', monat: 'depot', mix: 'verstehen', karte: 'verstehen', system: 'verstehen' };
function render() {
  const parts = decodeURIComponent((location.hash || '#heute').slice(1)).split('?')[0].split('/').filter(Boolean);
  const v = parts[0] || 'heute';
  const area = AREA_OF[v] || 'heute';
  const acts = nextActions();
  $('#nav').innerHTML = NAVI.map(([id, l, ic]) => `<a href="#${id}" class="${area === id ? 'on' : ''}" ${area === id ? 'aria-current="page"' : ''}>${ic}<span>${l}</span>${id === 'heute' && acts.length ? '<span class="dot" aria-label="offen"></span>' : ''}</a>`).join('');
  const main = $('#main');
  main.innerHTML = (views[v] || views.heute)(parts.slice(1));
  main.style.animation = 'none'; void main.offsetWidth; main.style.animation = '';
  document.title = 'Skizze · ' + (NAVI.find(n => n[0] === area)?.[1] || 'Anlage-App');
  document.body.classList.toggle('fach', !!S.fach);
  $('#fachBtn').setAttribute('aria-pressed', String(!!S.fach));
  main.querySelectorAll('details.more').forEach(d => { d.open = !!S.fach; });
  const pm = $('#pm'); if (pm) pm.addEventListener('input', () => { flow.pm = pm.value; const b = $('#saveKauf'); if (b) b.disabled = !(flow.pm.trim().length > 5 && (!flow.kauf.defence || flow.ack)); });
  const ack = $('#ack'); if (ack) ack.addEventListener('change', () => { flow.ack = ack.checked; const b = $('#saveKauf'); if (b) b.disabled = !(flow.pm.trim().length > 5 && flow.ack); });
}
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-term]');
  if (t) { const [h, b] = TERMS[t.dataset.term]; $('#sheetBody').innerHTML = `<p class="label">Fachbegriff</p><h2 style="font-size:1.3rem">${esc(h)}</h2><p>${esc(b)}</p><button class="btn" data-act="sheet-close">Verstanden</button>`; $('#sheet').showModal(); return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'sheet-close') $('#sheet').close();
  else if (a === 'star') { const k = el.dataset.key; const i = S.watch.indexOf(k); if (i >= 0) S.watch.splice(i, 1); else S.watch.push(k); save(); render(); toast(i >= 0 ? 'Von der Merkliste genommen.' : 'Auf die Merkliste gesetzt.'); }
  else if (a === 'these-ok') { S.helusChecked[el.dataset.t] = TODAY; save(); location.hash = '#heute'; toast('Erledigt. Der Hinweis ist weg, bis es wieder einen Anlass gibt.'); }
  else if (a === 'amt') { flow.amount = Math.max(0, (flow.amount || 0) + Number(el.dataset.d)); render(); }
  else if (a === 'go') location.hash = el.dataset.to;
  else if (a === 'month-done') { S.monthDone = TODAY.slice(0, 7); save(); location.hash = '#heute'; toast('Dezember abgeschlossen.'); }
  else if (a === 'toast') { toast(el.dataset.m); if (el.dataset.go) location.hash = el.dataset.go; }
  else if (a === 'reset') { localStorage.removeItem(KEY); location.hash = '#heute'; location.reload(); }
});
document.addEventListener('click', e => {
  if (e.target.id === 'saveKauf') {
    const x = flow.kauf;
    S.journal.push({ id: 'j' + Date.now(), typ: 'kauf', date: TODAY, titel: x.name, ticker: x.ticker, yahoo: x.yahoo, isin: x.isin, amount: flow.amount, cat: x.cat, preMortem: flow.pm.trim() });
    save(); location.hash = '#kauf/5';
  }
});
$('#fachBtn').addEventListener('click', () => { S.fach = !S.fach; save(); render(); });
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
const foot = document.createElement('p'); foot.className = 'foot'; foot.innerHTML = `Skizze · Beispieldaten · <button class="link" data-act="reset">Skizze zurücksetzen</button>`; $('.layout').appendChild(foot);
window.__skizze = { ST, S, nextActions };
