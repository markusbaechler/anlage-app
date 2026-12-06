import * as C from './calc.js';
import { load, save, emptyState, makeBackup, validateBackup, uid, clone } from './store.js';
import { DEFAULT_ETFS, ETF_KRITERIEN } from './etfs.js';
import { parseCSV, FIELDS, guessMapping } from './csv.js';
import { demoState } from './demo.js';
import * as D from './delight.js';
import * as Ideas from './ideas.js';
import * as G from './genius.js';
import * as GU from './genius-ui.js';
import { APP_VERSION, versionText } from './version.js';
import * as A from './analyse.js';
import * as AU from './analyse-ui.js';
import * as Kurse from './kurse.js';
import * as DBX from './dropbox-sync.js';
import * as Ent from './entdecken.js';
import * as EntUI from './entdecken-ui.js';

const { fmtCHF, fmtPct, fmtNum, fmtDate, parseNum, LABEL } = C;
let state = load();
let lookCatalog = null, stressBundle = null, kurseData = null, thesenStatus = null, monatsbrief = null;
const mig = G.migrateGeniusState(state.geniusPrefs);
state.geniusPrefs = mig.prefs;
let geniusMigrationNotes = mig.notes || [];
if (mig.changed) { try { save(state); } catch (e) { console.warn(e); } }
let costAssumptions = null;
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);
const persist = () => { save(state); render(); };
const AMPEL_TXT = { gruen: 'Grün', gelb: 'Gelb', rot: 'Rot', grau: 'Keine Daten' };
const ampel = (l, big) => `<span class="ampel ${l}${big ? ' big' : ''}" role="img" aria-label="Ampel ${AMPEL_TXT[l] || l}"></span>`;
const fach = (inner, title = 'Fachansicht') => `<details class="fach"><summary>${title}<span class="hint">Kennzahlen und Berechnungsweg</span></summary><div class="fach-body">${inner}</div></details>`;
const etfByKey = k => state.settings.etfs.find(e => e.key === k);
const rate = ccy => C.fxRate(state.fx, ccy);
const numIn = (name, val, attrs = '') => `<input name="${name}" inputmode="decimal" autocomplete="off" value="${val == null ? '' : esc(typeof val === 'number' ? String(val) : val)}" ${attrs}>`;

const VIEWS = [
  { id: 'start', label: 'Start', short: 'Start', icon: '◉' },
  { id: 'aufbau', label: 'Aufbauplan', short: 'Aufbau', icon: '▤' },
  { id: 'portfolio', label: 'Portfolio', short: 'Portfolio', icon: '◔' },
  { id: 'rebalancing', label: 'Rebalancing', short: 'Rebal.', icon: '⇄' },
  { id: 'themen', label: 'Themen & Ideen', short: 'Ideen', icon: '✦' },
  { id: 'entdecken', label: 'Entdecken', short: 'Entd.', icon: '✧' },
  { id: 'lage', label: 'Lage', short: 'Lage', icon: '☁' },
  // Genius hängt unter Lage (#genius), ohne extra Tab.
  { id: 'analyse', label: 'Analyse', short: 'Analyse', icon: '◎' },
];
const NAV_ICONS = {
  start: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>`,
  aufbau: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V9l8-5 8 5v10"/><path d="M9 19v-6h6v6"/></svg>`,
  portfolio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V8h4v10M10 18V5h4v13M16 18v-7h4v7"/></svg>`,
  rebalancing: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg>`,
  themen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 14 9l5.5.5L15.5 13l1.5 5.5L12 16l-5 2.5L8.5 13 4.5 9.5 10 9z"/></svg>`,
  entdecken: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.5-3.5"/><path d="M11 8.5v5M8.5 11h5"/></svg>`,
  lage: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16a5 5 0 0 1 1-9 6 6 0 0 1 11 2h1a4 4 0 0 1 0 8H7"/></svg>`,
  analyse: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V10l4 2 4-6 4 4 4-8v17"/><path d="M4 19h16"/></svg>`
};
const hashPath = () => {
  const raw = decodeURIComponent((location.hash || '#start').replace(/^#/, '') || 'start');
  const parts = raw.split('/').filter(Boolean);
  let view = parts[0] || 'start';
  let themeId = parts[1], ideaId = parts[2];
  if (view === 'journal') { themeId = themeId || 'journal'; view = 'analyse'; }
  return { view, themeId, ideaId };
};
const currentView = () => hashPath().view;


// ---------- Plan-Hilfen ----------
function planInfo() {
  const p = state.plan; if (!p) return null;
  const items = p.tranches.flatMap(t => t.items);
  const open = p.tranches.filter(t => t.items.some(i => !i.done));
  const next = open[0] || null;
  const planned = items.reduce((s, i) => s + i.chf, 0);
  const done = items.filter(i => i.done).reduce((s, i) => s + (i.appliedCHF || 0), 0);
  return { open, next, planned, done, active: open.length > 0, overdue: next && next.datum <= today() };
}
function status() { return C.computeStatus(state); }
function isEmpty() { return !state.positions.length && !(state.liquiditaet > 0); }
function analyseCtx() {
  return {
    state, status: status(), path: hashPath(), today: today(),
    lookCatalog, stressBundle, kurse: kurseData, thesenStatus, monatsbrief,
    blAnnahmen, ideas: ideasData, entdecken: entdeckenData, costAssumptions, universum: etfUniversum,
  };
}
function steuerAmpel() {
  const ks = A.ks36(AU.ksInput(analyseCtx()));
  const kurz = ks.allPass && !ks.missing
    ? 'Vorprüfung nach KS 36 gemäss deinen Angaben erfüllt. Hilfsraster, keine Steuerberatung.'
    : ks.sentence;
  return { level: ks.level, kurz };
}

// ---------- Rendering ----------
function render() {
  paintVersion();
  const v = currentView();
  const navOn = (id) => v === id || (id === 'lage' && v === 'genius') || (id === 'analyse' && v === 'analyse');
  const nav = VIEWS.map(x => `<a href="#${x.id}" class="${navOn(x.id) ? 'active' : ''}" ${navOn(x.id) ? 'aria-current="page"' : ''}><span class="ni">${NAV_ICONS[x.id] || x.icon}</span><span class="nl">${x.label}</span><span class="ns">${x.short}</span></a>`).join('');
  $('#nav').innerHTML = nav;
  $('#settingsLink').classList.toggle('active', v === 'einstellungen');
  $('#demoBanner').hidden = !state.demo;
  const fn = { start: vStart, aufbau: vAufbau, portfolio: vPortfolio, rebalancing: vRebal, themen: vThemen, entdecken: vEntdecken, lage: vLage, genius: vGenius, analyse: () => AU.page(analyseCtx()), einstellungen: vSettings }[v] || vStart;
  $('#main').innerHTML = fn();
  if (v === 'analyse') AU.bind(analyseCtx());
  if (v === 'entdecken') EntUI.bind($('#main'));
  const path = hashPath();
  let title = (VIEWS.find(x => x.id === v)?.label || 'Einstellungen');
  if (v === 'genius') title = 'Fundament-Genius';
  if (v === 'analyse') {
    const sub = AU.SUBS.find(s => s.id === AU.subOf(path));
    title = (sub && sub.label && sub.id) ? (sub.label + ' · Analyse') : 'Analyse';
  }
  if (v === 'themen' && path.themeId) {
    const th = Ideas.findTheme(ideasData, path.themeId);
    const idea = path.ideaId && Ideas.findIdea(th, path.ideaId);
    title = (idea ? (idea.kurzname || idea.name) : (th ? th.name.split(' (')[0] : title)) + ' · Themen';
  }
  if (v === 'entdecken') {
    const th = entdeckenData && Ent.findTheme(entdeckenData, path.themeId);
    const st = th && path.ideaId && Ent.findStock(th, path.ideaId);
    if (st) title = (st.name || st.yahooSymbol) + ' · Entdecken';
    else if (th) title = th.name.split(' (')[0] + ' · Entdecken';
    else title = 'Entdecken';
  }
  document.title = title + ' · Anlage-App';
  const mainEl = $('#main');
  if (render.enter) { mainEl.classList.remove('enter'); void mainEl.offsetWidth; mainEl.classList.add('enter'); render.enter = false; }
  else mainEl.classList.remove('enter');
  D.applyTheme();
  D.animateHero();
}

function head(level, sentence, sub = '') {
  return `<section class="lead card">${ampel(level, true)}<div><p class="lead-s">${sentence}</p>${sub ? `<p class="muted">${sub}</p>` : ''}</div></section>`;
}

// ---------- Start ----------
function vStart() {
  const st = status(); const pi = planInfo();
  const aA = C.ampelAufteilung(st, pi?.active), aL = C.ampelLimiten(st), aR = st.risk.level;
  const ziel = state.settings.vermoegenZiel || 500000;
  let h = '<h1>Bin ich auf Kurs?</h1>';
  h += D.heroCard(st.total, ziel, pi?.active ? `Aufbau ${C.fmtPct(pi.planned ? pi.done / pi.planned * 100 : 0, 0)}` : '');
  if (isEmpty() && !state.plan) {
    h += head('grau', 'Noch ist nichts investiert. Der erste Schritt ist ein Aufbauplan: Er verteilt dein Kapital in Tranchen auf die vier Bausteine.', 'Dein Depot startet bei null. Alle Daten bleiben nur in diesem Browser.');
    h += `<div class="card cta"><h2>So startest du</h2><ol class="steps"><li><b>Aufbauplan erstellen:</b> vorhandenes Kapital, monatliche Einzahlung und Staffelung eingeben.</li><li><b>Tranche bei Saxo kaufen</b> und in der Checkliste abhaken. Die Positionen werden automatisch erfasst.</li><li><b>Kurse nachtragen</b>, dann zeigen die Ampeln, ob du auf Kurs bist.</li></ol>
      <div class="btns"><a class="btn primary" href="#aufbau">Aufbauplan erstellen</a><a class="btn" href="#portfolio">Bestehende Positionen erfassen</a><button class="btn ghost" data-action="demo-load">Beispieldaten laden</button></div></div>`;
    h += GU.geniusTeaser(!!state.geniusComplete);
    h += D.ideasTeaser(ideasData);
    h += EntUI.teaser(entdeckenData);
    return h;
  }
  const worst = ['rot', 'gelb', 'gruen'].find(l => [aA, aL, aR].includes(l)) || 'grau';
  let sentence;
  if (pi?.active) sentence = `Der Aufbau läuft: ${fmtCHF(pi.done)} von ${fmtCHF(pi.planned)} sind investiert. ${pi.next ? `Nächster Schritt: Tranche ${pi.next.nr} am ${fmtDate(pi.next.datum)}.` : ''}`;
  else if (worst === 'gruen') sentence = 'Ja, du bist auf Kurs. Alle Bausteine liegen in ihrer Bandbreite und keine Limite ist verletzt.';
  else if (worst === 'gelb') sentence = 'Weitgehend auf Kurs, es gibt aber Punkte, die du im Auge behalten solltest.';
  else sentence = 'Nicht ganz auf Kurs: Mindestens ein Baustein oder eine Limite braucht eine Korrektur.';
  h += head(pi?.active ? 'gelb' : worst, sentence, st.total > 0 ? `Gesamtvermögen in der App: <b>${fmtCHF(st.total)}</b>` : '');

  // To-dos
  const todos = [];
  if (pi?.active && pi.next) {
    const t = pi.next;
    todos.push(`<li class="todo main"><div><b>Tranche ${t.nr} von ${state.plan.tranches.length} ${pi.overdue ? '<span class="tag rot">fällig</span>' : `am ${fmtDate(t.datum)}`}</b><br>${fmtCHF(t.items.filter(i => !i.done).reduce((s, i) => s + i.chf, 0))} bei Saxo kaufen, aufgeteilt auf ${t.items.filter(i => !i.done).length} ETF.</div><a class="btn primary" href="#aufbau">Zur Checkliste</a></li>`);
  } else if (!state.plan && st.total > 0 && st.pct.liq > state.settings.targets.liq.max + 10) {
    todos.push(`<li class="todo main"><div><b>Viel Liquidität (${fmtPct(st.pct.liq)})</b><br>Ein Aufbauplan investiert sie gestaffelt.</div><a class="btn primary" href="#aufbau">Aufbauplan erstellen</a></li>`);
  }
  const dd = C.drawdown(state.settings.crash.high, state.settings.crash.current);
  if (state.settings.crash.enabled && dd != null && dd <= state.settings.crash.threshold && pi?.active) todos.push(`<li class="todo"><div><b>Markteinbruch: Weltaktien ${fmtPct(dd)} vom Höchststand.</b><br>Regel: künftige Tranchen können vorgezogen werden.</div><a class="btn" href="#aufbau">Ansehen</a></li>`);
  if (!pi?.active) for (const b of C.BAUSTEINE) if (st.total > 0 && !st.inBand[b]) todos.push(`<li class="todo"><div><b>${LABEL[b]} ausserhalb der Bandbreite</b> (${fmtPct(st.pct[b])}, Band ${state.settings.targets[b].min}–${state.settings.targets[b].max} %).</div><a class="btn" href="#rebalancing">Vorschlag</a></li>`);
  for (const l of st.limits.filter(l => l.level === 'rot')) todos.push(`<li class="todo"><div><b>Limite verletzt: ${esc(l.name)}</b> ${fmtPct(l.ist)} (max. ${l.max} %). ${l.excessCHF > 0 ? `Kürzen um ca. ${fmtCHF(l.excessCHF)}.` : ''}</div><a class="btn" href="#rebalancing">Kürzen</a></li>`);
  if (st.missing.length) todos.push(`<li class="todo"><div><b>${st.missing.length} Position(en) ohne Kurs oder Wechselkurs</b>, sie fehlen in der Rechnung.</div><a class="btn" href="#portfolio">Nachtragen</a></li>`);
  const fxNeeded = [...new Set(state.positions.map(p => (p.waehrung || 'CHF').toUpperCase()).filter(c => c !== 'CHF'))];
  if (fxNeeded.length && (!state.fx.date || (Date.now() - new Date(state.fx.date)) / 864e5 > 7)) todos.push(`<li class="todo"><div><b>Wechselkurse aktualisieren</b> (${fxNeeded.join(', ')}).</div><button class="btn" data-action="fx-refresh">Jetzt holen</button></li>`);
  const rebalDue = A.nextRebalanceDate(state.lastRebalance, 6, today());
  if (rebalDue.overdue) todos.push(`<li class="todo"><div><b>Rebalancing fällig</b> (Termin ${fmtDate(rebalDue.due)}).</div><a class="btn" href="#rebalancing">Vorschlag</a></li>`);
  for (const al of (typeof lookCatalog !== 'undefined' ? AU.alertsOf(analyseCtx()) : []).filter(a => a.typ === 'these' || a.typ === 'taktik' || a.typ === 'review').slice(0, 3)) {
    todos.push(`<li class="todo"><div><b>${esc(al.titel)}</b><br>${esc(al.text)}</div><a class="btn" href="${esc(al.href)}">Ansehen</a></li>`);
  }
  if (st.total > 0) todos.push(`<li class="todo"><div><b>Analyse</b><br>Zielpfad, Durchblick, Stress-Tests und die Steuer-Ampel.</div><a class="btn" href="#analyse">Öffnen</a></li>`);
  h += `<section class="card"><h2>Was soll ich jetzt tun?</h2>${todos.length ? `<ul class="todos">${todos.join('')}</ul>` : '<p class="muted">Nichts Dringendes. Nächster Termin: ordentliches Rebalancing (zweimal pro Jahr).</p>'}</section>`;

  // Ampeln
  const chTxt = st.chShare == null ? '' : ` Schweiz-Anteil an Aktien ${fmtPct(st.chShare)}.`;
  const cards = [
    ['Aufteilung', aA, pi?.active ? 'Während des Aufbaus ist die Abweichung vom Ziel gewollt.' : aA === 'gruen' ? 'Alle vier Bausteine liegen in ihrer Bandbreite.' : aA === 'grau' ? 'Noch keine Werte.' : 'Mindestens ein Baustein liegt ausserhalb seiner Bandbreite.', '#portfolio'],
    ['Limiten', aL, aL === 'gruen' ? 'Keine Position und kein Thema über dem Maximalgewicht.' + chTxt : aL === 'grau' ? 'Noch keine Werte.' : aL === 'gelb' ? 'Etwas nähert sich einer Limite (über 90 %) oder der Schweiz-Anteil ist tief.' + chTxt : 'Mindestens eine Limite ist überschritten.' + chTxt, '#rebalancing'],
    ['Risiko', aR, st.risk.loss == null ? 'Noch keine Werte.' : `Fallen Aktien um ${-state.settings.limits.stressEquity} %, verliert das Portfolio rund ${fmtPct(-st.risk.loss, 0)} (tragbar: ${-st.risk.tol} %). Historische Szenarien in der Analyse.`, '#analyse/risiko'],
    ['Steuern', steuerAmpel().level, steuerAmpel().kurz, '#analyse/kosten'],
  ];
  h += `<section class="grid4">${cards.map(([t, l, s, href]) => `<a class="card ampelcard" href="${href}">${ampel(l)}<div><h3>${t}</h3><p>${s}</p></div></a>`).join('')}</section>`;
  h += GU.geniusTeaser(!!state.geniusComplete);
  h += D.ideasTeaser(ideasData);
  h += EntUI.teaser(entdeckenData);
  h += fach(fachTable(st) + `<h4>Risiko-Faustrechnung</h4><p class="mono">Verlust = (Basisplan + Eigene Ideen) × ${state.settings.limits.stressEquity} % + Gold × ${state.settings.limits.stressGold} %<br>= (${fmtCHF(st.by.basis + st.by.ideen)}) × ${state.settings.limits.stressEquity} % + ${fmtCHF(st.by.gold)} × ${state.settings.limits.stressGold} % = ${fmtCHF(st.risk.lossCHF || 0)} = ${fmtPct(st.risk.loss)}</p><p class="muted">Ampel: grün bis ${state.settings.limits.lossTolerance} %, gelb bis ${state.settings.limits.lossTolerance - 5} %, sonst rot. Faustregel. Historische Analogien und Modell-VaR liegen unter <a href="#analyse/risiko">Analyse → Risiko</a>. Liquidität gilt hier als verlustfrei.</p>`);
  return h;
}

function fachTable(st) {
  const T = state.settings.targets;
  return `<div class="tablewrap"><table><thead><tr><th>Baustein</th><th class="r">Ist CHF</th><th class="r">Ist</th><th class="r">Ziel</th><th class="r">Band</th><th class="r">Abw.</th><th class="r">Abw. CHF</th></tr></thead><tbody>${C.BAUSTEINE.map(b => `<tr><td>${ampel(st.total > 0 ? (st.inBand[b] ? 'gruen' : 'rot') : 'grau')} ${LABEL[b]}</td><td class="r">${fmtCHF(st.by[b])}</td><td class="r">${fmtPct(st.pct[b])}</td><td class="r">${T[b].target} %</td><td class="r">${T[b].min}–${T[b].max} %</td><td class="r">${st.total > 0 ? (st.dev[b] > 0 ? '+' : '') + fmtPct(st.dev[b]) : '–'}</td><td class="r">${fmtCHF(st.by[b] - T[b].target / 100 * st.total)}</td></tr>`).join('')}<tr class="sum"><td>Total</td><td class="r">${fmtCHF(st.total)}</td><td class="r">100 %</td><td class="r">${C.BAUSTEINE.reduce((s, b) => s + T[b].target, 0)} %</td><td></td><td></td><td></td></tr></tbody></table></div>
  <p class="muted">Ist % = Wert des Bausteins ÷ Gesamtvermögen (Positionen zu aktuellem Kurs × Wechselkurs in CHF, plus Liquidität). Abweichung = Ist − Ziel.</p>`;
}

function vPlaceholder(title, etappe, txt) {
  return `<h1>${title}</h1>${head('grau', `Dieser Bereich kommt in Etappe ${etappe}.`, txt)}<div class="card"><p>Etappe 1 («Fundament») umfasst Start, Aufbauplan, Portfolio und Rebalancing. ${title} folgt als nächster Ausbauschritt.</p></div>`;
}
function watchedSet() { return new Set(state.watchlist || []); }
function vThemen() {
  const { themeId, ideaId } = hashPath();
  const data = ideasData || Ideas.DEFAULT_IDEAS;
  const watched = watchedSet();
  let html;
  if (themeId && ideaId) {
    const th = Ideas.findTheme(data, themeId);
    const idea = Ideas.findIdea(th, ideaId);
    html = Ideas.ideaPage(data, th, idea, watched, data.helusPharma);
  } else if (themeId) {
    const th = Ideas.findTheme(data, themeId);
    html = Ideas.themePage(data, th, watched);
  } else {
    html = Ideas.themesOverview(data, watched);
  }
  return html.replace(/<\/h1>/, `</h1>${EntUI.subnav('themen')}`);
}
function vEntdecken() {
  return EntUI.page({ entdecken: entdeckenData, path: hashPath(), watched: watchedSet(), state });
}


function geniusCapital() {
  const st = status();
  if (state.plan && state.plan.input && state.plan.input.kapital > 0) return state.plan.input.kapital;
  if (st.total > 0) return st.total;
  return state.settings.vermoegenZiel || 500000;
}
function currentMix() {
  const prefs = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
  const lage = lageData;
  const cap = geniusCapital();
  const basisShare = (state.settings.targets && state.settings.targets.basis && state.settings.targets.basis.target) || 50;
  const mix = G.composeMix(prefs, lage, etfUniversum, { capital: cap, basisShare, annahmen: blAnnahmen, fundament: fundamentData, costAssumptions });
  mix.migrationNotes = geniusMigrationNotes;
  const baseline = G.baselineWorld(etfUniversum, prefs, cap, basisShare);
  return { mix, baseline, prefs };
}
function vLage() { return GU.lagePage(lageData, !!state.geniusComplete, fundamentData); }
function vGenius() {
  const path = hashPath();
  const sub = path.themeId; // fragen | mix | undefined
  const step = path.ideaId;
  if (sub === 'fragen' || (!state.geniusComplete && sub !== 'mix')) {
    const n = G.QUESTIONS.length;
    const st = Math.max(1, Math.min(n, Number(step) || 1));
    return GU.questionsPage(state.geniusPrefs || G.DEFAULT_PREFS, st);
  }
  const { mix, baseline } = currentMix();
  const reveal = vGenius._reveal; vGenius._reveal = false;
  return GU.mixPage(mix, baseline, { reveal, migrationNotes: geniusMigrationNotes });
}
function adoptGeniusMix() {
  const { mix } = currentMix();
  if (!mix.lines.length) return toast('Kein Mix zum Übernehmen.');
  if (!confirm('Diesen Mix als Basisplan übernehmen? Offene Tranchen im Aufbauplan werden neu auf die gewählten ETFs verteilt. Bereits abgehakte Käufe bleiben unverändert. Gehandelt wird weiterhin von Hand bei Saxo.')) return;
  for (const l of mix.lines) {
    const rec = G.asAppEtf(l.etf);
    const i = state.settings.etfs.findIndex(e => e.key === rec.key || e.isin === rec.isin);
    if (i >= 0) state.settings.etfs[i] = { ...state.settings.etfs[i], ...rec };
    else state.settings.etfs.push(rec);
  }
  state.settings.basisMix = G.toBasisMix(mix);
  if (mix.prefs && mix.prefs.chAnteil != null) state.settings.limits.chShare = mix.prefs.chAnteil;
  const sl = mix.sleeves;
  if (sl && state.settings.targets) {
    state.settings.targets.basis.target = sl.basis;
    state.settings.targets.gold.target = sl.goldSoll != null ? sl.goldSoll : sl.gold;
    state.settings.targets.liq.target = 30 - (state.settings.targets.gold.target || 0);
    state.settings.targets.ideen.target = sl.ideen;
  }
  if (mix.goldEtf) {
    const rec = G.asAppEtf(mix.goldEtf);
    rec.rolle = 'gold';
    const i = state.settings.etfs.findIndex(e => e.key === rec.key || e.isin === rec.isin || e.rolle === 'gold');
    if (i >= 0) state.settings.etfs[i] = { ...state.settings.etfs[i], ...rec, rolle: 'gold' };
    else state.settings.etfs.push(rec);
  }
  if (state.plan && state.plan.tranches) {
    const E = etfSet();
    for (const t of state.plan.tranches) {
      if (t.items.some(i => i.done)) continue;
      t.items = C.trancheItems(t, E, state.settings.limits.chShare, state.settings.parkIdeen, state.settings.basisMix).map(i => ({ ...i, id: uid(), done: false }));
    }
  }
  persist();
  toast('Basisplan übernommen. Nächster Schritt: Aufbauplan oder Käufe bei Saxo.');
  location.hash = '#aufbau';
}

// ---------- Aufbauplan ----------

function etfBadge(e) {
  if (!e) return '';
  return `<span class="etfmeta">${esc(e.isin)} · ${esc(e.ticker)} · SIX ${esc(e.whg)} · TER ${fmtNum(e.ter, 2)} % · Fonds ${e.groesse >= 1000 ? 'CHF ' + fmtNum(e.groesse / 1000, 1) + ' Mrd.' : 'CHF ' + fmtNum(e.groesse) + ' Mio.'} <span class="src">(${esc(e.quelle)})</span>${e.verifiziert ? '' : ' <span class="tag gelb">nicht verifiziert</span>'}${e.kriterienOk ? '' : ' <span class="tag rot">Kriterien nicht erfüllt</span>'}</span>`;
}
function planForm(p) {
  const d = p || { kapital: state.liquiditaet || '', monatlich: '', dauer: 12, rhythmus: 'monatlich', start: today() };
  return `<form id="planForm" class="card form">
    <h2>${p ? 'Plan anpassen' : 'Aufbauplan erstellen'}</h2>
    <div class="fgrid">
      <label>Vorhandenes Kapital (CHF)${numIn('kapital', d.kapital, 'required placeholder="z.B. 400\'000"')}<small>${p ? 'Aktuelle Liquidität laut App. Bereits Investiertes wird automatisch berücksichtigt.' : 'Cash, das investiert werden soll (inkl. Reserve).'}</small></label>
      <label>Laufende Einzahlung pro Monat (CHF)${numIn('monatlich', d.monatlich, 'placeholder="z.B. 2\'000"')}</label>
      <label>Staffelungsdauer (Monate)<select name="dauer">${[6, 12, 18, 24, 36].map(n => `<option ${+d.dauer === n ? 'selected' : ''}>${n}</option>`).join('')}${[6, 12, 18, 24, 36].includes(+d.dauer) ? '' : `<option selected>${d.dauer}</option>`}</select></label>
      <label>Rhythmus<select name="rhythmus"><option value="monatlich" ${d.rhythmus === 'monatlich' ? 'selected' : ''}>monatlich</option><option value="quartalsweise" ${d.rhythmus === 'quartalsweise' ? 'selected' : ''}>quartalsweise</option></select></label>
      <label>Erste Tranche am<input type="date" name="start" value="${esc(d.start)}" required></label>
    </div>
    <label class="check"><input type="checkbox" name="parkIdeen" ${state.settings.parkIdeen ? 'checked' : ''}> «Eigene Ideen» vorerst im Basisplan-ETF parken (empfohlen, bis in Etappe 2 Titel ausgewählt sind). Sonst: Themen-ETF als Platzhalter.</label>
    ${p ? '' : `<label class="check"><input type="checkbox" name="asLiq" checked> Kapital als Liquidität in der App erfassen</label>`}
    <div class="btns"><button class="btn primary" type="submit">${p ? 'Offene Tranchen neu berechnen' : 'Plan erstellen'}</button>${p ? '<button class="btn ghost" type="button" data-action="plan-form-close">Abbrechen</button>' : ''}</div>
  </form>`;
}
let showPlanForm = false;
function vAufbau() {
  const p = state.plan; const pi = planInfo(); const st = status();
  let h = '<h1>Aufbauplan / Erstinvestition</h1>';
  if (state.settings.basisMix && state.settings.basisMix.length) {
    h += `<div class="card note">Der <a href="#genius/mix">Portfolio-Genius-Mix</a> ist als Basisplan aktiv (${state.settings.basisMix.length} ETFs). Gold und geparkte Ideen bleiben eigene Linien.</div>`;
  } else {
    h += `<p class="muted">Den Kern des Basisplans kann der <a href="#genius">Fundament-Genius</a> aus deinen Präferenzen, dem Lagebild und den Langfrist-Annahmen vorschlagen.</p>`;
  }

  if (!p) {
    h += head('grau', 'Noch kein Aufbauplan. Gib dein Kapital ein, die App verteilt es in Tranchen auf Basisplan, Eigene Ideen und Gold. 25 % bleiben als Liquidität.', 'Gestaffelt investieren senkt das Risiko, alles kurz vor einem Einbruch zu kaufen.');
    h += planForm(null) + etfOverview();
    return h;
  }
  const T = state.settings.targets;
  const pct = pi.planned > 0 ? pi.done / pi.planned * 100 : 0;
  h += head(pi.active ? (pi.overdue ? 'gelb' : 'gruen') : 'gruen', pi.active ? `${fmtCHF(pi.done)} von ${fmtCHF(pi.planned)} investiert. ${pi.next ? `Nächste Tranche: Nr. ${pi.next.nr} am ${fmtDate(pi.next.datum)}${pi.overdue ? ' (fällig)' : ''}.` : ''}` : 'Der Aufbauplan ist abgeschlossen. Ab jetzt gelten Einzahlungen und Rebalancing.',
    `${p.tranches.length} Tranchen ${p.input.rhythmus}, über ${p.input.dauer} Monate. Liquidität ${T.liq.target} % bleibt als Cash.`);
  h += `<div class="card planhead">${D.ringSvg(pct, 112, 'umgesetzt')}<div class="grow"><div class="progress"><div style="width:${Math.min(100, pct).toFixed(1)}%"></div></div><p class="muted">${fmtPct(pct, 0)} des Plans umgesetzt · Ziel nach Plan: ${fmtCHF(p.endInvested)} investiert, ${fmtCHF(p.endWealth - p.endInvested)} Liquidität</p>
    <div class="btns"><button class="btn" data-action="plan-form">Plan anpassen</button><button class="btn ghost danger" data-action="plan-delete">Plan löschen</button></div></div></div>`;
  if (showPlanForm) h += planForm(p.input);

  // Markteinbruch
  const c = state.settings.crash; const dd = C.drawdown(c.high, c.current);
  if (c.enabled && pi.active) {
    const hit = dd != null && dd <= c.threshold;
    h += `<section class="card ${hit ? 'alert' : ''}"><h2>Markteinbruch-Regel</h2><p>Fallen die Weltaktien um ${-c.threshold} % oder mehr vom Höchststand, kannst du künftige Tranchen vorziehen. Die Liquidität bleibt dabei bei ${T.liq.target} %.</p>
    <form id="crashForm" class="fgrid"><label>Höchststand Weltaktien (Index oder Welt-ETF)${numIn('high', c.high)}</label><label>Aktueller Stand${numIn('current', c.current)}</label><div class="fbtn"><button class="btn" type="submit">Prüfen</button></div></form>
    <p>${dd == null ? '<span class="muted">Werte eingeben, um den Abstand zum Höchststand zu berechnen.</span>' : `Abstand zum Höchststand: <b>${fmtPct(dd)}</b> ${hit ? ampel('rot') + ' Schwelle erreicht.' : ampel('gruen') + ' Schwelle nicht erreicht.'}`}</p>
    ${hit ? '<div class="btns"><button class="btn primary" data-action="pull-next">Nächste Tranche auf heute vorziehen</button><button class="btn" data-action="pull-all">Alle offenen Tranchen auf heute</button></div>' : ''}</section>`;
  }
  // Tranchen
  h += '<h2 class="sec">Tranchen</h2>';
  for (const t of p.tranches) {
    const allDone = t.items.every(i => i.done);
    const due = !allDone && t.datum <= today();
    h += `<details class="card tranche ${allDone ? 'done' : ''}" ${pi.next && pi.next.nr === t.nr ? 'open' : ''}><summary><span class="tnr">${allDone ? '✓' : t.nr}</span><span class="tdate">${fmtDate(t.datum)}${t.vorgezogen ? ' <span class="tag">vorgezogen</span>' : ''}${due ? ' <span class="tag rot">fällig</span>' : ''}</span><span class="tamt">${fmtCHF(t.items.reduce((s, i) => s + i.chf, 0))}</span></summary>
      ${t.einzahlung > 0 ? `<label class="check einz"><input type="checkbox" data-action="einz" data-t="${t.nr}" ${t.einzahlungDone ? 'checked' : ''}> Einzahlung von ${fmtCHF(t.einzahlung)} auf das Saxo-Konto ist eingegangen (wird zur Liquidität addiert)</label>` : ''}
      <ul class="checklist">${t.items.map(i => itemRow(t, i)).join('')}</ul>
      ${fach(`<p class="mono">Investitionsbetrag dieser Tranche: ${fmtCHF(t.invest, 2)}<br>Basisplan ${fmtCHF(t.bausteine.basis)} · Eigene Ideen ${fmtCHF(t.bausteine.ideen)} · Gold ${fmtCHF(t.bausteine.gold)}<br>Kumuliert investiert nach dieser Tranche: ${fmtCHF(t.kumuliert)}</p>`, 'Berechnung')}
    </details>`;
  }
  h += fach(`<p><b>Berechnungsweg.</b> Ziel investiert nach Tranche k = (Investitionsquote ${fmtPct(p.investShare * 100, 0)}) × (Startvermögen × k/n + Einzahlungen bis dahin). Der Betrag einer Tranche ist die Differenz zum Ziel der Vortranche.</p>
    <p>Aufteilung auf die Bausteine nach der Regel «am stärksten untergewichtet zuerst»: Der Baustein mit dem tiefsten Verhältnis Ist ÷ Ziel wird zuerst aufgefüllt (Wasserstand-Verfahren). Ohne Bestand ergibt das ${T.basis.target}:${T.ideen.target}:${T.gold.target}.</p>
    <p>Im Basisplan wird der Schweiz-Anteil so gewählt, dass er ${state.settings.limits.chShare} % aller Aktien (Basisplan + Eigene Ideen) beträgt, der Rest geht in den Welt-ETF.</p>
    <p>Stückzahl ≈ abgerundet (CHF ÷ (Kurs × Wechselkurs)). Abhaken bucht die Position und reduziert die Liquidität um den effektiven Betrag (Stück × Kurs × Wechselkurs, ohne Courtage).</p>`);
  h += etfOverview();
  return h;
}
function itemRow(t, i) {
  const e = etfByKey(i.etfKey) || {};
  const r = rate(e.whg); const kurs = i.done ? i.appliedKurs : e.kurs;
  const st = i.done ? i.appliedStueck : (i.stueckOverride ?? C.approxStueck(i.chf, e.kurs, r));
  return `<li class="${i.done ? 'done' : ''}"><label class="tick"><input type="checkbox" data-action="tick" data-t="${t.nr}" data-i="${i.id}" ${i.done ? 'checked' : ''} aria-label="gekauft"></label>
    <div class="ib"><div class="it"><b>${esc(e.name || i.etfKey)}</b> <span class="tag b-${i.baustein}">${LABEL[i.baustein]}${i.geparkt ? ' · geparkt' : ''}${i.thema ? ' · ' + esc(i.thema) : ''}</span></div>${etfBadge(e)}
    <div class="irow"><span class="chf">${fmtCHF(i.chf)}</span>
      <label class="mini">Kurs ${esc(e.whg || '')}${numIn('kurs', kurs, `data-action="etf-kurs" data-k="${esc(i.etfKey)}" ${i.done ? 'disabled' : ''} placeholder="eingeben"`)}</label>
      <label class="mini">Stück${numIn('stueck', st, `data-action="item-stueck" data-t="${t.nr}" data-i="${i.id}" ${i.done ? 'disabled' : ''}`)}</label>
      ${!e.kurs && !i.done ? '<span class="muted small">Kurs eingeben für Stückzahl</span>' : ''}${!r && !i.done ? `<span class="tag gelb">Wechselkurs ${esc(e.whg)} fehlt</span>` : ''}</div></div></li>`;
}
function etfOverview() {
  const E = state.settings.etfs;
  return `<section class="card"><h2>ETF-Vorschläge <span class="tag">Vorschlag, editierbar</span></h2>
    <p class="muted">Diese Fonds dienen als Ausgangspunkt. Änderungen in <a href="#einstellungen">Einstellungen</a>. Keine Anlageberatung.</p>
    <ul class="etflist">${E.filter(e => e.rolle !== 'thema').map(e => `<li><b>${{ welt: 'Basisplan Welt', schweiz: 'Basisplan Schweiz', gold: 'Gold' }[e.rolle]}:</b> ${esc(e.name)}<br>${etfBadge(e)}<br><small class="muted">${esc(e.hinweis || '')}</small></li>`).join('')}</ul>
    ${fach(`<h4>Auswahlkriterien</h4><ul>${ETF_KRITERIEN.map(k => `<li>${esc(k)}</li>`).join('')}</ul><p class="muted">TER und Fondsgrösse gemäss justETF (abgerufen 06.12.2026). Spread und SIX-Handelsvolumen sind nicht verifiziert: vor dem Kauf in der Saxo-Handelsmaske prüfen (Geld-Brief-Spanne).</p>
    <h4>Themen-ETF (Platzhalter für «Eigene Ideen»)</h4><div class="tablewrap"><table><thead><tr><th>Thema</th><th>ETF</th><th>ISIN · Ticker</th><th class="r">TER</th><th class="r">Fonds</th><th>Status</th></tr></thead><tbody>${E.filter(e => e.rolle === 'thema').map(e => `<tr><td>${esc(e.thema)}</td><td>${esc(e.name)}</td><td>${esc(e.isin)} · ${esc(e.ticker)} (${esc(e.whg)})</td><td class="r">${fmtNum(e.ter, 2)} %</td><td class="r">CHF ${fmtNum(e.groesse)} Mio.</td><td>${e.kriterienOk ? (e.aktiv ? 'aktiv' : 'inaktiv') : '<span class="tag rot">Kriterien nicht erfüllt</span>'}<br><small>${esc(e.hinweis || '')}</small></td></tr>`).join('')}</tbody></table></div><p class="muted">Rüstung direkt: bewusst nicht. Quelle: justETF, abgerufen 06.12.2026.</p>`, 'Kriterien und Themen-ETF')}
  </section>`;
}
function etfSet() {
  const E = state.settings.etfs;
  return { welt: E.find(e => e.rolle === 'welt'), schweiz: E.find(e => e.rolle === 'schweiz'), gold: E.find(e => e.rolle === 'gold'), themen: E.filter(e => e.rolle === 'thema') };
}
function createPlan(form) {
  const f = new FormData(form);
  const input = { kapital: parseNum(f.get('kapital')) || 0, monatlich: parseNum(f.get('monatlich')) || 0, dauer: +f.get('dauer'), rhythmus: f.get('rhythmus'), start: f.get('start') || today() };
  if (!(input.kapital > 0) && !(input.monatlich > 0)) return toast('Bitte Kapital oder monatliche Einzahlung eingeben.');
  state.settings.parkIdeen = !!f.get('parkIdeen');
  const st = status();
  const existing = { basis: st.by.basis, ideen: st.by.ideen, gold: st.by.gold };
  const keep = state.plan ? state.plan.tranches.filter(t => t.items.some(i => i.done)).map(t => ({ ...t, items: t.items.filter(i => i.done) })) : [];
  if (!state.plan && f.get('asLiq')) state.liquiditaet = input.kapital;
  const res = C.buildPlan(input, state.settings.targets, existing);
  const E = etfSet();
  const nr0 = keep.length;
  const tranches = res.tranches.map(t => ({ ...t, nr: t.nr + nr0, einzahlungDone: false, items: C.trancheItems(t, E, state.settings.limits.chShare, state.settings.parkIdeen, state.settings.basisMix).map(i => ({ ...i, id: uid(), done: false })) }));
  const doneInvested = keep.reduce((s, t) => s + t.items.reduce((a, i) => a + (i.appliedCHF || 0), 0), 0);
  state.plan = { input, created: today(), investShare: res.investShare, endWealth: res.endWealth + 0, endInvested: res.endInvested, tranches: [...keep, ...tranches], doneBefore: doneInvested };
  showPlanForm = false;
  persist(); toast('Aufbauplan erstellt.');
}
function tickItem(tnr, iid, checked) {
  const before = D.snapshot(state, status(), planInfo());
  const t = state.plan.tranches.find(x => x.nr === +tnr); const i = t.items.find(x => x.id === iid);
  const e = etfByKey(i.etfKey);
  if (checked) {
    const r = rate(e.whg);
    const kurs = e.kurs; const stueck = i.stueckOverride ?? C.approxStueck(i.chf, kurs, r);
    if (!(kurs > 0) || !(stueck > 0) || !r) { toast('Bitte zuerst Kurs (und allenfalls Wechselkurs) eingeben.'); render(); return; }
    const pos = state.positions.find(p => p.isin === e.isin && p.baustein === i.baustein && !!p.geparkt === !!i.geparkt);
    if (pos) { const cost = pos.stueck * (pos.einstand ?? pos.kurs) + stueck * kurs; pos.stueck += stueck; pos.einstand = cost / pos.stueck; pos.kurs = kurs; pos.kursDatum = today(); i.posId = pos.id; }
    else { const np = { id: uid(), titel: e.name, isin: e.isin, ticker: e.ticker, baustein: i.baustein, thema: i.geparkt ? 'Geparkt (Welt-ETF)' : (i.thema || ''), typ: 'etf', kategorie: '', schweiz: !!e.schweiz, waehrung: e.whg, stueck, einstand: kurs, kurs, kursDatum: today(), geparkt: !!i.geparkt }; state.positions.push(np); i.posId = np.id; }
    i.done = true; i.appliedStueck = stueck; i.appliedKurs = kurs; i.appliedCHF = stueck * kurs * r; i.doneDate = today();
    state.liquiditaet = Math.max(0, (state.liquiditaet || 0) - i.appliedCHF);
    toast(`Gebucht: ${stueck} × ${e.ticker}, Liquidität −${fmtCHF(i.appliedCHF)}`);
    celebrateTick(iid, before);
    return;
  } else {
    const pos = state.positions.find(p => p.id === i.posId);
    if (pos) { const cost = pos.stueck * (pos.einstand ?? pos.kurs) - i.appliedStueck * i.appliedKurs; pos.stueck -= i.appliedStueck; if (pos.stueck <= 1e-9) state.positions = state.positions.filter(p => p !== pos); else pos.einstand = cost / pos.stueck; }
    state.liquiditaet = (state.liquiditaet || 0) + (i.appliedCHF || 0);
    i.done = false; delete i.appliedStueck; delete i.appliedKurs; delete i.appliedCHF; delete i.posId;
  }
  persist();
}
let tickTimer;
function celebrateTick(iid, before) {
  save(state);
  const li = document.querySelector(`input[data-i="${iid}"]`)?.closest('li');
  if (li) li.classList.add('done', 'just-done');
  clearTimeout(tickTimer);
  const wait = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520;
  tickTimer = setTimeout(() => {
    const ms = D.collectMilestones(state, status(), planInfo(), before);
    if (ms.length) D.queueMilestones(ms, id => { state.milestones[id] = today(); save(state); });
    render();
  }, wait);
}

// ---------- Portfolio ----------
function bars(st) {
  const T = state.settings.targets;
  return `<div class="bars">${C.BAUSTEINE.map(b => { const t = T[b]; const p = st.pct[b]; const max = 100; const ok = st.inBand[b];
    return `<div class="bar"><div class="bl"><span>${LABEL[b]}</span><span><b>${fmtPct(p)}</b> <span class="muted">Ziel ${t.target} %</span></span></div>
    <div class="track" title="Bandbreite ${t.min}–${t.max} %"><div class="band" style="left:${t.min / max * 100}%;width:${(t.max - t.min) / max * 100}%"></div><div class="tgt" style="left:${t.target / max * 100}%"></div><div class="fill ${ok ? 'ok' : 'off'} b-${b}" style="width:${Math.min(100, p) / max * 100}%"></div></div>
    <div class="muted small">${fmtCHF(st.by[b])} · Band ${t.min}–${t.max} %</div></div>`; }).join('')}</div>`;
}
function vPortfolio() {
  const st = status(); const pi = planInfo();
  const aA = C.ampelAufteilung(st, pi?.active);
  let h = '<h1>Portfolio</h1>';
  const out = C.BAUSTEINE.filter(b => !st.inBand[b]);
  h += head(aA, st.total > 0 ? (pi?.active ? `Aufbau läuft: ${fmtCHF(st.total - st.by.liq)} investiert, ${fmtCHF(st.by.liq)} Liquidität.` : out.length ? `${out.map(b => LABEL[b]).join(', ')} ${out.length > 1 ? 'liegen' : 'liegt'} ausserhalb der Bandbreite.` : 'Ist und Soll passen zusammen: alle Bausteine liegen in ihrer Bandbreite.') : 'Noch keine Positionen erfasst.', st.total > 0 ? `Gesamtvermögen ${fmtCHF(st.total)}` : '');
  h += `<section class="card"><h2>Ist gegen Soll</h2>${bars(st)}</section>`;
  h += `<section class="card"><h2>Liquidität</h2><form id="liqForm" class="inline"><label>Cash in CHF${numIn('liq', state.liquiditaet ? Math.round(state.liquiditaet * 100) / 100 : '', 'placeholder="0"')}</label><button class="btn" type="submit">Speichern</button></form><p class="muted small">Kontostand bei Saxo in CHF. Fremdwährungs-Cash bitte umgerechnet eintragen.</p></section>`;
  h += `<section class="card"><div class="sechead"><h2>Positionen (${state.positions.length})</h2><div class="btns"><button class="btn primary" data-action="pos-new">+ Position</button><button class="btn" data-action="csv-open">CSV importieren</button></div></div>`;
  if (!state.positions.length) h += `<p class="muted">Noch keine Positionen. Erfasse sie von Hand, importiere einen Saxo-Export als CSV oder hake im <a href="#aufbau">Aufbauplan</a> gekaufte Tranchen ab.</p>`;
  else h += `<div class="tablewrap"><table class="pos"><thead><tr><th>Titel</th><th>Baustein</th><th class="r">Stück</th><th class="r">Kurs</th><th class="r">Wert CHF</th><th class="r">Anteil</th><th class="r">G/V</th><th></th></tr></thead><tbody>${st.positions.map(p => `<tr>
      <td><b>${esc(p.titel)}</b><br><span class="muted small">${esc([p.isin, p.ticker].filter(Boolean).join(' · '))}${p.schweiz ? ' · 🇨🇭' : ''}${p.typ === 'aktie' && p.kategorie ? ' · ' + (p.kategorie === 'kern' ? 'Kernposition' : 'Wette') : ''}${p.thema ? ' · ' + esc(p.thema) : ''}</span></td>
      <td><span class="tag b-${p.baustein}">${LABEL[p.baustein]}</span></td>
      <td class="r">${fmtNum(p.stueck, p.stueck % 1 ? 3 : 0)}</td>
      <td class="r"><input class="kursin" inputmode="decimal" data-action="pos-kurs" data-id="${p.id}" value="${p.kurs ?? ''}" aria-label="Kurs ${esc(p.titel)}"> <span class="muted small">${esc(p.waehrung)}</span>${p.kursDatum ? `<br><span class="muted small">${fmtDate(p.kursDatum)}</span>` : ''}</td>
      <td class="r">${p.wert == null ? '<span class="tag gelb">fehlt</span>' : fmtCHF(p.wert)}</td>
      <td class="r">${fmtPct(p.anteil)}</td>
      <td class="r ${p.gv > 0 ? 'pos-g' : p.gv < 0 ? 'neg' : ''}">${p.gv == null ? '–' : (p.gv > 0 ? '+' : '') + fmtCHF(p.gv)}</td>
      <td class="r nowrap"><button class="icon" data-action="pos-edit" data-id="${p.id}" aria-label="Bearbeiten">✎</button><button class="icon" data-action="pos-del" data-id="${p.id}" aria-label="Löschen">🗑</button></td></tr>`).join('')}</tbody></table></div>`;
  h += '</section>';
  // Schweiz & Währungen
  const L = state.settings.limits;
  h += `<section class="grid2"><div class="card"><h2>Schweiz-Anteil an Aktien</h2><p class="big">${st.chShare == null ? '–' : fmtPct(st.chShare)}</p><p class="muted">Ziel ${L.chShare} %, taktisch bis ${L.chMax} %. Gezählt werden Positionen mit «Land Schweiz». Welt-ETF zählen als Ausland (enthalten selbst ca. 2–3 % Schweiz).</p></div>
    <div class="card"><h2>Währungen</h2>${Object.keys(st.ccy).length && st.total > 0 ? `<ul class="plain">${Object.entries(st.ccy).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><b>${k}</b> ${fmtCHF(v)} <span class="muted">(${fmtPct(v / st.total * 100)})</span></li>`).join('')}</ul>` : '<p class="muted">–</p>'}<p class="muted small">Handelswährung der Positionen; ein Welt-ETF in CHF bleibt wirtschaftlich in Fremdwährung investiert.</p></div></section>`;
  h += fxCard();
  h += fach(fachTable(st) + `<h4>Limiten</h4>${limitsTable(st)}`);
  return h;
}
function limitsTable(st) {
  if (!st.limits.length) return '<p class="muted">Keine Einzeltitel oder Themen erfasst.</p>';
  return `<div class="tablewrap"><table><thead><tr><th>Regel</th><th class="r">Ist</th><th class="r">Max.</th><th class="r">Über Limite</th></tr></thead><tbody>${st.limits.map(l => `<tr><td>${ampel(l.level)} ${{ kern: 'Kernposition', wette: 'Wette', wetten: 'Wetten total', thema: 'Thema', schweiz: '' }[l.typ]} ${esc(l.name)}</td><td class="r">${fmtPct(l.ist)}</td><td class="r">${l.typ === 'schweiz' ? `${l.min}–${l.max} % (Ziel ${l.ziel} %)` : l.max + ' %'}</td><td class="r">${l.excessCHF > 0 ? fmtCHF(l.excessCHF) : '–'}</td></tr>`).join('')}</tbody></table></div><p class="muted small">Gelb ab 90 % der Limite. Kernposition max. ${state.settings.limits.kernMax} %, Wette max. ${state.settings.limits.wetteMax} % je Titel und ${state.settings.limits.wettenTotal} % total, Thema max. ${state.settings.limits.themaMax} %, jeweils vom Gesamtvermögen.</p>`;
}
function fxCard() {
  const needed = [...new Set([...state.positions.map(p => (p.waehrung || 'CHF').toUpperCase()), ...state.settings.etfs.map(e => e.whg)].filter(c => c && c !== 'CHF'))];
  return `<section class="card"><div class="sechead"><h2>Wechselkurse</h2><button class="btn" data-action="fx-refresh">Aktualisieren</button></div>
    <form id="fxForm" class="fgrid">${needed.map(c => `<label>1 ${c} in CHF${numIn('fx_' + c, state.fx.rates[c] ? +state.fx.rates[c].toFixed(5) : '', 'placeholder="z.B. 0.85"')}</label>`).join('')}<div class="fbtn"><button class="btn ghost" type="submit">Manuell speichern</button></div></form>
    <p class="muted small">${state.fx.date ? `Stand ${fmtDate(state.fx.date)} · Quelle: ${esc(state.fx.quelle || 'manuell')}` : 'Noch keine Wechselkurse.'} Automatisch von frankfurter.dev (Referenzkurse von Zentralbanken, kostenlos, ohne Konto).</p></section>`;
}
async function fxRefresh(silent) {
  const ccys = [...new Set(['USD', 'EUR', 'GBP', ...state.positions.map(p => (p.waehrung || '').toUpperCase()), ...state.settings.etfs.map(e => e.whg)].filter(c => c && c !== 'CHF'))];
  try {
    const r = await fetch(`https://api.frankfurter.dev/v2/rates?base=CHF&quotes=${ccys.join(',')}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    let latest = null;
    for (const x of data) { state.fx.rates[x.quote] = 1 / x.rate; if (!latest || x.date > latest) latest = x.date; }
    state.fx.date = latest && latest < today() ? latest : today(); state.fx.quelle = 'frankfurter.dev';
    persist(); if (!silent) toast('Wechselkurse aktualisiert.');
  } catch (e) { if (!silent) toast('Wechselkurse konnten nicht geladen werden (offline?). Bitte manuell eintragen.'); }
}

// Positionsformular
function posDialog(p) {
  const n = !p; p = p || { baustein: 'basis', typ: 'etf', waehrung: 'CHF', schweiz: false, kategorie: '' };
  const opt = (v, cur, l) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  openDialog(`<form id="posForm" class="form"><h2>${n ? 'Position erfassen' : 'Position bearbeiten'}</h2><input type="hidden" name="id" value="${esc(p.id || '')}">
    <div class="fgrid">
      <label class="wide">Titel<input name="titel" required value="${esc(p.titel || '')}" placeholder="z.B. iShares Core SPI"></label>
      <label>ISIN<input name="isin" value="${esc(p.isin || '')}" autocapitalize="characters"></label>
      <label>Ticker<input name="ticker" value="${esc(p.ticker || '')}" autocapitalize="characters"></label>
      <label>Baustein<select name="baustein">${opt('basis', p.baustein, 'Basisplan')}${opt('ideen', p.baustein, 'Eigene Ideen')}${opt('gold', p.baustein, 'Gold')}</select></label>
      <label>Art<select name="typ">${opt('etf', p.typ, 'ETF / Fonds')}${opt('aktie', p.typ, 'Einzeltitel (Aktie)')}</select></label>
      <label>Kategorie (Einzeltitel)<select name="kategorie">${opt('', p.kategorie, '–')}${opt('kern', p.kategorie, 'Kernposition (max. 3 %)')}${opt('wette', p.kategorie, 'Wette (max. 1 %)')}</select></label>
      <label>Thema (optional)<input name="thema" value="${esc(p.thema || '')}" list="themenlist"></label>
      <label>Währung<input name="waehrung" value="${esc(p.waehrung || 'CHF')}" maxlength="3" autocapitalize="characters"></label>
      <label class="check"><input type="checkbox" name="schweiz" ${p.schweiz ? 'checked' : ''}> Land Schweiz</label>
      <label>Stückzahl${numIn('stueck', p.stueck, 'required')}</label>
      <label>Einstandspreis${numIn('einstand', p.einstand)}</label>
      <label>Aktueller Kurs${numIn('kurs', p.kurs)}</label>
      <label>Kaufdatum<input type="date" name="kaufdatum" value="${esc(p.kaufdatum || '')}"></label>
      <label class="check"><input type="checkbox" name="kursManuell" ${p.kursManuell ? 'checked' : ''}> Kurs manuell festgehalten (nicht aus der Kursdatei überschreiben)</label>
    </div>
    <datalist id="themenlist">${['Energie', 'Gesundheit', 'Quantencomputing', 'Nahrung', 'Wasser', 'Robotik, Drohnen, humanoide Roboter', 'Solide Titel (Qualitätsaktien)'].map(t => `<option value="${t}">`).join('')}</datalist>
    <p class="muted small">Preise in der Handelswährung. Kategorie gilt nur für Einzeltitel.</p>
    <div class="btns"><button class="btn primary" type="submit">Speichern</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`);
}
function savePos(form) {
  const f = new FormData(form);
  const p = { id: f.get('id') || uid(), titel: f.get('titel').trim(), isin: f.get('isin').trim().toUpperCase(), ticker: f.get('ticker').trim().toUpperCase(), baustein: f.get('baustein'), typ: f.get('typ'), kategorie: f.get('typ') === 'aktie' ? f.get('kategorie') : '', thema: f.get('thema').trim(), waehrung: (f.get('waehrung').trim() || 'CHF').toUpperCase(), schweiz: !!f.get('schweiz'), stueck: parseNum(f.get('stueck')), einstand: parseNum(f.get('einstand')), kurs: parseNum(f.get('kurs')), kaufdatum: (f.get('kaufdatum') || '').trim() || null, kursManuell: !!f.get('kursManuell') };
  if (!(p.stueck > 0)) return toast('Bitte eine gültige Stückzahl eingeben.');
  const old = state.positions.find(x => x.id === p.id);
  p.kursDatum = old && old.kurs === p.kurs ? old.kursDatum : (p.kurs != null ? today() : null);
  if (old) Object.assign(old, p); else state.positions.push(p);
  closeDialog(); persist();
  if (p.typ === 'aktie' && lookCatalog) {
    const lt = A.lookThroughPortfolio(status().positions, state.fx, lookCatalog);
    const hit = A.alreadyInEtfs(p.titel, lt).concat(A.alreadyInEtfs(p.ticker, lt))[0];
    if (hit && hit.pct > 0.3) toast(`Hinweis Durchblick: ${hit.name} steckt über ETFs bereits zu rund ${C.fmtPct(hit.pct)} im Depot (Index-Näherung).`);
  }
}

// CSV-Import
let csvData = null;
function csvDialog() {
  openDialog(`<div class="form"><h2>CSV importieren</h2><p class="muted">Positionsliste als CSV (z.B. Export aus SaxoTraderGO: Positionen → Export). Spalten werden danach zugeordnet.</p>
    <label>Datei<input type="file" id="csvFile" accept=".csv,text/csv,.txt"></label><div id="csvMap"></div>
    <div class="btns"><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></div>`);
  $('#csvFile').addEventListener('change', async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const text = await file.text(); csvData = parseCSV(text);
    if (!csvData.headers.length) return toast('Datei ist leer.');
    renderCsvMap(guessMapping(csvData.headers));
  });
}
function renderCsvMap(map) {
  const H = csvData.headers;
  const sel = (k) => `<select name="m_${k}"><option value="-1">– nicht vorhanden –</option>${H.map((h, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select>`;
  $('#csvMap').innerHTML = `<form id="csvForm"><p><b>${csvData.rows.length} Zeilen</b> erkannt (Trennzeichen «${csvData.delim === '\t' ? 'Tab' : csvData.delim}»).</p>
    <div class="fgrid">${FIELDS.map(f => `<label>${f.label}${sel(f.key)}</label>`).join('')}
    <label>Baustein für alle<select name="baustein"><option value="basis">Basisplan</option><option value="ideen">Eigene Ideen</option><option value="gold">Gold</option></select></label>
    <label>Art<select name="typ"><option value="etf">ETF / Fonds</option><option value="aktie">Einzeltitel</option></select></label>
    <label class="check"><input type="checkbox" name="schweizISIN" checked> ISIN beginnt mit CH → Land Schweiz</label>
    <label class="check"><input type="checkbox" name="replace"> Bestehende Positionen ersetzen</label></div>
    <div class="tablewrap"><table><thead><tr>${H.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${csvData.rows.slice(0, 4).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="muted small">Baustein, Kategorie und Thema kannst du danach pro Position anpassen.</p>
    <div class="btns"><button class="btn primary" type="submit">Importieren</button></div></form>`;
}
function importCsv(form) {
  const f = new FormData(form); const m = {};
  for (const x of FIELDS) m[x.key] = +f.get('m_' + x.key);
  if (m.titel < 0 && m.isin < 0 && m.ticker < 0) return toast('Bitte mindestens Titel, ISIN oder Ticker zuordnen.');
  if (m.stueck < 0) return toast('Bitte die Spalte Stückzahl zuordnen.');
  const g = (r, k) => m[k] >= 0 ? (r[m[k]] ?? '').trim() : '';
  const list = [];
  for (const r of csvData.rows) {
    const stueck = parseNum(g(r, 'stueck')); if (!(stueck > 0)) continue;
    const isin = g(r, 'isin').toUpperCase();
    list.push({ id: uid(), titel: g(r, 'titel') || isin || g(r, 'ticker'), isin, ticker: g(r, 'ticker').toUpperCase(), baustein: f.get('baustein'), typ: f.get('typ'), kategorie: '', thema: g(r, 'thema'), waehrung: (g(r, 'waehrung') || 'CHF').toUpperCase().slice(0, 3), schweiz: !!f.get('schweizISIN') && isin.startsWith('CH'), stueck, einstand: parseNum(g(r, 'einstand')), kurs: parseNum(g(r, 'kurs')), kursDatum: parseNum(g(r, 'kurs')) != null ? today() : null });
  }
  if (!list.length) return toast('Keine Zeilen mit gültiger Stückzahl gefunden.');
  state.positions = f.get('replace') ? list : [...state.positions, ...list];
  closeDialog(); persist(); toast(`${list.length} Positionen importiert.`);
}

// ---------- Rebalancing ----------
let rb = { mode: 'einzahlung', betrag: '', checks: {} };
function computeRebal() {
  const st = status(); const T = state.settings.targets;
  const lim = C.limitOrders(st, state.fx);
  const by = { ...st.by };
  for (const o of lim) { by[o.baustein] += o.chf; by.liq -= o.chf; }
  const dep = parseNum(rb.betrag) || 0;
  const res = C.rebalanceBausteine(by, T, rb.mode, dep);
  const E = etfSet(); const asRef = e => e && { name: e.name, isin: e.isin, ticker: e.ticker, waehrung: e.whg, kurs: e.kurs, schweiz: e.schweiz };
  const defaults = {};
  if (res.flows.basis > 0) {
    const eqAfter = res.after.basis + res.after.ideen;
    const chNeed = Math.max(0, Math.min(res.flows.basis, state.settings.limits.chShare / 100 * eqAfter - st.chVal));
    defaults.basis = [{ etf: asRef(E.welt), weight: res.flows.basis - chNeed }, { etf: asRef(E.schweiz), weight: chNeed }].filter(x => x.weight > 0.5);
  }
  const ideenPos = st.positions.filter(p => p.baustein === 'ideen' && !p.geparkt && p.wert > 0);
  let parked = false;
  if (res.flows.ideen > 0 && !ideenPos.length) {
    const th = E.themen.filter(t => t.aktiv && t.kriterienOk);
    if (state.settings.parkIdeen || !th.length) { defaults.ideen = [{ etf: asRef(E.welt), weight: 1 }]; parked = true; }
    else defaults.ideen = th.map(t => ({ etf: asRef(t), weight: 1 }));
  }
  if (res.flows.gold > 0 && !st.positions.some(p => p.baustein === 'gold' && p.wert > 0)) defaults.gold = [{ etf: asRef(E.gold), weight: 1 }];
  const orders = C.toOrders(res.flows, st, state.fx, defaults).map(o => (o.baustein === 'ideen' && parked && o.chf > 0 ? { ...o, grund: 'Geparkt im Welt-ETF, bis Ideen ausgewählt sind' } : o));
  const all = [...lim, ...orders.filter(o => o.chf < 0), ...orders.filter(o => o.chf > 0)];
  return { st, res, all, lim, dep };
}
function vRebal() {
  const pi = planInfo(); const st0 = status();
  let h = '<h1>Rebalancing</h1>';
  if (!(st0.total > 0) && !(parseNum(rb.betrag) > 0)) return h + head('grau', 'Noch nichts zum Ausgleichen. Erfasse zuerst Positionen oder starte den Aufbauplan.') + `<div class="card btns"><a class="btn primary" href="#aufbau">Zum Aufbauplan</a><a class="btn" href="#portfolio">Positionen erfassen</a></div>`;
  const { res, all } = computeRebal();
  const buys = all.filter(o => o.chf > 0), sells = all.filter(o => o.chf < 0);
  const sentence = all.length ? `${sells.length ? `${sells.length} Verkauf/Kürzung${sells.length > 1 ? 'en' : ''} und ` : ''}${buys.length} Kauf${buys.length !== 1 ? 'e' : ''}: ${rb.mode === 'einzahlung' ? 'so fliesst die Einzahlung in die untergewichteten Bausteine.' : 'so kommt das Portfolio zurück in die Bandbreiten.'}` : rb.mode === 'einzahlung' && !(parseNum(rb.betrag) > 0) ? 'Gib den Betrag der neuen Einzahlung ein.' : 'Kein Handlungsbedarf: alles liegt in den Bandbreiten und innerhalb der Limiten.';
  const noAmt = rb.mode === 'einzahlung' && !(parseNum(rb.betrag) > 0) && !all.length;
  const due = A.nextRebalanceDate(state.lastRebalance, 6, today());
  const dueTxt = state.lastRebalance
    ? `Letztes Rebalancing: ${fmtDate(state.lastRebalance)}. Nächster Termin (6 Monate): ${fmtDate(due.due)}${due.overdue ? ' — fällig' : ''}.`
    : `Noch kein Datum hinterlegt. Typisch zweimal jährlich (z. B. 30.06. und 31.12.). Nächster Kalendertermin: ${fmtDate(due.due)}.`;
  h += head(noAmt ? 'grau' : all.length ? (sells.some(o => o.aktion === 'Kürzen') ? 'rot' : 'gelb') : 'gruen', sentence, 'Gehandelt wird von Hand bei Saxo. Die Liste ist ein Vorschlag. ' + dueTxt);
  if (pi?.active) h += `<div class="card note">Der <a href="#aufbau">Aufbauplan</a> läuft noch. Für die Erstinvestition dort die Tranchen abarbeiten; hier nur für zusätzliche Einzahlungen oder Limiten.</div>`;
  h += `<section class="card"><div class="seg" role="tablist"><button class="${rb.mode === 'einzahlung' ? 'on' : ''}" data-action="rb-mode" data-m="einzahlung">Neue Einzahlung</button><button class="${rb.mode === 'ordentlich' ? 'on' : ''}" data-action="rb-mode" data-m="ordentlich">Ordentliches Rebalancing</button></div>
    <form id="rbForm" class="inline"><label>${rb.mode === 'einzahlung' ? 'Betrag der Einzahlung (CHF)' : 'Zusätzliches neues Geld (optional, CHF)'}${numIn('betrag', rb.betrag, 'placeholder="z.B. 10\'000"')}</label><button class="btn primary" type="submit">Berechnen</button></form>
    <p class="muted small">${rb.mode === 'einzahlung' ? 'Die Einzahlung geht zuerst in den am stärksten untergewichteten Baustein (auch Liquidität). Keine Verkäufe.' : 'Zweimal pro Jahr: Bausteine ausserhalb der Bandbreite zurück auf Ziel, zuerst mit vorhandener Liquidität und neuem Geld, Verkäufe nur wenn nötig.'} Limiten-Verletzungen werden immer gekürzt.</p></section>`;
  if (all.length) {
    h += `<section class="card"><div class="sechead"><h2>Checkliste für Saxo</h2><button class="btn" data-action="rb-copy">Liste kopieren</button></div><ul class="checklist">${all.map((o, k) => { const key = `${o.aktion}|${o.isin || o.titel}|${Math.round(o.chf)}`; return `<li class="${rb.checks[key] ? 'done' : ''}"><label class="tick"><input type="checkbox" data-action="rb-check" data-key="${esc(key)}" ${rb.checks[key] ? 'checked' : ''}></label><div class="ib"><div class="it"><span class="tag ${o.chf < 0 ? 'rot' : 'gruen'}">${o.aktion}</span> <b>${esc(o.titel)}</b> <span class="tag b-${o.baustein}">${LABEL[o.baustein]}</span></div><span class="etfmeta">${esc([o.isin, o.ticker].filter(Boolean).join(' · '))}${o.grund ? ' · ' + esc(o.grund) : ''}</span><div class="irow"><span class="chf">${fmtCHF(Math.abs(o.chf))}</span><span>${o.stueck != null ? `≈ <b>${fmtNum(Math.abs(o.stueck))}</b> Stück à ${fmtNum(o.kurs, 2)} ${esc(o.waehrung)}` : '<span class="tag gelb">Kurs fehlt für Stückzahl</span>'}</span></div></div></li>`; }).join('')}</ul>
      <p class="muted small">Nach dem Handel: Positionen im Portfolio nachtragen (Stückzahl, Kurs) und Liquidität anpassen. Einzahlungen zuerst nutzen — das spart Verkaufskosten und schont die Haltedauer (KS 36).</p></section>`;
    const costs = A.costOfOrders(all, costAssumptions || G.defaultCostAssumptions(fundamentData));
    const shortHold = sells.filter(o => {
      const pos = (state.positions || []).find(x => (x.isin && x.isin === o.isin) || x.titel === o.titel);
      return pos && pos.kaufdatum && A.daysBetween(pos.kaufdatum, today()) < 182;
    });
    h += `<section class="card"><h2>Kosten- und Steuerhinweis (Schätzung)</h2>
      <p>Geschätzte Handelskosten für diesen Vorschlag (Kommission Classic, Umsatzabgabe, FX, angenommener Spread): <b>${fmtCHF(costs.total, 0)}</b>. ${esc(costs.hinweis)}</p>
      ${shortHold.length ? `<p class="warn">Verkauf von Positionen mit Haltedauer unter 6 Monaten: ${shortHold.map(o => esc(o.titel)).join(', ')}. Das berührt das Vorprüfungskriterium der Haltedauer im <a href="#analyse/kosten">Kreisschreiben 36</a>.</p>` : ''}
      <form id="rebalDateForm" class="inline"><label>Letztes Rebalancing<input type="date" name="lastRebalance" value="${esc(state.lastRebalance || '')}"></label><button class="btn" type="submit">Datum speichern</button></form>
    </section>`;
  }
  const st = status();
  h += fach(`<h4>Berechnungsweg</h4><ol>${(res.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="tablewrap"><table><thead><tr><th>Baustein</th><th class="r">Vorher</th><th class="r">Fluss</th><th class="r">Nachher</th><th class="r">Nachher %</th><th class="r">Band</th></tr></thead><tbody>${C.BAUSTEINE.map(b => `<tr><td>${LABEL[b]}</td><td class="r">${fmtCHF(st.by[b])}</td><td class="r">${fmtCHF(res.after[b] - st.by[b])}</td><td class="r">${fmtCHF(res.after[b])}</td><td class="r">${fmtPct(res.V > 0 ? res.after[b] / res.V * 100 : 0)}</td><td class="r">${state.settings.targets[b].min}–${state.settings.targets[b].max} %</td></tr>`).join('')}</tbody></table></div>
    <p class="muted small">«Am stärksten untergewichtet» = tiefstes Verhältnis Ist ÷ Ziel. Innerhalb eines Bausteins wird proportional zu den bestehenden Positionen gekauft/verkauft; ohne Bestand werden die ETF-Vorschläge verwendet (Schweiz-Anteil ${state.settings.limits.chShare} % der Aktien). Stückzahlen bei Käufen abgerundet, ohne Courtage und Spread.</p>`);
  return h;
}
function rbText() {
  const { all } = computeRebal();
  return 'Saxo-Checkliste ' + fmtDate(today()) + '\n' + all.map(o => `- ${o.aktion} ${o.titel}${o.isin ? ' (' + o.isin + ')' : ''}: ${fmtCHF(Math.abs(o.chf))}${o.stueck != null ? ', ca. ' + Math.abs(o.stueck) + ' Stück' : ''}`).join('\n');
}

// ---------- Einstellungen ----------
function vSettings() {
  const S = state.settings, T = S.targets, L = S.limits;
  const sum = C.BAUSTEINE.reduce((s, b) => s + T[b].target, 0);
  let h = '<h1>Einstellungen</h1>';
  h += `<form id="setForm" class="card form"><h2>Ziele und Bandbreiten</h2><div class="tablewrap"><table class="edit"><thead><tr><th>Baustein</th><th>Ziel %</th><th>Min %</th><th>Max %</th></tr></thead><tbody>${C.BAUSTEINE.map(b => `<tr><td>${LABEL[b]}</td>${['target', 'min', 'max'].map(k => `<td>${numIn(`t_${b}_${k}`, T[b][k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="${sum === 100 ? 'muted' : 'warn'} small">Summe der Ziele: ${sum} %${sum === 100 ? '' : ' – muss 100 % ergeben'}</p>
    <h2>Leitplanken</h2><div class="fgrid">
      ${[['chShare', 'Schweiz-Anteil an Aktien, Ziel %'], ['chMin', 'Schweiz-Anteil, Untergrenze gelb %'], ['chMax', 'Schweiz-Anteil, taktisch max. %'], ['kernMax', 'Kernposition max. % Gesamtvermögen'], ['wetteMax', 'Wette max. % je Titel'], ['wettenTotal', 'Wetten total max. %'], ['themaMax', 'Thema max. %'], ['stressEquity', 'Stresstest Aktien %'], ['stressGold', 'Stresstest Gold %'], ['lossTolerance', 'Tragbarer Verlust %']].map(([k, l]) => `<label>${l}${numIn('l_' + k, L[k])}</label>`).join('')}
    </div>
    <h2>Darstellung und Ziel</h2>
    <div class="fgrid"><label>Zielvermögen (CHF)${numIn('vermoegenZiel', S.vermoegenZiel || 500000)}</label>
    <label>Darstellung<select name="theme">${['system','light','dark'].map(t => `<option value="${t}" ${D.themePref()===t?'selected':''}>${{system:'System (automatisch)',light:'Hell',dark:'Dunkel'}[t]}</option>`).join('')}</select></label></div>
    <h2>Aufbau</h2><label class="check"><input type="checkbox" name="parkIdeen" ${S.parkIdeen ? 'checked' : ''}> «Eigene Ideen» im Basisplan-ETF parken, bis Ideen ausgewählt sind</label>
    <label class="check"><input type="checkbox" name="crashOn" ${S.crash.enabled ? 'checked' : ''}> Markteinbruch-Regel aktiv</label>
    <div class="fgrid"><label>Schwelle Markteinbruch %${numIn('crashTh', S.crash.threshold)}</label></div>
    <div class="btns"><button class="btn primary" type="submit">Speichern</button><button class="btn ghost" type="button" data-action="set-reset">Standardwerte</button></div></form>`;
  h += `<form id="etfForm" class="card form"><h2>ETF-Vorschläge <span class="tag">Vorschlag, editierbar</span></h2><ul class="muted small">${ETF_KRITERIEN.map(k => `<li>${esc(k)}</li>`).join('')}</ul>
    ${S.etfs.map((e, i) => `<fieldset class="etf"><legend>${e.rolle === 'thema' ? 'Thema: ' + esc(e.thema) : { welt: 'Basisplan Welt', schweiz: 'Basisplan Schweiz', gold: 'Gold' }[e.rolle]}${e.kriterienOk ? '' : ' <span class="tag rot">Kriterien nicht erfüllt</span>'}${e.verifiziert ? '' : ' <span class="tag gelb">nicht verifiziert</span>'}</legend><div class="fgrid">
      <label class="wide">Name<input name="e${i}_name" value="${esc(e.name)}"></label><label>ISIN<input name="e${i}_isin" value="${esc(e.isin)}"></label><label>Ticker<input name="e${i}_ticker" value="${esc(e.ticker)}"></label><label>Handelswährung<input name="e${i}_whg" value="${esc(e.whg)}" maxlength="3"></label><label>TER %${numIn(`e${i}_ter`, e.ter)}</label><label>Fondsgrösse Mio. CHF${numIn(`e${i}_groesse`, e.groesse)}</label><label>Aktueller Kurs${numIn(`e${i}_kurs`, e.kurs)}</label>
      ${e.rolle === 'thema' ? `<label class="check"><input type="checkbox" name="e${i}_aktiv" ${e.aktiv ? 'checked' : ''}> aktiv als Platzhalter</label>` : ''}</div><p class="muted small">${esc(e.hinweis || '')} · Quelle: ${esc(e.quelle)}</p></fieldset>`).join('')}
    <p class="muted small">Geänderte Werte gelten als «nicht verifiziert», bis du sie selbst geprüft hast. Spread und Handelsvolumen an der SIX sind nicht verifiziert.</p>
    <div class="btns"><button class="btn primary" type="submit">ETF speichern</button><button class="btn ghost" type="button" data-action="etf-reset">Vorschläge zurücksetzen</button></div></form>`;
  h += `<section class="card"><h2>Lagebild-JSON</h2><p class="muted">Monatliches Lagebild laden (Schema mit <code>tilts</code>, <code>markt</code>, <code>indexGewichte</code>). Ersetzt nur das Lagebild, nicht Depot oder Präferenzen.</p>
    <div class="btns"><label class="btn">Lagebild importieren<input type="file" id="lageFile" accept=".json,application/json" hidden></label>${state.lagebild ? '<button class="btn ghost" type="button" data-action="lage-reset">Mitgeliefertes Lagebild verwenden</button>' : ''}</div>
    ${lageData ? `<p class="muted small">Aktiv: ${esc(lageData.titel || lageData.id || '')} · Stand ${esc(lageData.stand || '')}.</p>` : ''}</section>`;
  h += `<section class="card"><h2>Ideen-JSON</h2><p class="muted">Monatliche Forschungsdatei laden (Schema mit <code>themes</code>, Steckbriefen und <code>topPicks</code>, oder das kompakte App-Format mit <code>themen</code> und <code>ideeDesMonats</code>). Eine neue Datei ersetzt die angezeigten Ideen, nicht dein Depot.</p>
    <div class="btns"><label class="btn">Ideen-JSON importieren<input type="file" id="ideasFile" accept=".json,application/json" hidden></label>${state.ideas ? '<button class="btn ghost" type="button" data-action="ideas-reset">Mitgelieferte Vorschau verwenden</button>' : ''}</div>
    <p class="muted small">${state.ideas ? 'Eigene Datei aktiv.' : 'Mitgelieferte Vorschau (data/ideas.json) ist aktiv.'}</p></section>`;
  h += `<section class="card"><h2>Entdecken-JSON</h2><p class="muted">Monatliche Entdecken-Datei (Schema mit <code>themes</code>, Top 10, Scores, Über-/Unterbewertung). Ersetzt nur die angezeigten Titel, nicht dein Depot.</p>
    <div class="btns"><label class="btn">Entdecken-JSON importieren<input type="file" id="entdeckenFile" accept=".json,application/json" hidden></label>${state.entdecken ? '<button class="btn ghost" type="button" data-action="entdecken-reset">Mitgelieferte Datei verwenden</button>' : ''}</div>
    <p class="muted small">${state.entdecken ? 'Eigene Datei aktiv.' : 'Mitgelieferte Datei (data/entdecken-2026-12.json) ist aktiv.'}</p></section>`;
  h += `<section class="card"><h2>Dropbox-Sync (Vorbereitung)</h2>
    <p class="muted">${esc(DBX.statusLabel(state))} Persönliche Depotdaten liegen nie im Git-Repository, nur in diesem Browser oder — nach deiner Auslösung — in deinem Dropbox-App-Ordner.</p>
    <form id="dropboxForm" class="inline"><label>Dropbox-App-Key (PKCE)<input name="appKey" value="${esc(state.dropbox?.appKey || '')}" autocomplete="off" placeholder="noch leer"></label><button class="btn" type="submit">Key speichern</button></form>
    <div class="btns">${state.dropbox?.appKey ? `<button class="btn" data-action="dbx-connect">${DBX.loadToken() ? 'Erneut verbinden' : 'Mit Dropbox verbinden'}</button>
      ${DBX.loadToken() ? '<button class="btn" data-action="dbx-upload">Jetzt in Dropbox sichern</button><button class="btn" data-action="dbx-download">Aus Dropbox laden</button><button class="btn ghost" data-action="dbx-off">Verbindung trennen</button>' : ''}` : ''}</div>
    <p class="muted small">Redirect-URI in der Dropbox-App: die Adresse dieser Seite (GitHub Pages). Ohne App-Key bleibt der Sync inaktiv.</p></section>`;
  h += `<section class="card"><h2>Daten und Sicherung</h2><p class="muted">Alle Daten liegen nur in diesem Browser (localStorage). Für PC und Handy: Sicherung exportieren und auf dem anderen Gerät importieren, oder Dropbox sobald der App-Key steht.</p>
    <div class="btns"><button class="btn" data-action="backup-export">Sicherung exportieren (JSON)</button><label class="btn">Sicherung importieren<input type="file" id="backupFile" accept=".json,application/json" hidden></label></div>
    <div class="btns"><button class="btn ghost" data-action="demo-load">Beispieldaten laden</button>${state.demo ? '<button class="btn ghost" data-action="demo-clear">Beispieldaten entfernen</button>' : ''}<button class="btn ghost danger" data-action="wipe">Alle Daten löschen</button></div>
    <p class="muted small">Kurse: aus der öffentlichen Datei <code>data/kurse.json</code> (Updater, mit Quelle und Datum) oder manuell. Manuell festgehaltene Kurse werden nicht überschrieben. Anzeige «Kurse vom …» in der Analyse. Wechselkurse: frankfurter.dev, plus FX aus der Kursdatei wenn vorhanden.</p>
    <p class="muted small">Zuletzt gespeichert: ${state.updated ? new Date(state.updated).toLocaleString('de-CH') : '–'}</p>
    <p class="muted small">App-Version: <b>${esc(versionText())}</b>. Wenn hier eine ältere Nummer steht als auf GitHub Pages, einmal neu laden – es erscheint auch ein Banner, sobald eine neue Version bereitliegt.</p></section>`;
  return h;
}
function saveSettings(form) {
  const f = new FormData(form); const S = state.settings;
  for (const b of C.BAUSTEINE) for (const k of ['target', 'min', 'max']) { const v = parseNum(f.get(`t_${b}_${k}`)); if (v != null) S.targets[b][k] = v; }
  for (const k of Object.keys(S.limits)) { const v = parseNum(f.get('l_' + k)); if (v != null) S.limits[k] = v; }
  S.parkIdeen = !!f.get('parkIdeen'); S.crash.enabled = !!f.get('crashOn');
  const vz = parseNum(f.get('vermoegenZiel')); if (vz != null && vz > 0) S.vermoegenZiel = vz;
  const theme = f.get('theme'); if (theme) D.applyTheme(theme);
  const th = parseNum(f.get('crashTh')); if (th != null) S.crash.threshold = th > 0 ? -th : th;
  const sum = C.BAUSTEINE.reduce((s, b) => s + S.targets[b].target, 0);
  persist(); toast(sum === 100 ? 'Gespeichert.' : `Gespeichert. Achtung: Ziele ergeben ${sum} %.`);
}
function saveEtfs(form) {
  const f = new FormData(form);
  state.settings.etfs.forEach((e, i) => {
    const before = JSON.stringify([e.name, e.isin, e.ticker, e.whg, e.ter, e.groesse]);
    e.name = f.get(`e${i}_name`); e.isin = f.get(`e${i}_isin`).trim().toUpperCase(); e.ticker = f.get(`e${i}_ticker`).trim().toUpperCase(); e.whg = f.get(`e${i}_whg`).trim().toUpperCase() || 'CHF';
    e.ter = parseNum(f.get(`e${i}_ter`)); e.groesse = parseNum(f.get(`e${i}_groesse`)); e.kurs = parseNum(f.get(`e${i}_kurs`));
    if (e.rolle === 'thema') e.aktiv = !!f.get(`e${i}_aktiv`);
    if (JSON.stringify([e.name, e.isin, e.ticker, e.whg, e.ter, e.groesse]) !== before) { e.verifiziert = false; e.quelle = 'eigene Angabe, ' + fmtDate(today()); }
  });
  persist(); toast('ETF gespeichert.');
}

// ---------- Dialog / Toast ----------
function openDialog(html) { const d = $('#dlg'); $('#dlgBody').innerHTML = html; d.showModal(); }
function closeDialog() { $('#dlg').close(); }
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200); }
function download(name, text, mime = 'application/json') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

function saveJournal(form) {
  const fd = new FormData(form);
  const typ = fd.get('typ');
  const entry = {
    id: uid(), typ, date: fd.get('date') || today(),
    titel: (fd.get('titel') || '').trim(),
    isin: (fd.get('isin') || '').trim(),
    ticker: (fd.get('ticker') || '').trim(),
    expectation: (fd.get('expectation') || '').trim(),
    preMortem: (fd.get('preMortem') || '').trim(),
    until: fd.get('until') || null,
    kaufdatum: fd.get('kaufdatum') || null,
    ideaId: fd.get('ideaId') || null,
    review6: null, review12: null, closed: false,
  };
  if (typ === 'kauf' && !entry.preMortem) return toast('Das Pre-Mortem ist Pflicht — warum wäre die Wette in zwei Jahren gescheitert?');
  const linked = ideaFromKey(entry.ideaId);
  if (linked?.yahooTicker) entry.yahooTicker = linked.yahooTicker;
  if (linked?.ticker && !entry.ticker) entry.ticker = linked.ticker;
  if (!state.journal) state.journal = { entries: [] };
  state.journal.entries.push(entry);
  if (typ === 'nein') {
    const idea = ideaFromKey(entry.ideaId);
    (state.rejectedIdeas || (state.rejectedIdeas = [])).push({
      ideaId: entry.ideaId, date: entry.date, name: entry.titel, ticker: entry.ticker || idea?.ticker, yahooTicker: idea?.yahooTicker || entry.ticker, seen: entry.date, rejectedAt: entry.date,
    });
  }
  closeDialog(); persist(); toast('Im Journal festgehalten.');
}
function bindJournalDialog() {
  const sel = document.querySelector('#jlForm [name=ideaId]');
  if (!sel) return;
  const paint = () => {
    const idea = ideaFromKey(sel.value);
    const box = document.getElementById('advocatusBox');
    if (box) box.innerHTML = AU.advocatusHtml(idea, A.lookThroughPortfolio(status().positions, state.fx, lookCatalog));
    if (idea) {
      const titel = document.querySelector('#jlForm [name=titel]');
      const isin = document.querySelector('#jlForm [name=isin]');
      if (titel && !titel.value) titel.value = idea.kurzname || idea.name || '';
      if (isin && !isin.value) isin.value = idea.isin || idea.ticker || '';
    }
  };
  sel.addEventListener('change', paint);
  paint();
}

// ---------- Events ----------
document.getElementById('themeBtn')?.addEventListener('click', ev => { ev.preventDefault(); D.cycleTheme(); });
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  if (['tick', 'einz', 'rb-check'].includes(a)) return; // via change
  const map = {
    'demo-load': () => { if (!isEmpty() && !state.demo && !confirm('Beispieldaten ersetzen deine aktuellen Daten (vorher Sicherung exportieren empfohlen). Fortfahren?')) return; state = demoState(); for (const m of D.collectMilestones(state, C.computeStatus(state), planInfo())) state.milestones[m.id] = today(); persist(); toast('Beispieldaten geladen. Das sind NICHT deine Zahlen.'); fxRefresh(true).catch(() => {}); },
    'demo-clear': () => { if (confirm('Beispieldaten entfernen und leer starten?')) { state = emptyState(); persist(); } },
    'wipe': () => { if (confirm('Wirklich alle Daten in diesem Browser löschen? Tipp: vorher Sicherung exportieren.')) { state = emptyState(); persist(); toast('Alle Daten gelöscht.'); } },
    'fx-refresh': () => fxRefresh(false),
    'pos-new': () => posDialog(null),
    'pos-edit': () => posDialog(state.positions.find(p => p.id === el.dataset.id)),
    'pos-del': () => { const p = state.positions.find(x => x.id === el.dataset.id); if (p && confirm(`«${p.titel}» löschen?`)) { state.positions = state.positions.filter(x => x !== p); persist(); } },
    'csv-open': csvDialog,
    'dlg-close': closeDialog,
    'plan-form': () => { showPlanForm = true; render(); $('#planForm')?.scrollIntoView({ behavior: 'smooth' }); },
    'plan-form-close': () => { showPlanForm = false; render(); },
    'plan-delete': () => { if (confirm('Aufbauplan löschen? Bereits gebuchte Positionen bleiben erhalten.')) { state.plan = null; persist(); } },
    'pull-next': () => { const t = planInfo().next; if (t) { t.datum = today(); t.vorgezogen = true; persist(); toast(`Tranche ${t.nr} auf heute vorgezogen.`); } },
    'pull-all': () => { for (const t of planInfo().open) { t.datum = today(); t.vorgezogen = true; } persist(); toast('Alle offenen Tranchen auf heute vorgezogen.'); },
    'rb-mode': () => { rb.mode = el.dataset.m; rb.checks = {}; render(); },
    'rb-copy': async () => { try { await navigator.clipboard.writeText(rbText()); toast('Liste kopiert.'); } catch { toast('Kopieren nicht möglich.'); } },
    'backup-export': () => download(`anlage-app-sicherung-${today()}.json`, JSON.stringify(makeBackup(state), null, 2)),
    'set-reset': () => { if (confirm('Ziele, Bandbreiten und Leitplanken auf Standard zurücksetzen?')) { const d = C.defaultSettings(); Object.assign(state.settings, { targets: d.targets, limits: d.limits, crash: { ...d.crash, high: state.settings.crash.high, current: state.settings.crash.current } }); persist(); } },
    'etf-reset': () => { if (confirm('ETF-Vorschläge auf Standard zurücksetzen? Eingetragene Kurse gehen verloren.')) { state.settings.etfs = clone(DEFAULT_ETFS); persist(); } },
    'ideas-reset': () => { state.ideas = null; ideasData = bundledIdeas; persist(); toast('Mitgelieferte Ideen-Vorschau aktiv.'); },
    'lage-reset': () => { state.lagebild = null; lageData = bundledLage; persist(); toast('Mitgeliefertes Lagebild aktiv.'); },
    'genius-answer': () => {
      const qid = el.dataset.qid, val = el.dataset.value;
      const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
      if (qid === 'chAnteil' || qid === 'goldAnteil') p[qid] = Number(val);
      else if (qid === 'rohstoffe') p[qid] = val === 'ja' || val === 'true';
      else p[qid] = val;
      state.geniusPrefs = p;
      const idx = G.QUESTIONS.findIndex(q => q.id === qid);
      save(state);
      if (idx >= 0 && idx === G.QUESTIONS.length - 1) {
        state.geniusComplete = true; vGenius._reveal = true; persist(); location.hash = '#genius/mix';
      } else {
        persist(); location.hash = '#genius/fragen/' + (idx + 2);
      }
    },
    'genius-region': () => {
      const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
      p.regionen[el.dataset.key] = el.dataset.value;
      if (p.regionGewichte && el.dataset.key in p.regionGewichte) delete p.regionGewichte[el.dataset.key];
      state.geniusPrefs = p; persist();
    },
    'genius-adopt': () => adoptGeniusMix(),
    'genius-reset-overrides': () => {
      const p = G.resetOverrides(state.geniusPrefs || G.DEFAULT_PREFS);
      state.geniusPrefs = p;
      geniusMigrationNotes = [];
      persist();
      toast('Manuelle Gewichte gelöst. Die Sichten gelten wieder.');
    },
    'an-print': () => { document.body.classList.add('print-bericht'); window.print(); setTimeout(() => document.body.classList.remove('print-bericht'), 500); },
    'an-csv-pos': () => download(`anlage-positionen-${today()}.csv`, AU.csvPositions(analyseCtx()), 'text/csv'),
    'an-csv-cf': () => download(`anlage-cashflows-${today()}.csv`, AU.csvCashflows(analyseCtx()), 'text/csv'),
    'an-csv-lt': () => download(`anlage-lookthrough-${today()}.csv`, AU.csvLookthrough(analyseCtx()), 'text/csv'),
    'ertrag-del': () => { state.steuerErtraege = (state.steuerErtraege || []).filter(x => x.id !== el.dataset.id); persist(); },
    'jl-new': () => { openDialog(AU.journalDialog(el.dataset.typ || 'kauf', analyseCtx())); bindJournalDialog(); },
    'jl-review': () => {
      const e = (state.journal.entries || []).find(x => x.id === el.dataset.id);
      if (e) openDialog(AU.reviewDialog(e, el.dataset.which));
    },
    'jl-close': () => { const e = (state.journal.entries || []).find(x => x.id === el.dataset.id); if (e) { e.closed = true; persist(); } },
    'jl-del': () => { if (confirm('Eintrag löschen?')) { state.journal.entries = state.journal.entries.filter(x => x.id !== el.dataset.id); persist(); } },
    'dbx-connect': () => { if (!state.dropbox?.appKey) return toast('Zuerst den App-Key speichern.'); DBX.beginAuth(state.dropbox.appKey); },
    'dbx-upload': async () => { try { await DBX.uploadBackup(state.dropbox.appKey, makeBackup(state)); toast('In Dropbox gesichert.'); } catch (e) { toast(e.message || 'Upload fehlgeschlagen.'); } },
    'dbx-download': async () => {
      try {
        const data = await DBX.downloadBackup(state.dropbox.appKey);
        const s = validateBackup(data);
        if (confirm('Sicherung aus Dropbox importieren? Die aktuellen Daten im Browser werden ersetzt.')) { state = s; persist(); toast('Aus Dropbox geladen.'); }
      } catch (e) { toast(e.message || 'Download fehlgeschlagen.'); }
    },
    'dbx-off': () => { DBX.disconnect(); persist(); toast('Dropbox-Verbindung in diesem Browser getrennt.'); },
    'star': () => {
      const key = el.dataset.key; if (!key) return;
      const list = Array.isArray(state.watchlist) ? state.watchlist : (state.watchlist = []);
      const i = list.indexOf(key);
      if (i >= 0) list.splice(i, 1); else list.push(key);
      persist(); toast(i >= 0 ? 'Von der Beobachtungsliste genommen.' : 'Auf die Beobachtungsliste gesetzt.');
    },
    'ent-buy': () => openEntJournal('kauf', el.dataset.theme, el.dataset.symbol),
    'ent-nein': () => openEntJournal('nein', el.dataset.theme, el.dataset.symbol),
    'entdecken-reset': () => { state.entdecken = null; entdeckenData = bundledEntdecken; persist(); toast('Mitgelieferte Entdecken-Datei aktiv.'); },
  };
  if (map[a]) { ev.preventDefault(); await map[a](); }
});
document.addEventListener('input', ev => {
  const el = ev.target;
  if (el && el.dataset && ['genius-weight','genius-anker','genius-maxregion'].includes(el.dataset.action)) {
    const lab = el.closest('.q-slider, .bl-slider')?.querySelector('.w-val');
    if (lab) {
      const n = Number(el.value);
      const suf = el.dataset.suffix || ' %';
      lab.textContent = Number.isFinite(n) ? (n % 1 ? n.toFixed(1) : String(Math.round(n))) + suf : '—';
    }
  }
});
document.addEventListener('change', ev => {
  const el = ev.target; const a = el.dataset?.action;
  if (a === 'tick') tickItem(el.dataset.t, el.dataset.i, el.checked);
  else if (a === 'einz') { const t = state.plan.tranches.find(x => x.nr === +el.dataset.t); if (el.checked !== !!t.einzahlungDone) { state.liquiditaet = (state.liquiditaet || 0) + (el.checked ? t.einzahlung : -t.einzahlung); t.einzahlungDone = el.checked; persist(); } }
  else if (a === 'rb-check') { rb.checks[el.dataset.key] = el.checked; el.closest('li').classList.toggle('done', el.checked); }
  else if (a === 'etf-kurs') { const e = etfByKey(el.dataset.k); e.kurs = parseNum(el.value); e.kursDatum = today(); persist(); }
  else if (a === 'item-stueck') { const t = state.plan.tranches.find(x => x.nr === +el.dataset.t); const i = t.items.find(x => x.id === el.dataset.i); const v = parseNum(el.value); i.stueckOverride = v > 0 ? Math.floor(v) : undefined; persist(); }
  else if (a === 'pos-kurs') { const p = state.positions.find(x => x.id === el.dataset.id); p.kurs = parseNum(el.value); p.kursDatum = today(); p.kursManuell = true; persist(); }
  else if (a === 'genius-anker') {
    const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
    p.ankerGdp = Number(el.value);
    state.geniusPrefs = p; persist();
  }
  else if (a === 'genius-maxregion') {
    const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
    p.maxRegion = Number(el.value);
    state.geniusPrefs = p; persist();
  }
  else if (a === 'genius-weight') {
    const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
    const n = Number(el.value);
    if (Number.isFinite(n)) {
      p.regionGewichte = { ...(p.regionGewichte || {}), [el.dataset.key]: n };
      state.geniusPrefs = p; persist();
    }
  }
  else if (a === 'genius-weight-toggle') {
    const p = G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS);
    const key = el.dataset.key;
    p.regionGewichte = { ...(p.regionGewichte || {}) };
    if (el.checked) {
      const def = (G.REGION_DEFS || []).find(d => d.key === key);
      const mix = currentMix().mix;
      const cur = def && mix.weights ? mix.weights[def.block] : 0;
      p.regionGewichte[key] = Math.max(0, Math.min(G.WEIGHT_CAP, Number(cur) || 0));
      if (p.regionGewichte[key] === 0) p.regionen[key] = 'raus';
    } else {
      delete p.regionGewichte[key];
    }
    state.geniusPrefs = p; persist();
  }
  else if (a === 'genius-cost') {
    const field = el.dataset.field;
    costAssumptions = { ...(costAssumptions || G.defaultCostAssumptions(fundamentData)) };
    if (el.type === 'checkbox') costAssumptions[field] = el.checked;
    else {
      const n = Number(el.value);
      if (Number.isFinite(n)) costAssumptions[field] = n;
    }
    render();
  }
  else if (el.id === 'lageFile') {
    const f = el.files && el.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { const obj = JSON.parse(r.result); state.lagebild = G.normalizeLagebild(obj); lageData = state.lagebild; persist(); toast('Lagebild geladen.'); } catch (err) { toast('Lagebild: ' + err.message); } };
    r.readAsText(f);
  }
  else if (el.id === 'ideasFile') {
    const file = el.files[0]; if (!file) return;
    file.text().then(t => { try { const d = D.normalizeIdeas(JSON.parse(t)); state.ideas = d; ideasData = d; persist(); toast('Ideen-JSON geladen.'); } catch (e) { toast(e.message || 'Datei ungültig.'); } });
  }
  else if (el.id === 'entdeckenFile') {
    const file = el.files[0]; if (!file) return;
    file.text().then(txt => { try { const d = Ent.normalize(JSON.parse(txt)); state.entdecken = d; entdeckenData = d; persist(); toast('Entdecken-JSON geladen.'); } catch (e) { toast(e.message || 'Datei ungültig.'); } });
  }
  else if (el.id === 'backupFile') {
    const file = el.files[0]; if (!file) return;
    file.text().then(t => { try { const s = validateBackup(JSON.parse(t)); if (confirm('Sicherung importieren? Die aktuellen Daten werden ersetzt.')) { state = s; persist(); toast('Sicherung importiert.'); } } catch (e) { toast(e.message || 'Datei ungültig.'); } });
  }
});
document.addEventListener('submit', ev => {
  const f = ev.target; ev.preventDefault();
  if (f.id === 'planForm') createPlan(f);
  else if (f.id === 'posForm') savePos(f);
  else if (f.id === 'csvForm') importCsv(f);
  else if (f.id === 'liqForm') { state.liquiditaet = Math.max(0, parseNum(new FormData(f).get('liq')) || 0); persist(); toast('Liquidität gespeichert.'); }
  else if (f.id === 'fxForm') { const fd = new FormData(f); for (const [k, v] of fd) { const n = parseNum(v); if (k.startsWith('fx_') && n > 0) state.fx.rates[k.slice(3)] = n; } state.fx.date = today(); state.fx.quelle = 'manuell'; persist(); toast('Wechselkurse gespeichert.'); }
  else if (f.id === 'crashForm') { const fd = new FormData(f); state.settings.crash.high = parseNum(fd.get('high')); state.settings.crash.current = parseNum(fd.get('current')); persist(); }
  else if (f.id === 'rbForm') { rb.betrag = new FormData(f).get('betrag'); rb.checks = {}; render(); }
  else if (f.id === 'setForm') saveSettings(f);
  else if (f.id === 'etfForm') saveEtfs(f);
  else if (f.id === 'ksForm') {
    const fd = new FormData(f);
    state.ks36 = state.ks36 || {};
    for (const k of ['reineinkommen', 'realisierteGewinne', 'startbestandJahr', 'umsatzJahr']) {
      const v = parseNum(fd.get(k)); state.ks36[k] = v;
    }
    state.ks36.fremdkapital = !!fd.get('fremdkapital');
    state.ks36.derivate = fd.get('derivate') || 'keine';
    persist(); toast('Steuer-Ampel aktualisiert.');
  }
  else if (f.id === 'ertragForm') {
    const fd = new FormData(f);
    const row = { id: uid(), jahr: fd.get('jahr'), titel: fd.get('titel'), betrag: parseNum(fd.get('betrag')), typ: fd.get('typ') || 'Ertrag', quelle: 'manuell' };
    if (!(row.betrag != null) || !row.titel) return toast('Titel und Betrag angeben.');
    (state.steuerErtraege || (state.steuerErtraege = [])).push(row); persist(); toast('Ertrag eingetragen.');
  }
  else if (f.id === 'rebalDateForm') {
    state.lastRebalance = new FormData(f).get('lastRebalance') || null; persist(); toast('Rebalancing-Datum gespeichert.');
  }
  else if (f.id === 'dropboxForm') {
    state.dropbox = state.dropbox || {}; state.dropbox.appKey = (new FormData(f).get('appKey') || '').trim(); persist(); toast(state.dropbox.appKey ? 'App-Key gespeichert.' : 'App-Key entfernt.');
  }
  else if (f.id === 'jlForm') saveJournal(f);
  else if (f.id === 'reviewForm') {
    const fd = new FormData(f);
    const e = (state.journal.entries || []).find(x => x.id === fd.get('id'));
    if (e) { e[fd.get('which')] = fd.get('text'); closeDialog(); persist(); toast('Review gespeichert.'); }
  }
});
window.addEventListener('hashchange', () => { render.enter = true; render(); window.scrollTo(0, 0); });
window.addEventListener('storage', e => { if (e.key === 'anlage-app-v1') { state = load(); render(); } });

let ideasData = D.DEFAULT_IDEAS, bundledIdeas = D.DEFAULT_IDEAS;
let lageData = null, bundledLage = null, etfUniversum = [], blAnnahmen = null, fundamentData = null;
let entdeckenData = null, bundledEntdecken = null;
function ideaFromKey(key) {
  if (!key) return null;
  if (String(key).startsWith('entdecken/') && entdeckenData) {
    const parts = String(key).split('/');
    const th = Ent.findTheme(entdeckenData, parts[1]);
    const st = Ent.findStock(th, decodeURIComponent(parts.slice(2).join('/')));
    return st ? Ent.asIdea(st, th) : null;
  }
  return AU.findIdeaFromKey(ideasData, key);
}
function openEntJournal(typ, themeId, symbol) {
  if (!entdeckenData) return toast('Entdecken-Datei ist noch nicht geladen.');
  const { theme, stock } = EntUI.lookup(entdeckenData, themeId, symbol);
  if (!stock) return toast('Titel nicht gefunden.');
  const idea = Ent.asIdea(stock, theme);
  const key = Ent.stockKey(themeId, stock);
  openDialog(AU.journalDialog(typ, analyseCtx(), { titel: idea.name, isin: idea.isin || '', date: today() }));
  const form = document.getElementById('jlForm');
  if (form && !form.querySelector('[name=ticker]')) {
    const hid = document.createElement('input');
    hid.type = 'hidden'; hid.name = 'ticker'; hid.value = idea.yahooTicker || idea.ticker || '';
    form.appendChild(hid);
  }
  const sel = form?.querySelector('[name=ideaId]');
  if (sel) {
    let opt = [...sel.options].find(o => o.value === key);
    if (!opt) { opt = document.createElement('option'); opt.value = key; opt.textContent = `${idea.name} (Entdecken)`; sel.appendChild(opt); }
    sel.value = key;
  }
  const tick = form?.querySelector('[name=ticker]');
  if (tick && !tick.value) tick.value = idea.yahooTicker || idea.ticker || '';
  bindJournalDialog();
}
async function fetchJson(rel) {
  const r = await fetch(new URL(rel, document.baseURI));
  if (!r.ok) throw new Error(rel + ' ' + r.status);
  return r.json();
}
D.applyTheme();
render.enter = true;
render();
D.fetchBundledIdeas().then(d => { bundledIdeas = d; if (!state.ideas) { ideasData = d; if (currentView() === 'start' || currentView() === 'themen') render(); } }).catch(() => {});
fetchJson('data/entdecken-2026-12.json').then(Ent.normalize).then(d => {
  bundledEntdecken = d;
  if (state.entdecken) { try { entdeckenData = Ent.normalize(state.entdecken); } catch { entdeckenData = d; } }
  else entdeckenData = d;
  if (['start', 'entdecken', 'themen'].includes(currentView())) render();
}).catch(e => console.warn(e));
Promise.all([
  fetchJson('data/lagebild-2026-12.json').then(G.normalizeLagebild),
  fetchJson('data/etf-universum.json').then(u => u.etfs || []),
  fetchJson('data/bl-annahmen-2026-12.json').catch(() => null),
  fetchJson('data/fundament-2026-12.json').catch(() => null),
  fetchJson('data/etf-lookthrough-2026-12.json').catch(() => null),
  fetchJson('data/stress-szenarien-2026-12.json').catch(() => null),
  fetchJson('data/kurse.json').catch(() => null),
  fetchJson('data/thesen-status.json').catch(() => null),
  fetchJson(`data/monatsbrief-${new Date().toISOString().slice(0, 7)}.json`).catch(() => null),
]).then(([lage, etfs, ann, fund, look, stress, kurse, thesen, brief]) => {
  bundledLage = lage; etfUniversum = etfs; blAnnahmen = ann; fundamentData = fund;
  lookCatalog = look; stressBundle = stress; kurseData = kurse; thesenStatus = thesen; monatsbrief = brief;
  if (state.lagebild) { try { lageData = G.normalizeLagebild(state.lagebild); } catch { lageData = lage; } }
  else lageData = lage;
  if (kurseData) {
    const r = Kurse.applyKurseToState(state, kurseData);
    if (r.applied) save(state);
  }
  if (['start','lage','genius','aufbau','analyse','rebalancing','portfolio'].includes(currentView())) render();
}).catch(e => console.warn(e));
// Dropbox OAuth-Rückkehr (?code=)
if (new URLSearchParams(location.search).get('code') && state.dropbox?.appKey) {
  DBX.consumeRedirect(state.dropbox.appKey).then(() => { toast('Dropbox verbunden.'); render(); }).catch(e => toast(e.message || 'Dropbox-Anmeldung fehlgeschlagen.'));
}
if (state.ideas) ideasData = D.normalizeIdeas(state.ideas);
if (state.entdecken) { try { entdeckenData = Ent.normalize(state.entdecken); } catch (e) { console.warn(e); } }
if (!state.geniusPrefs) state.geniusPrefs = G.DEFAULT_PREFS;
function paintVersion() {
  document.querySelectorAll('[data-app-version]').forEach(el => { el.textContent = versionText(); });
}
function showUpdateBanner() {
  if (document.getElementById('swBanner')) return;
  const d = document.createElement('div');
  d.id = 'swBanner';
  d.className = 'sw-banner';
  d.setAttribute('role', 'status');
  d.innerHTML = `<p>Neue Version verfügbar. Bitte neu laden, damit der Fundament-Genius und die Gewichte aktuell sind.</p><button type="button" class="btn primary" id="swReload">Neu laden</button>`;
  document.body.appendChild(d);
  d.querySelector('#swReload').addEventListener('click', () => location.reload());
}
function setupUpdates() {
  paintVersion();
  fetch(new URL('version.json', document.baseURI), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
    if (v && String(v.version) !== String(APP_VERSION)) showUpdateBanner();
  }).catch(() => {});
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: new URL('./', document.baseURI).pathname }).then(reg => {
    if (reg.waiting) showUpdateBanner();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner();
      });
    });
    try { reg.update(); } catch (e) { /* ignore */ }
  }).catch(() => {});
}
// Wechselkurse beim Start automatisch holen, wenn älter als 1 Tag
if (!state.fx.date || (Date.now() - new Date(state.fx.date)) / 864e5 > 1) fxRefresh(true).catch(() => {});
setupUpdates();
window.__app = { get state() { return state; }, C, A, AU, Ent, EntUI };
