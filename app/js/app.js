import * as C from './calc.js';
import { load, save, emptyState, makeBackup, validateBackup, uid, clone, lastMigration } from './store.js';
import { DEFAULT_ETFS, ETF_KRITERIEN } from './etfs.js';
import { parseCSV, FIELDS, guessMapping } from './csv.js';
import * as R from './routes.js';
import * as H from './heute.js';
import { BACKUP_KEY, BACKUP_KEY_V14, BACKUP_KEY_V16 } from './migrate.js';
import { SITEMAP } from './sitemap.js';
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
import * as SX from './saxo-pdf.js';
import * as DA from './depot-analyse.js';

const { fmtCHF, fmtPct, fmtNum, fmtDate, parseNum, LABEL } = C;
let state = load();
if (lastMigration.notes.length) { try { save(state); } catch (e) { console.warn(e); } }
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
const fach = (inner, title = 'Details') => `<details class="fach"><summary>${title}<span class="hint">Kennzahlen und Berechnungsweg</span></summary><div class="fach-body">${inner}</div></details>`;
const etfByKey = k => state.settings.etfs.find(e => e.key === k);
const rate = ccy => C.fxRate(state.fx, ccy);
const numIn = (name, val, attrs = '') => `<input name="${name}" inputmode="decimal" autocomplete="off" value="${val == null ? '' : esc(typeof val === 'number' ? String(val) : val)}" ${attrs}>`;

// ---------- Design-System v13 ----------
const AREA_ICONS = {
  heute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>`,
  depot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V8h4v10M10 18V5h4v13M16 18v-7h4v7"/></svg>`,
  ideen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>`,
  verstehen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>`,
};
const LV = { gruen: ['✓', 'Auf Kurs'], gelb: ['!', 'Bald prüfen'], rot: ['✕', 'Jetzt handeln'], grau: ['–', 'Keine Daten'], todo: ['→', 'Zu tun'] };
const pill = (lv, text) => `<span class="status ${lv}"><i aria-hidden="true">${(LV[lv] || LV.grau)[0]}</i>${esc(text || (LV[lv] || LV.grau)[1])}</span>`;
const orb = lv => `<div class="orb ${lv}" role="img" aria-label="${esc((LV[lv] || LV.grau)[1])}">${(LV[lv] || LV.grau)[0]}</div>`;
const TERMS = {
  cvar: ['CVaR 95 % (Expected Shortfall)', 'Der durchschnittliche Verlust in den schlechtesten 5 von 100 Jahren. Er wird aus Renditeannahmen und Schwankungen geschätzt (Normalverteilung). Echte Krisen können dickere Enden haben, deshalb ist es eine Schätzung und keine Prognose.'],
  var: ['VaR 95 %', 'Die Verlustschwelle, die in 95 von 100 Jahren nicht überschritten wird. Sie sagt nichts darüber, wie schlimm die restlichen 5 Jahre sind (dafür gibt es den CVaR).'],
  band: ['Zielband', 'Jeder Baustein hat ein Ziel und einen erlaubten Bereich darum (zum Beispiel Basisplan 50 %, erlaubt 40 bis 55 %). Solange du im Bereich bist, musst du nichts tun.'],
  lookthrough: ['Look-through (Durchblick)', 'Ein Welt-ETF enthält hunderte Firmen. Die App rechnet aus, wie viel von welcher Region, Währung und Firma am Ende in deinem Depot steckt. Grundlage sind datierte Index-Factsheets, eine Näherung und nicht die exakte Fondsliste.'],
  rebal: ['Rebalancing', 'Zurück zum Ziel: Was zu gross geworden ist, wird verkleinert, was zu klein ist, bekommt neues Geld. Die App schlägt das nur vor, gehandelt wird von Hand bei Saxo.'],
  premortem: ['Pre-Mortem', 'Du stellst dir vor, die Wette sei in zwei Jahren gescheitert, und schreibst auf, warum. Das macht blinde Flecken sichtbar, bevor du Geld einsetzt.'],
  mc: ['Szenario-Rechnung (Monte-Carlo)', 'Viele zufällige Marktverläufe aus den Renditeannahmen grosser Häuser (J.P. Morgan, Vanguard und andere). Der Anteil der Verläufe, die dein Ziel erreichen, ist die geschätzte Wahrscheinlichkeit. Eine Schätzung, keine Prognose.'],
  advocatus: ['Advocatus Diaboli', 'Die drei stärksten Gegenargumente zu einer Idee: aus der Gegenthese im Steckbrief und aus datierten Warnsignalen (Bewertung, Verschuldung, Momentum, Konzentration).'],
  ks36: ['Kreisschreiben 36 (ESTV)', 'Die Steuerverwaltung prüft mit fünf Kriterien, ob jemand als privater Anleger gilt (steuerfreie Kapitalgewinne) oder als gewerbsmässiger Wertschriftenhändler. Die App rechnet die Kriterien mit deinen Angaben vor. Hilfsraster, keine Steuerberatung.'],
  xirr: ['Geldgewichtete Rendite (XIRR)', 'Die jährliche Rendite unter Berücksichtigung, wann wie viel Geld hinein- und hinausfloss. Braucht Kaufdaten; ohne sie zeigt die App nur Wert gegen Einstand.'],
};
const term = (key, label) => `<button type="button" class="term" data-action="term" data-term="${esc(key)}">${esc(label)}</button>`;
let fachPrefs = (() => { try { return R.readFach(localStorage); } catch { return {}; } })();
const fachOn = key => !!fachPrefs[key];
function screenHead(title, key, opts = {}) {
  const on = fachOn(key);
  const crumb = opts.crumb ? `<a class="crumb" href="${opts.crumb[0]}">‹ ${esc(opts.crumb[1])}</a>` : '';
  const tog = opts.noFach ? '' : `<button type="button" class="fach-toggle${on ? ' on' : ''}" data-action="fach-toggle" data-key="${esc(key)}" aria-pressed="${on}" title="Alle Details dieses Bildschirms zeigen"><span class="sw" aria-hidden="true"></span><span>Fachansicht</span></button>`;
  return `${crumb}<div class="screen-head"><h1>${title}</h1>${tog}</div>${opts.lead ? `<p class="screen-lead">${opts.lead}</p>` : ''}`;
}
function segTabs(base, defs, cur, label) {
  return `<nav class="tabs" aria-label="${esc(label)}">${defs.map(d => `<a href="#${base}${d.slug ? '/' + d.slug : ''}" class="${cur === d.slug ? 'on' : ''}" ${cur === d.slug ? 'aria-current="page"' : ''}>${esc(d.label)}</a>`).join('')}</nav>`;
}
const OLD_NAV = /<(nav|p) class="(?:an-sub|crumb)[^"]*"[\s\S]*?<\/\1>/g;
const stripHead = html => String(html).replace(OLD_NAV, '').replace(/<h1[^>]*>[\s\S]*?<\/h1>/, '');
function retitle(html, key, crumb) {
  let done = false;
  const out = String(html).replace(OLD_NAV, '').replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/, (m, a, inner) => { done = true; return screenHead(inner, key, { crumb }); });
  return done ? out : screenHead('', key, { crumb }) + out;
}
function flowHead(n, total, label, back) {
  return `<div class="flowhead"><a class="flow-x" href="${back}" aria-label="Ablauf abbrechen">✕</a><div class="grow"><div class="progress2" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${n}" aria-label="Schritt ${n} von ${total}"><span style="width:${(n / total * 100).toFixed(1)}%"></span></div><p class="cap">Schritt ${n} von ${total} · ${esc(label)}</p></div></div>`;
}
const sparks = () => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return `<span style="--x:${Math.round(Math.cos(a) * 110)}px;--y:${Math.round(Math.sin(a) * 70 - 20)}px;animation-delay:${i * 40}ms">✦</span>`; }).join('');
const doneBurst = (title, text) => `<div class="done-burst"><div class="sparks" aria-hidden="true">${sparks()}</div>${orb('gruen')}<h2>${title}</h2>${text ? `<p class="muted">${text}</p>` : ''}</div>`;
const firstSentence = (t, n = 170) => { const s = String(t || '').trim(); const m = s.match(/^.+?[.!?](\s|$)/); const x = m ? m[0].trim() : s; return x.length > n ? x.slice(0, n - 1).replace(/\s+\S*$/, '') + ' …' : x; };
const upper = s => String(s || '').trim().toUpperCase();
const route = () => R.parseRoute(location.hash || '#heute');
const hashPath = () => { const r = route(); const l = r.legacy || {}; return { view: l.view || r.area, themeId: l.themeId, ideaId: l.ideaId }; };
const currentView = () => route().area;
const ui = () => (state.ui || (state.ui = { theseChecked: {}, monatDone: null, kaufEntwurf: null }));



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
  const to = R.legacyRedirect(location.hash);
  if (to && to !== location.hash) history.replaceState(null, '', location.pathname + location.search + to);
  const r = route();
  const badge = heuteBadge();
  $('#nav').innerHTML = R.AREAS.map(a => {
    const on = r.nav === a.id;
    return `<a href="#${a.id}" class="${on ? 'active' : ''}" ${on ? 'aria-current="page"' : ''}><span class="ni">${AREA_ICONS[a.id]}${a.id === 'heute' && badge ? `<b class="nav-dot ${badge}" aria-label="offener Punkt"></b>` : ''}</span><span class="nl">${a.label}</span><span class="ns">${a.label}</span></a>`;
  }).join('');
  $('#settingsLink').classList.toggle('active', r.area === 'einstellungen');
  $('#demoBanner').hidden = !state.demo;
  let html, title;
  try { [html, title] = screen(r); }
  catch (e) { console.error(e); html = `<h1>Diese Ansicht klemmt</h1><section class="card"><p>${esc(e.message || e)}</p><a class="btn primary" href="#heute">Zu Heute</a></section>`; title = 'Fehler'; }
  const mainEl = $('#main');
  mainEl.innerHTML = R.rewriteLinks(html);
  mainEl.querySelectorAll('nav.tabs').forEach(n => { const on = n.querySelector('a.on'); if (on && on.offsetLeft + on.offsetWidth > n.clientWidth) n.scrollLeft = on.offsetLeft - 16; });
  const fon = fachOn(r.key);
  document.body.classList.toggle('fach-on', fon);
  if (fon) mainEl.querySelectorAll('details.fach, details.more').forEach(d => { d.open = true; });
  if (r.legacy?.view === 'analyse') AU.bind(analyseCtx());
  if (r.legacy?.view === 'entdecken') EntUI.bind(mainEl);
  if (r.area === 'kauf') bindKauf();
  document.title = (title || 'Anlage-App') + ' · Anlage-App';
  if (render.enter) { mainEl.classList.remove('enter'); void mainEl.offsetWidth; mainEl.classList.add('enter'); render.enter = false; }
  else mainEl.classList.remove('enter');
  D.applyTheme();
  D.animateHero();
}
function screen(r) {
  switch (r.area) {
    case 'heute': return r.sub === 'these' ? vThese(r.rest[0]) : [vHeute(), 'Heute'];
    case 'depot': return vDepot(r);
    case 'ideen': return vIdeen(r);
    case 'verstehen': return vVerstehen(r);
    case 'kauf': return vKauf(r);
    case 'monat': return vMonat(r);
    case 'mix': return vMix(r);
    case 'einstellungen': return [screenHead('Einstellungen', 'einstellungen', { noFach: true }) + stripHead(vSettings()), 'Einstellungen'];
    default: return [vHeute(), 'Heute'];
  }
}

function head(level, sentence, sub = '') {
  return `<section class="lead card">${ampel(level, true)}<div><p class="lead-s">${sentence}</p>${sub ? `<p class="muted">${sub}</p>` : ''}</div></section>`;
}

// ---------- Heute ----------
function heuteCtx() { return { state, status: status(), plan: planInfo(), thesenStatus, today: today() }; }
function heuteActions() { try { return H.nextActions(heuteCtx()); } catch (e) { console.warn(e); return []; } }
function heuteBadge() { const a = heuteActions()[0]; return a && (a.level === 'rot' || a.level === 'gelb') ? a.level : ''; } // Punkt nur, wenn Handlung nötig
function kurseStamp() { return kurseData?.stand ? `Kurse vom ${fmtDate(kurseData.stand)}` : ''; }
function vHeute() {
  const ctx = heuteCtx(); const st = ctx.status; const pi = ctx.plan;
  const acts = H.nextActions(ctx);
  const lv = H.overall(ctx, acts);
  const ziel = state.settings.vermoegenZiel || 500000;
  const datum = new Date().toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });
  const statement = !(st.total > 0)
    ? (state.plan ? 'Der Aufbauplan steht. Echte Zahlen kommen aus dem Saxo-Bericht.' : 'Willkommen. Der erste Schritt ist der Aufbauplan.')
    : lv === 'gruen' ? 'Du bist auf Kurs.' : lv === 'gelb' ? (pi?.active ? 'Der Aufbau läuft.' : 'Weitgehend auf Kurs.') : 'Nicht ganz auf Kurs.';
  const pct = ziel > 0 ? Math.min(100, st.total / ziel * 100) : 0;
  let h = screenHead('Heute', 'heute', { lead: esc(datum) });
  h += `<section class="card hero2"><div class="row">${orb(lv)}<div class="grow"><p class="label">Dein Stand</p><p class="hero-statement">${statement}</p></div></div>
    ${st.total > 0 ? `<p class="hero-amt tabular" data-count="${Math.round(st.total)}">${fmtCHF(st.total)}</p>
    <p class="hero-sub">Gesamtvermögen${kurseStamp() ? ' · ' + kurseStamp() : ''}</p>
    <div class="goalbar" role="img" aria-label="${fmtPct(pct, 0)} vom Ziel ${fmtCHF(ziel)}"><span style="width:${pct.toFixed(1)}%"></span></div><p class="hero-sub">${fmtPct(pct, 0)} von deinem Ziel ${fmtCHF(ziel)}</p>` : '<p class="hero-sub">Noch keine echten Positionen. Saxo-Bericht laden oder Position erfassen.</p>'}</section>`;
  if (acts.length) {
    const m = acts[0];
    const btn = m.action ? `<button type="button" class="btn primary big" data-action="${m.action}">${esc(m.cta)}</button>` : `<a class="btn primary big" href="${m.href}">${esc(m.cta)}</a>`;
    h += `<section class="card next" data-next="${esc(m.id)}"><p class="label">Als Nächstes</p>${m.level !== 'todo' ? `<div class="mb">${pill(m.level)}</div>` : ''}<h2 class="next-t">${esc(m.titel)}</h2><p class="muted">${esc(m.warum)}</p>${btn}${m.id === 'start' ? '<a class="btn ghost" href="#depot/analyse">Ich habe schon ein Depot: Saxo-Bericht laden</a>' : ''}</section>`;
    const rest = acts.slice(1);
    if (rest.length) h += `<section class="card flat danach"><p class="label">Danach</p><ul class="list">${rest.map(a => `<li><a href="${a.href || '#heute'}" ${a.action ? `data-action="${a.action}"` : ''}><span class="lvdot ${a.level}" aria-label="${esc((LV[a.level] || LV.todo)[1])}">${(LV[a.level] || LV.todo)[0]}</span><span class="grow"><b>${esc(a.titel)}</b><span class="cap">${esc(a.warum)}</span></span><span class="chev" aria-hidden="true">›</span></a></li>`).join('')}</ul></section>`;
  } else {
    h += `<section class="card">${doneBurst('Alles erledigt.', 'Heute ist nichts offen. Schön, wenn Geld einfach arbeitet.')}<a class="btn" href="#ideen">Ideen ansehen</a></section>`;
  }
  if (st.total > 0) {
    const reb = A.nextRebalanceDate(state.lastRebalance, 6, today());
    h += `<p class="cap center">Nächstes Rebalancing: ${fmtDate(reb.due)}${reb.overdue ? ' (fällig)' : ''}.</p>`;
  }
  h += fach(`<p>Auf «Heute» steht nur, was du jetzt tun kannst: rote Limiten, Hinweise zu Titeln, die du hältst, fällige Tranchen, Reviews und der Monatsabschluss. Gelbe Hinweise zu Titeln, die du nicht hältst, siehst du unter Ideen. Erledigtes verschwindet.</p>${st.total > 0 ? fachTable(st) + '<h4>Limiten</h4>' + limitsTable(st) : ''}`);
  return h;
}
function vThese(key) {
  const k = upper(key);
  const t = (thesenStatus?.ideas || []).find(x => H.thesisKey(x) === k);
  const head0 = screenHead('These prüfen', 'heute/these', { crumb: ['#heute', 'Heute'] });
  if (!t) return [head0 + `<section class="card"><p>${thesenStatus ? 'Für diesen Titel gibt es keinen Thesen-Eintrag.' : 'Die Thesen-Datei lädt noch …'}</p><a class="btn" href="#heute">Zurück</a></section>`, 'These prüfen'];
  const held = H.heldTheses(status().positions, thesenStatus).find(x => H.thesisKey(x) === k);
  const m = String(t.kurz || '').match(/(-?\d+(?:[.,]\d+)?)\s*%\s*unter dem 52-Wochen-Hoch/);
  const big = m ? `−${Math.round(Math.abs(parseFloat(m[1].replace(',', '.'))))} %` : pill(t.level);
  let h = screenHead(esc(t.name), 'heute/these', { crumb: ['#heute', 'Heute'] });
  h += `<section class="card one"><p class="label">These prüfen</p><div class="big">${big}</div>${m ? `<p class="cap">unter dem Hoch der letzten 12 Monate · Yahoo, ${fmtDate(t.stand)}</p>` : ''}
    <p class="statement">${esc(H.plainThesis(t))}</p>
    <div class="note"><b>Dein Ausstiegskriterium:</b> ${esc(t.exitCriterion || '–')}</div>
    <div class="stack"><button type="button" class="btn primary big" data-action="these-ok" data-key="${esc(k)}">Geprüft: Die These bleibt</button><button type="button" class="btn ghost" data-action="jl-new" data-typ="verkauf" data-titel="${esc(t.name)}">Ausstieg erfassen</button></div></section>`;
  h += fach(`<p>${esc(t.grund || '')}</p><p class="muted small">Quelle: ${esc(t.quelle || '–')}, Stand ${fmtDate(t.stand)}. Prüfung: ${esc(t.pruefung || '–')}${t.manual ? ' (Teile des Kriteriums nur von Hand prüfbar)' : ''}.</p>${held ? `<p class="muted small">Im Depot: ${esc(held.position.titel)}, ${fmtNum(held.position.stueck)} Stück.</p>` : '<p class="muted small">Dieser Titel liegt nicht in deinem Depot.</p>'}`);
  return [h, t.name + ' · These'];
}

// ---------- Mein Depot ----------
const BLOCK_ICON = { basis: '🌍', ideen: '💡', liq: '💧', gold: '🪙' };
function meter(b, st, planActive) {
  const T = state.settings.targets[b]; const p = st.pct[b] || 0; const ok = st.inBand[b];
  const lv = st.total > 0 ? (ok ? 'gruen' : planActive ? 'grau' : 'gelb') : 'grau';
  const max = Math.max(60, T.max + 5);
  return `<div class="meter"><div class="mhead"><span>${BLOCK_ICON[b]} <b>${LABEL[b]}</b></span><span class="num">${fmtPct(p, 0)} ${pill(lv, ok ? 'im Band' : planActive ? 'im Aufbau' : 'ausserhalb')}</span></div>
    <div class="mbar" role="img" aria-label="${LABEL[b]} ${fmtPct(p, 0)}, Ziel ${T.target} Prozent"><span class="band" style="left:${T.min / max * 100}%;width:${(T.max - T.min) / max * 100}%"></span><span class="fill ${lv}" style="width:${Math.min(100, p / max * 100)}%"></span><span class="tick" style="left:${T.target / max * 100}%"></span></div>
    <p class="cap">Ziel ${T.target} % · ${term('band', 'Zielband')} ${T.min}–${T.max} % · ${fmtCHF(st.by[b])}</p></div>`;
}
function vDepot(r) {
  const sub = r.sub;
  const top = screenHead('Mein Depot', r.key) + segTabs('depot', R.DEPOT, sub, 'Mein Depot');
  if (sub === 'ausgleich') return [top + stripHead(vRebal()), 'Ausgleich · Mein Depot'];
  if (sub === 'aufbau') return [top + stripHead(vAufbau()), 'Aufbau · Mein Depot'];
  if (sub === 'positionen') return [top + stripHead(vPortfolio()), 'Positionen · Mein Depot'];
  if (sub === 'analyse') return [top + vDepotAnalyse(), 'Analyse · Mein Depot'];
  const st = status(); const pi = planInfo();
  let h = top;
  if (!(st.total > 0)) return [h + liqHinweisCard() + depotLeer(), 'Mein Depot'];
  h += liqHinweisCard();
  const off = C.BAUSTEINE.filter(b => !st.inBand[b]);
  const rot = st.limits.filter(l => l.level === 'rot');
  const statement = pi?.active ? 'Der Aufbauplan läuft; die Planzahlen stehen unter Aufbau.'
    : rot.length ? `${rot.map(l => l.name).join(', ')} über der Limite.`
    : off.length ? `${off.map(b => LABEL[b]).join(', ')} ${off.length > 1 ? 'liegen' : 'liegt'} ausserhalb des Bands.`
    : 'Alle vier Bausteine liegen in ihrem Zielband. Du musst nichts verschieben.';
  const monatOffen = ui().monatDone !== today().slice(0, 7);
  const cta = pi?.active ? ['#depot/aufbau', 'Zur Checkliste'] : (rot.length || off.length) ? ['#depot/ausgleich', 'Ausgleich ansehen'] : monatOffen ? ['#monat/1', 'Monat abschliessen'] : ['#depot/positionen', 'Positionen ansehen'];
  h += `<section class="card one"><p class="label">Gesamtvermögen (echte Angaben)</p><div class="big hero-amt" data-count="${Math.round(st.total)}">${fmtCHF(st.total)}</div><p class="statement">${statement}</p>
    ${C.BAUSTEINE.map(b => meter(b, st, pi?.active)).join('')}
    <a class="btn primary big" href="${cta[0]}">${cta[1]}</a></section>`;
  h += `<section class="card flat"><ul class="list">
    <li><a href="#depot/positionen"><span class="grow"><b>${state.positions.length} Position${state.positions.length === 1 ? '' : 'en'}</b><span class="cap">Liquidität ${fmtCHF(state.liquiditaet || 0)}${liqQuelleText() ? ' (' + esc(liqQuelleText()) + ')' : ''}${kurseStamp() ? ' · ' + kurseStamp() : ''}</span></span><span class="chev">›</span></a></li>
    <li><a href="#monat/1"><span class="grow"><b>Monat abschliessen</b><span class="cap">${monatOffen ? 'Diesen Monat noch offen' : 'Für diesen Monat erledigt'}</span></span><span class="chev">›</span></a></li>
  </ul></section>`;
  h += fach(fachTable(st) + '<h4>Limiten</h4>' + limitsTable(st));
  return [h, 'Mein Depot'];
}

// ---------- Mein Depot › Analyse (Saxo-Bericht) ----------
// Die PDF-Datei wird nur im Browser gelesen (pdf.js aus vendor/). Gespeichert wird nur das Ergebnis in localStorage.
let daData = null, daBusy = false, daError = null;
async function loadPdfjs() {
  const base = new URL('vendor/pdfjs/', document.baseURI);
  const m = await import(new URL('pdf.min.mjs', base).href);
  m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
  return m;
}
async function readSaxoFile(file) {
  if (!file) return;
  daError = null;
  if (!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf') { daError = { msg: 'Das ist keine PDF-Datei. Bitte den Saxo-Bericht als PDF wählen.' }; render(); return; }
  if (file.size > 25e6) { daError = { msg: 'Die Datei ist grösser als 25 MB. Ist das wirklich der Saxo-Bericht?' }; render(); return; }
  daBusy = true; render();
  try {
    const pdfjs = await loadPdfjs();
    const lines = await SX.extractPdfLines(await file.arrayBuffer(), pdfjs);
    const rep = SX.parseSaxoReport(lines);
    if (!rep.ok) { daError = { msg: 'Der Bericht liess sich nicht vollständig lesen. Er wurde nicht gespeichert.', rep }; return; }
    state.depotAnalyse = { bericht: rep, importiert: null };
    save(state);
    toast('Bericht gelesen. Nichts wurde hochgeladen.');
  } catch (e) {
    console.warn(e);
    daError = { msg: /password/i.test(e?.name || e?.message || '') ? 'Die PDF-Datei ist mit einem Passwort geschützt. Bitte ohne Passwort exportieren.' : 'Die Datei konnte nicht gelesen werden (' + (e?.message || e) + ').' };
  } finally { daBusy = false; render(); }
}
function daPlan() {
  const pi = planInfo(); if (!pi) return null;
  const n = pi.next;
  const offen = n ? n.items.filter(i => !i.done) : [];
  return { active: pi.active, planned: pi.planned, done: pi.done, overdue: pi.overdue, next: n ? { nr: n.nr, datum: n.datum, chf: offen.reduce((s, i) => s + (i.chf || 0), 0), offen: offen.length } : null };
}
function daRecommended() {
  try {
    if (etfUniversum.length) {
      const { mix } = currentMix();
      const out = (mix.lines || []).map(l => ({ ...l.etf, rolle: l.block }));
      if (mix.goldEtf) out.push({ ...mix.goldEtf, rolle: 'gold' });
      for (const e of state.settings.etfs) if (e.aktiv && e.isin && !out.some(o => String(o.isin || '').toUpperCase() === e.isin.toUpperCase())) out.push({ ...e, sixCcy: e.whg, rolle: e.rolle });
      for (const o of out) if (!o.index) { const u = etfUniversum.find(x => String(x.isin || '').toUpperCase() === String(o.isin || '').toUpperCase()); if (u && u.index) o.index = u.index; }
      if (out.length) return out;
    }
  } catch (e) { console.warn(e); }
  return state.settings.etfs.filter(e => e.aktiv && ['welt', 'schweiz', 'gold'].includes(e.rolle)).map(e => ({ ...e, sixCcy: e.whg, rolle: e.rolle }));
}
function daCtx() {
  let mixWeights = null;
  try { if (etfUniversum.length) mixWeights = currentMix().mix.weights || null; } catch (e) { console.warn(e); }
  return {
    targets: state.settings.targets, limits: state.settings.limits, prefs: G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS), mixWeights,
    recommended: daRecommended(), appEtfs: state.settings.etfs, universum: etfUniversum, lookCatalog, daData, plan: daPlan(),
    defence: (t, n) => defenceForTicker(t, n), viewLabel: v => (G.VIEW_OPTIONS.find(o => o.value === v) || {}).label || v || '–',
  };
}
const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtCHF(Math.abs(n || 0));
const gvCls = n => n > 0 ? 'pos-g' : n < 0 ? 'neg' : '';
function daFileButton(label, primary) {
  return '<label class="btn ' + (primary ? 'primary big' : 'ghost') + ' filebtn"><input type="file" id="saxoFile" accept="application/pdf,.pdf" hidden>' + label + '</label>';
}
function daErrorCard() {
  if (!daError) return '';
  const r = daError.rep; const SEC = { konto: 'Kontostand-Übersicht', bestand: 'Bestände', trans: 'Transaktionen', buch: 'Buchungsnachweis' };
  let h = '<section class="card alert"><div class="mb">' + pill('gelb', 'Nicht gespeichert') + '</div><p class="statement">' + esc(daError.msg) + '</p>';
  if (r) {
    h += '<p class="label">Das wurde erkannt</p><ul class="plain">'
      + '<li>' + (r.erkannt?.seiten || 0) + ' Seite(n); Abschnitte: ' + esc((r.erkannt?.abschnitte || []).map(s => SEC[s] || s).join(', ') || 'keiner') + '</li>'
      + '<li>' + (r.erkannt?.positionen || 0) + ' Position(en), ' + (r.erkannt?.transaktionen || 0) + ' Transaktion(en), ' + (r.erkannt?.buchungen || 0) + ' Buchung(en)</li>'
      + (r.kontostand?.end ? '<li>Kontowert ' + fmtCHF(r.kontostand.end.kontowert, 2) + '</li>' : '<li>Kein Kontowert gefunden</li>')
      + (r.warnungen || []).map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>';
  }
  h += '<p class="cap">Erwartet wird der Saxo-«Transaktions- und Saldenbericht» als PDF (Deutsch).</p></section>';
  return h;
}
function daMeter(x, planActive) {
  const lv = x.inBand ? 'gruen' : planActive ? 'grau' : 'gelb';
  const max = Math.max(60, (x.max || 0) + 5, Math.min(100, x.pct + 5));
  return '<div class="meter"><div class="mhead"><span>' + BLOCK_ICON[x.b] + ' <b>' + LABEL[x.b] + '</b></span><span class="num">' + fmtPct(x.pct, 0) + ' ' + pill(lv, x.inBand ? 'im Band' : planActive ? 'im Aufbau' : 'ausserhalb') + '</span></div>'
    + '<div class="mbar" role="img" aria-label="' + LABEL[x.b] + ' ' + fmtPct(x.pct, 0) + ', Ziel ' + x.target + ' Prozent"><span class="band" style="left:' + (x.min / max * 100) + '%;width:' + ((x.max - x.min) / max * 100) + '%"></span><span class="fill ' + lv + '" style="width:' + Math.min(100, x.pct / max * 100) + '%"></span><span class="tick" style="left:' + (x.target / max * 100) + '%"></span></div>'
    + '<p class="cap">Ziel ' + x.target + ' % · ' + term('band', 'Zielband') + ' ' + x.min + '–' + x.max + ' % · ' + fmtCHF(x.chf) + '</p></div>';
}
const DA_LV = { gut: 'gruen', teilweise: 'gelb', nein: 'rot', offen: 'grau' };
const DA_KS = { ok: ['✓', 'erfüllt'], teilweise: ['!', 'teilweise'], nein: ['✕', 'nicht erfüllt'], info: ['i', 'Information'] };
function daEtfCard(a) {
  let h = '<section class="card"><p class="label">ETF-Bewertung</p><p class="cap">Je ETF ein einfaches Urteil, gemessen an deinem Plan: Kosten, Grösse, Handelslinie, Struktur, Regionen, Überschneidung und Konzentration. Bewertungskennzahlen nur zur Einordnung.</p>';
  h += a.etfBewertung.map(e => {
    let x = '<div class="etfv"><div class="etfv-head"><b>' + esc(e.ticker || e.name) + '</b>' + pill(DA_LV[e.urteil], e.urteilText) + (e.vorschlag ? ' <span class="tag">Vorschlag der App</span>' : '') + '</div>'
      + '<p class="cap">' + esc(e.name) + ' · ' + fmtCHF(e.wert, 2) + (e.daten?.index ? ' · Index ' + esc(e.daten.index) : '') + '</p>'
      + '<ul class="plain etfv-why">' + e.gruende.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul>';
    if (e.alternativen.length) x += '<p class="note small">Passender zu deinem Plan: ' + e.alternativen.map(v => '<b>' + esc(v.ticker) + '</b> (' + esc(v.grund) + (v.ter != null ? ', TER ' + fmtNum(v.ter, 2) + ' %' : '') + (v.sixCcy ? ', SIX ' + esc(v.sixCcy) : '') + ')').join(', ') + '. Vorschläge der App zum Vergleich, keine Kauforder.</p>';
    if (e.kriterien.length) x += fach('<ul class="list compact">' + e.kriterien.map(k => '<li><span class="lvdot ' + (k.s === 'ok' ? 'gruen' : k.s === 'teilweise' ? 'gelb' : k.s === 'nein' ? 'rot' : 'todo') + '" aria-label="' + DA_KS[k.s][1] + '">' + DA_KS[k.s][0] + '</span><span class="grow"><b>' + esc(k.label) + (k.schaetzung ? ' <span class="tag">Schätzung</span>' : '') + '</b><span class="cap">' + esc(k.t) + (k.quelle ? ' Quelle: ' + (k.url ? '<a href="' + esc(k.url) + '" target="_blank" rel="noopener">' + esc(k.quelle) + '</a>' : esc(k.quelle)) + '.' : '') + '</span></span></li>').join('') + '</ul>'
      + '<p class="muted small">TER: ' + esc(e.daten?.terQuelle || '–') + '. Grösse: ' + esc(e.daten?.groesseQuelle || '–') + '. Bestände: ' + (e.daten?.top10Url ? '<a href="' + esc(e.daten.top10Url) + '" target="_blank" rel="noopener">' + esc(e.daten.top10Quelle || '') + '</a>' : esc(e.daten?.top10Quelle || '–')) + '.</p>', 'Details: alle Kriterien ' + (e.ticker || ''));
    return x + '</div>';
  }).join('');
  h += '<p class="cap">Urteil: «passt nicht», wenn die Regionen deiner Einstellung widersprechen oder zwei Kriterien klar verfehlt sind; «passt teilweise», wenn etwas nur teilweise passt. Regeln: Fonds ab CHF 1 Mrd., Kosten bis 0.02 Prozentpunkte über dem günstigsten vergleichbaren Vorschlag gelten als gleich. Daten: ' + esc(daData?.bewertung?.hinweis || '') + '</p></section>';
  return h;
}
function daTitelCard(a) {
  const t = a.titel; const mx = Math.max(...t.top.map(r => r.pct), t.limit + 1);
  let h = '<section class="card"><p class="label">Grösste Positionen <span class="tag">Schätzung</span></p><p class="statement small-s">Deine grössten Einzeltitel über alle ETF und direkt gehaltenen Aktien, in % deines investierten Kapitals (' + fmtCHF(t.invested, 2) + ').</p>';
  h += t.top.map((r, i) => '<div class="meter"><div class="mhead"><span>' + (i + 1) + '. <b>' + esc(r.name) + '</b>' + (r.pct > t.limit ? ' <span class="tag">über ' + t.limit + ' %</span>' : '') + (r.ruestung ? ' <span class="tag">Rüstungsbezug · nur Information</span>' : '') + '</span><span class="num">' + fmtPct(r.pct, 1) + ' · ' + fmtCHF(r.chf) + '</span></div><div class="mbar"><span class="fill ' + (r.pct > t.limit ? 'gelb' : 'gruen') + '" style="width:' + Math.min(100, r.pct / mx * 100).toFixed(1) + '%"></span><span class="tick" style="left:' + (t.limit / mx * 100).toFixed(1) + '%"></span></div><p class="cap">' + r.quellen.map(q => q.direkt ? 'direkt gehalten' : 'über ' + esc(q.ticker) + ' (' + fmtNum(q.gewicht, 2) + ' % des Fonds, Stand ' + esc(q.stand || '–') + ')').join(' + ') + '</p></div>').join('');
  h += '<p class="statement small-s">Abgedeckt: ' + fmtCHF(t.coveredChf) + ' = ' + fmtPct(t.coveragePct, 0) + ' deines investierten Kapitals sind mit den ausgewiesenen Titeln erklärt.</p>'
    + '<p class="cap">Gerechnet: Gewicht im ETF × dein ETF-Wert laut Bericht, plus direkt gehaltene Aktien. Je ETF zählen die zehn grössten Titel laut Factsheet; der Rest verteilt sich auf viele kleinere Titel, die das Factsheet nicht einzeln ausweist. Strich = deine Kernposition-Limite von ' + t.limit + ' %.'
    + (t.goldChf > 0 ? ' Gold (' + fmtPct(t.goldPct, 1) + ') ist kein Einzeltitel.' : '') + (t.ohne.length ? ' Ohne Bestandsdaten: ' + esc(t.ohne.join(', ')) + '.' : '') + ' Titel mit Rüstungsbezug sind nur Information, keine Kaufempfehlung.</p>';
  h += fach('<div class="tablewrap"><table><thead><tr><th>ETF</th><th class="r">Dein Wert</th><th class="r">Top 10 im Fonds</th><th class="r">davon erklärt</th><th>Stand · Quelle</th></tr></thead><tbody>' + t.perEtf.map(x => '<tr><td>' + esc(x.ticker) + '</td><td class="r">' + fmtCHF(x.wert, 2) + '</td><td class="r">' + fmtPct(x.top10Summe, 1) + '</td><td class="r">' + fmtCHF(x.chf, 2) + '</td><td>' + esc(x.stand || '–') + ' · ' + (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.quelle) + '</a>' : esc(x.quelle || '–')) + '</td></tr>').join('') + '</tbody></table></div>'
    + '<div class="tablewrap"><table><thead><tr><th>Titel</th><th class="r">CHF</th><th class="r">% investiert</th></tr></thead><tbody>' + t.rows.map(r => '<tr><td>' + esc(r.name) + '</td><td class="r">' + fmtNum(r.chf, 2) + '</td><td class="r">' + fmtPct(r.pct, 2) + '</td></tr>').join('') + '</tbody></table></div><p class="muted small">«fonds» = Bestandsliste des Fonds laut Anbieter; «index» = Index-Näherung laut Index-Factsheet. Stichtage je ETF verschieden.</p>', 'Details: alle erfassten Titel');
  return h + '</section>';
}
function vDepotAnalyse() {
  const da = state.depotAnalyse; const rep = da?.bericht;
  let h = '';
  if (daBusy) return '<section class="card one"><p class="label">Depot-Analyse</p><p class="statement">Der Bericht wird gelesen … Die Datei bleibt in diesem Browser.</p></section>';
  if (!rep) {
    h += daErrorCard();
    h += '<section class="card one"><p class="label">Depot-Analyse</p><h2>Was steckt wirklich in deinem Saxo-Depot?</h2><p class="statement">Lade deinen Saxo-Bericht als PDF. Die App vergleicht ihn mit deinem Plan: Cash, Bausteine, Regionen, Kosten und Aufbau.</p>'
      + daFileButton('PDF-Bericht wählen', true)
      + '<p class="cap">Erwartet: Saxo «Transaktions- und Saldenbericht» (PDF). Die Datei wird nur hier im Browser gelesen; nichts wird hochgeladen oder verschickt. Gespeichert wird nur das Ergebnis, die Kontonummer nur maskiert.</p></section>';
    h += fach('<p>Gelesen werden die Abschnitte Kontostand-Übersicht, Bestände, Transaktionen und Buchungsnachweis. Name und Adresse werden nicht übernommen. Die Analyse nutzt deine Ziele und Regionen-Einstellungen aus der App sowie datierte Factsheet-Daten. Nichts davon ist eine Kauf- oder Verkaufsempfehlung.</p>');
    return h;
  }
  const a = DA.analyseReport(rep, daCtx());
  const o = a.overview; const pi = daPlan(); const planActive = !!pi?.active;
  h += daErrorCard();
  // 1) Überblick
  h += '<section class="card one"><p class="label">Depot-Analyse · investiert laut Saxo, Stand ' + fmtDate(o.stichtag) + '</p><div class="big hero-amt">' + fmtCHF(o.invested, 2) + '</div>'
    + '<p class="statement">' + a.positions.length + ' Position' + (a.positions.length === 1 ? '' : 'en') + '. Alle Prozente unten beziehen sich auf dieses investierte Kapital, ohne Cash.</p>'
    + '<ul class="list compact">' + a.positions.map(p => '<li><span class="grow"><b>' + esc(p.ticker || p.name) + ' <span class="tag b-' + (p.cls.baustein === 'obligationen' ? 'liq' : p.cls.baustein) + '">' + esc(LABEL[p.cls.baustein] || 'Obligationen') + '</span></b><span class="cap">' + esc(p.name) + ' · ' + fmtNum(p.menge, p.menge % 1 ? 3 : 0) + ' Stück</span></span><span class="val">' + fmtCHF(p.wert, 2) + '<span class="cap ' + gvCls(p.gv) + '">' + sgn(p.gv) + (p.pct != null ? ' (' + fmtPct(p.pct, 2) + ')' : '') + '</span></span></li>').join('') + '</ul>'
    + '<p class="cap">Gewinn/Verlust der Positionen: <b class="' + gvCls(o.gvPositionen) + '">' + sgn(o.gvPositionen) + '</b>' + (o.gvKonto != null ? ' · Konto inkl. Kosten: <b class="' + gvCls(o.gvKonto) + '">' + sgn(o.gvKonto) + '</b>' : '') + '</p>'
    + '<p class="cap">Bericht ' + esc(rep.berichtsart || 'Saxo') + ', Zeitraum ' + fmtDate(o.zeitraum?.von) + '–' + fmtDate(o.zeitraum?.bis) + ', erstellt am ' + fmtDate(o.generiert) + (rep.konto ? ' · Konto ' + esc(rep.konto) : '') + '</p></section>';
  // 2) Was auffällt
  h += '<section class="card flat"><p class="label">Was auffällt</p>' + (a.flags.length ? '<ul class="list">' + a.flags.map(f => '<li><span class="lvdot ' + (f.level === 'info' ? 'todo' : f.level) + '" aria-label="' + esc(f.level === 'info' ? 'Hinweis' : (LV[f.level] || LV.todo)[1]) + '">' + (f.level === 'info' ? 'i' : (LV[f.level] || LV.todo)[0]) + '</span><span class="grow"><b>' + esc(f.titel) + (f.schaetzung ? ' <span class="tag">Schätzung</span>' : '') + '</b><span class="cap">' + esc(f.text) + '</span></span></li>').join('') + '</ul>' : '<p class="muted">Nichts Auffälliges gegenüber deinem Plan.</p>') + '</section>';
  // ETF-Bewertung (v15)
  if (a.etfBewertung.length) h += daEtfCard(a);
  // Grösste Positionen (v15)
  if (a.titel.rows.length) h += daTitelCard(a);
  // 3) Abgleich mit dem Plan
  h += '<section class="card"><p class="label">Abgleich mit deinem Plan</p>' + a.bausteine.map(x => daMeter(x, planActive)).join('')
    + '<p class="cap">Anteile vom investierten Kapital (' + fmtCHF(a.bausteineBasis.invested, 2) + '), Liquidität bleibt vorerst draussen. Ziele ohne Liquidität umgerechnet: dein Ziel ÷ (100 − ' + a.bausteineBasis.liqTarget + ' % Liquidität), z. B. Basisplan ' + state.settings.targets.basis.target + ' % → ' + fmtNum(a.bausteine[0].target, 1) + ' %. Einordnung: ' + a.positions.map(p => esc(p.ticker || p.name) + ' → ' + esc(LABEL[p.cls.baustein] || p.cls.baustein) + ' (' + esc(p.cls.quelle) + ')').join('; ') + '.</p></section>';
  // Regionen
  const R0 = a.regions;
  if (R0.equity > 0) {
    const eu = R0.europa;
    h += '<section class="card"><p class="label">' + term('lookthrough', 'Regionen deiner Aktien') + ' <span class="tag">Schätzung</span></p>'
      + R0.items.map(x => '<div class="meter"><div class="mhead"><span>' + esc(x.label) + '</span><span class="num">' + fmtPct(x.pct, 1) + ' · ' + fmtCHF(x.chf) + '</span></div><div class="mbar"><span class="fill ' + (x.key === 'rest' || x.key === 'unbekannt' ? 'grau' : 'gruen') + '" style="width:' + Math.min(100, x.pct) + '%"></span></div></div>').join('')
      + '<p class="statement small-s">Europa ohne Schweiz: ' + (eu.maxPct > eu.minPct + 0.05 ? 'mindestens ' + fmtPct(eu.minPct, 1) + ', höchstens ' + fmtPct(eu.maxPct, 1) : fmtPct(eu.minPct, 1)) + ' deiner Aktien (' + fmtCHF(eu.minChf) + (eu.maxChf > eu.minChf + 1 ? '–' + fmtCHF(eu.maxChf) : '') + '). Deine Einstellung: ' + esc(daCtx().viewLabel(G.normalizePrefs(state.geniusPrefs || G.DEFAULT_PREFS).regionen.europa)) + '.</p>'
      + '<p class="cap">Grundlage: ' + R0.sources.map(s => esc(s.titel) + ': ' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.quelle) + '</a>' : esc(s.quelle))).join('; ') + (R0.sources.length ? '. ' : '') + 'Schweizer ETF zählen zu 100 % Schweiz. «Nicht aufgeteilt» ist der Rest, den das Factsheet nicht nach Ländern ausweist.</p>'
      + fach('<div class="tablewrap"><table><thead><tr><th>Region (Block des Mix)</th><th class="r">Ist</th><th class="r">Ziel im Mix</th><th>Deine Einstellung</th></tr></thead><tbody>' + R0.vsTarget.map(v => '<tr><td>' + esc(v.label) + '</td><td class="r">' + fmtPct(v.ist, 1) + '</td><td class="r">' + (v.ziel != null ? fmtPct(v.ziel, 1) : '–') + '</td><td>' + esc(daCtx().viewLabel(v.einstellung)) + '</td></tr>').join('') + (R0.restPct > 0 ? '<tr><td>Nicht aufgeteilt</td><td class="r">' + fmtPct(R0.restPct, 1) + '</td><td class="r">–</td><td></td></tr>' : '') + '</tbody></table></div><p class="muted small">Ist = Anteil an deinen Aktien laut Bericht (Basisplan + Eigene Ideen), aufgeschlüsselt mit den Länderanteilen der Factsheets. «Ziel im Mix» = Aktien-Basisplan des Fundament-Genius (Mix neu rechnen). Abgedeckt: ' + fmtPct(R0.coveragePct, 0) + ' der Aktien. ' + esc(a.positions.map(p => p.lt.hinweis).filter(Boolean).join(' ')) + '</p>', 'Details: Ist gegen Ziel je Region')
      + '</section>';
  }
  // 3) Kosten
  const k = a.costs;
  if (k.volumen > 0 || k.gebucht > 0) {
    h += '<section class="card"><p class="label">Kosten</p><div class="big">' + (k.pct != null ? fmtPct(k.pct, 2) : '–') + '</div><p class="statement">' + fmtCHF(k.gebucht, 2) + ' Gebühren auf ' + fmtCHF(k.volumen, 2) + ' gehandelt.</p>'
      + '<ul class="plain"><li>Kommission ' + fmtCHF(k.kommission, 2) + '</li><li>Umsatzabgabe Inland ' + fmtCHF(k.stempelInland, 2) + '</li><li>Umsatzabgabe Ausland ' + fmtCHF(k.stempelAusland, 2) + '</li>' + (k.andere ? '<li>Weitere Gebühren ' + fmtCHF(k.andere, 2) + '</li>' : '') + '</ul>'
      + (k.fxKosten != null ? '<p class="note"><b>Währungsumrechnung: etwa ' + fmtCHF(k.fxKosten, 2) + '</b> <span class="tag">Schätzung</span><br>Das sind ' + fmtPct(k.fxPct, 2) + ' der Käufe in Fremdwährung. Gerechnet als «Gesamtkosten» minus «gebuchte Kosten» im Bericht; passt zur Saxo-Umrechnungsgebühr von höchstens ' + fmtNum(daData?.saxoFx?.pct ?? 0.25, 2) + ' %.</p>' : '')
      + '<p class="cap">Prozent = gebuchte Kosten ÷ Handelsvolumen (Betrag der Käufe und Verkäufe ohne Kosten). Quelle: Buchungsnachweis und Transaktionen im Bericht.</p>'
      + fach('<div class="tablewrap"><table><thead><tr><th>Datum</th><th>Titel</th><th>Art</th><th class="r">Volumen</th><th class="r">Kosten</th><th class="r">%</th><th class="r">Gesamtkosten</th></tr></thead><tbody>' + k.trades.map(t => '<tr><td>' + fmtDate(t.datum) + '</td><td>' + esc(t.instrument || '–') + '</td><td>' + esc(t.art) + ' ' + fmtNum(t.menge) + (t.ccy ? ' · ' + esc(t.ccy) : '') + '</td><td class="r">' + fmtCHF(t.gross, 2) + '</td><td class="r">' + fmtCHF(t.kosten, 2) + '</td><td class="r">' + fmtPct(t.pct, 2) + '</td><td class="r">' + fmtCHF(t.gesamtkosten, 2) + '</td></tr>').join('') + '</tbody></table></div>'
        + k.fxTrades.map(f => '<p class="muted small"><b>' + esc(f.instrument || f.ccy) + ':</b> gebuchter Umrechnungskurs ' + fmtNum(f.fx, 4) + ' (' + fmtDate(f.datum) + ')' + (f.posFx ? ', Bewertungskurs im Bestand ' + fmtNum(f.posFx, 4) + ' (' + fmtDate(f.posFxDatum) + '): ' + (f.vsPosPct > 0 ? '+' : '') + fmtNum(f.vsPosPct, 2) + ' %. ' + (f.vsPosAussagekraeftig ? 'Gleicher Tag: die Differenz ist eine grobe Schätzung des Aufschlags.' : 'Die beiden Kurse stammen von verschiedenen Tagen; die Differenz ist vor allem Marktbewegung und taugt hier nicht als Spread-Schätzung.') : '') + (f.mid ? ' Rückgerechneter Mittelkurs bei 0.25 % Aufschlag: ' + fmtNum(f.mid, 4) + ' (Schätzung).' : '') + ' Mehrkosten laut Bericht: ' + fmtCHF(f.extra, 2) + ' = ' + fmtPct(f.extraPct, 2) + '.</p>').join('')
        + '<p class="muted small">' + esc(daData?.stempel?.text || '') + ' Quelle: ' + esc(daData?.stempel?.quelle || '–') + '. ' + esc(daData?.saxoFx?.text || '') + '</p>', 'Details: Kosten je Transaktion')
      + '</section>';
  }
  // 4) Aufbau-Fortschritt
  const au = a.aufbau;
  if (pi) {
    const p0 = au.anteilVomPlan != null ? Math.min(100, au.anteilVomPlan) : 0;
    h += '<section class="card"><p class="label">Aufbau</p><p class="statement">' + (au.investiertNetto != null ? 'Laut Bericht investiert: ' + fmtCHF(au.investiertNetto, 2) + (pi.planned > 0 ? ' von ' + fmtCHF(pi.planned) + ' im Aufbauplan (' + fmtPct(au.anteilVomPlan, 0) + ').' : '.') : 'Im Bericht stehen keine Käufe.') + '</p>'
      + '<div class="progress"><div style="width:' + p0.toFixed(1) + '%"></div></div>'
      + '<p class="cap">In der App abgehakt: ' + fmtCHF(pi.done) + '. ' + (pi.next ? 'Als Nächstes laut Plan: Tranche ' + pi.next.nr + ' am ' + fmtDate(pi.next.datum) + (pi.overdue ? ' (fällig)' : '') + ', ' + fmtCHF(pi.next.chf) + ' auf ' + pi.next.offen + ' ETF.' : 'Der Aufbauplan ist abgeschlossen.') + '</p>'
      + '<a class="btn" href="#depot/aufbau">' + (pi.next ? 'Zur Checkliste' : 'Zum Aufbauplan') + '</a></section>';
  } else {
    h += '<section class="card"><p class="label">Aufbau</p><p class="statement">Noch kein Aufbauplan in der App.' + (au.investiertNetto != null ? ' Laut Bericht netto investiert: ' + fmtCHF(au.investiertNetto, 2) + '.' : '') + '</p><p class="cap">Der Aufbauplan verteilt das Kapital in Tranchen auf die vier Bausteine.</p><a class="btn" href="#depot/aufbau">Aufbauplan ansehen</a></section>';
  }
  // 5) Übernehmen und Verwalten
  const prev = DA.planImport(rep, state, daCtx());
  h += '<section class="card one"><p class="label">In Mein Depot übernehmen</p>' + (prev.nichts ? '<div class="mb">' + pill('gruen', 'Übernommen') + '</div><p class="muted">Positionen, Liquidität und Käufe aus diesem Bericht sind in der App.</p>' : '<p class="muted">Positionen und Käufe aus dem Bericht in die App übernehmen (inkl. Barguthaben als Liquidität). Du siehst vorher, was sich ändert; doppelt wird nichts angelegt.</p><button type="button" class="btn primary big" data-action="da-import">Vorschau ansehen</button>')
    + '<div class="btns">' + daFileButton('Neuen Bericht laden', false) + '<button type="button" class="btn ghost danger" data-action="da-delete">Bericht löschen</button></div>'
    + '<p class="cap">Gelesen am ' + (rep.geladenAm ? new Date(rep.geladenAm).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–') + ' in diesem Browser. Gespeichert ist nur das Ergebnis (localStorage), keine PDF-Datei.</p></section>';
  // Details
  const checks = rep.checks || [];
  h += fach('<h4>Konto laut Bericht</h4><p class="muted small">Kontowert ' + fmtCHF(o.kontowert, 2) + ' (davon Cash ' + fmtCHF(o.cash, 2) + (o.einlagen != null ? '; Einzahlungen im Zeitraum ' + fmtCHF(o.einlagen, 2) : '') + '). Die Analyse lässt das Cash vorerst draussen.</p><h4>Positionen laut Bericht</h4><div class="tablewrap"><table><thead><tr><th>Titel</th><th>Symbol · ISIN</th><th class="r">Menge</th><th class="r">Einstand</th><th class="r">Kurs</th><th class="r">Umr.</th><th class="r">G/V</th><th class="r">Marktwert CHF</th></tr></thead><tbody>' + a.positions.map(p => '<tr><td>' + esc(p.name) + '</td><td>' + esc([p.symbol, p.isin].filter(Boolean).join(' · ')) + '</td><td class="r">' + fmtNum(p.menge, p.menge % 1 ? 3 : 0) + '</td><td class="r">' + fmtNum(p.einstand, 4) + ' ' + esc(p.ccy || '') + '</td><td class="r">' + fmtNum(p.kurs, 4) + '</td><td class="r">' + fmtNum(p.fx, 4) + '</td><td class="r ' + gvCls(p.gv) + '">' + fmtNum(p.gv, 2) + '</td><td class="r">' + fmtNum(p.wert, 2) + '</td></tr>').join('') + '</tbody></table></div>'
    + '<h4>Transaktionen</h4><div class="tablewrap"><table><thead><tr><th>Datum</th><th>Ereignis</th><th>Titel</th><th class="r">Betrag CHF</th><th class="r">Kosten</th></tr></thead><tbody>' + (rep.transaktionen || []).map(t => '<tr><td>' + fmtDate(t.datum) + '</td><td>' + esc(t.ereignis || t.art) + '</td><td>' + esc(t.instrument || t.produkt || '–') + '</td><td class="r">' + fmtNum(t.betrag, 2) + '</td><td class="r">' + fmtNum(t.kosten, 2) + '</td></tr>').join('') + '</tbody></table></div>'
    + '<h4>Buchungsnachweis</h4><div class="tablewrap"><table><thead><tr><th>Typ</th><th class="r">Gesamt CHF</th></tr></thead><tbody>' + (rep.buchungen || []).map(b => '<tr><td>' + esc(b.typ || b.art) + '</td><td class="r">' + fmtNum(b.gesamt, 2) + '</td></tr>').join('') + '</tbody></table></div>'
    + '<h4>Kontrollsummen</h4><ul class="plain">' + checks.map(c => '<li>' + (c.ok ? '✓' : '✕') + ' ' + esc(c.text) + '</li>').join('') + (rep.warnungen || []).map(w => '<li>! ' + esc(w) + '</li>').join('') + '</ul>'
    + '<p class="muted small">Erkannt: ' + (rep.erkannt?.seiten || 0) + ' Seiten, ' + (rep.erkannt?.positionen || 0) + ' Positionen, ' + (rep.erkannt?.transaktionen || 0) + ' Transaktionen, ' + (rep.erkannt?.buchungen || 0) + ' Buchungen' + ((rep.erkannt?.andere || []).length ? '; weitere Abschnitte (nicht ausgewertet): ' + esc(rep.erkannt.andere.join(', ')) : '') + '. Alle Zahlen aus dem Bericht; Regionen sind Schätzungen aus Factsheets (Quelle und Stand oben). Keine Anlageberatung.</p>', 'Details: Bericht, Kontrollsummen');
  return h;
}
function daImportDialog() {
  const rep = state.depotAnalyse?.bericht; if (!rep) return;
  const p = DA.planImport(rep, state, daCtx());
  const AC = { neu: ['gruen', 'neu'], aktualisieren: ['gelb', 'ändern'], gleich: ['grau', 'gleich'] };
  let h = '<form id="daImportForm" class="form"><h2>In Mein Depot übernehmen</h2><p class="muted">Stand des Berichts: ' + fmtDate(rep.stichtag) + '. Kurse werden nur übernommen, wenn sie nicht neuer in der App stehen.</p>';
  h += '<div class="tablewrap"><table class="da-prev"><thead><tr><th>Titel</th><th class="r">Stück</th></tr></thead><tbody>' + p.rows.map(r => '<tr><td><div class="da-prev-tags">' + pill(AC[r.action][0], AC[r.action][1]) + (r.action === 'neu' ? ' <span class="tag b-' + r.pos.baustein + '">' + LABEL[r.pos.baustein] + '</span>' : '') + '</div>' + esc(r.p.name) + '<br><span class="muted small">' + esc([r.p.isin, r.p.ticker].filter(Boolean).join(' · ')) + '</span>' + (r.action === 'neu' ? '<br><span class="muted small">Baustein: ' + esc(r.cls.quelle) + '</span>' : '<br><span class="muted small">Baustein bleibt</span>') + (r.mehrfach ? '<br><span class="muted small">In der App auf ' + r.updates.length + ' Positionen verteilt; die Aufteilung bleibt.</span>' : '') + '</td><td class="r">' + (r.action === 'neu' ? fmtNum(r.pos.stueck, 3).replace(/\.000$/, '') : r.updates.map(u => fmtNum(u.from, 3).replace(/\.000$/, '') + ' → ' + fmtNum(u.to, 3).replace(/\.000$/, '')).join('<br>')) + '</td></tr>').join('') + '</tbody></table></div>';
  if (p.untouched.length) h += '<p class="muted small">Nicht im Bericht, bleiben unverändert: ' + p.untouched.map(x => esc(x.titel)).join(', ') + '.</p>';
  if (p.liquiditaet) h += '<label class="check"><input type="checkbox" name="liq" ' + (p.liquiditaet.gleich ? 'disabled' : 'checked') + '> Liquidität auf das Barguthaben laut Bericht setzen: ' + fmtCHF(p.liquiditaet.von, 2) + ' → ' + fmtCHF(p.liquiditaet.nach, 2) + ' (Quelle: Saxo-Bericht vom ' + fmtDate(p.liquiditaet.stichtag) + ')' + (p.liquiditaet.gleich ? ' (schon gleich)' : '') + '</label>';
  h += '<label class="check"><input type="checkbox" name="tx" ' + (p.txNeu.length ? 'checked' : 'disabled') + '> ' + p.txNeu.length + ' Käufe/Verkäufe übernehmen (für Umsatz und Steuer-Ampel)' + (p.txAlt ? '; ' + p.txAlt + ' schon vorhanden' : '') + '</label>';
  if (Object.keys(p.fxNeu).length) h += '<p class="muted small">Fehlende Wechselkurse aus dem Bericht: ' + Object.entries(p.fxNeu).map(([c, v]) => '1 ' + esc(c) + ' = ' + fmtNum(v, 4) + ' CHF').join(', ') + '.</p>';
  h += '<p class="muted small">Baustein, Thema und Kategorie kannst du danach unter Positionen anpassen.</p><div class="btns"><button class="btn primary" type="submit">' + (p.nichts ? 'Alles schon übernommen' : 'Übernehmen') + '</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>';
  openDialog(h);
}
function daImportApply(form) {
  const rep = state.depotAnalyse?.bericht; if (!rep) return closeDialog();
  const fd = new FormData(form);
  const p = DA.planImport(rep, state, daCtx());
  const res = DA.applyImport(state, p, { liquiditaet: !!fd.get('liq'), transaktionen: !!fd.get('tx') });
  state.depotAnalyse.importiert = { datum: today(), stichtag: rep.stichtag };
  closeDialog(); persist();
  toast(res.neu + ' neu, ' + res.aktualisiert + ' geändert' + (res.transaktionen ? ', ' + res.transaktionen + ' Käufe' : '') + '.');
}

// ---------- Ideen ----------
function vIdeen(r) {
  const wn = (state.watchlist || []).length;
  const defs = R.IDEEN.map(d => d.slug === 'merkliste' ? { ...d, label: `Merkliste${wn ? ` (${wn})` : ''}` } : d);
  const cur = r.sub === 'entdecken' ? 'entdecken' : r.sub === 'merkliste' ? 'merkliste' : '';
  const tabs = segTabs('ideen', defs, cur, 'Ideen');
  if (r.sub === 'entdecken') {
    const html = vEntdecken();
    const p = hashPath();
    if (p.themeId) return [retitle(html, r.key, p.ideaId ? ['#ideen/entdecken/' + encodeURIComponent(p.themeId), 'Thema'] : ['#ideen/entdecken', 'Entdecken']), 'Entdecken · Ideen'];
    return [screenHead('Ideen', r.key) + tabs + stripHead(html), 'Entdecken · Ideen'];
  }
  if (r.sub === 'merkliste') return [screenHead('Ideen', r.key) + tabs + vMerkliste(), 'Merkliste · Ideen'];
  const p = hashPath();
  const html = vThemen();
  if (!p.themeId) return [screenHead('Ideen', r.key) + tabs + stripHead(html), 'Ideen'];
  let out = retitle(html, r.key, p.ideaId ? ['#ideen/' + encodeURIComponent(p.themeId), 'Thema'] : ['#ideen', 'Ideen']);
  if (p.ideaId) {
    const th = Ideas.findTheme(ideasData, p.themeId); const idea = Ideas.findIdea(th, p.ideaId);
    if (idea) {
      const def = defenceForTicker(idea.ticker, idea.name);
      out += `<section class="card buybar">${def ? `<p class="defence-mini"><b>${esc(Ent.DEFENCE_RULE)}</b> ${esc(def)}</p>` : ''}<div class="stack"><button type="button" class="btn ${def ? 'ghost' : 'primary big'}" data-action="kauf-start" data-src="idee" data-key="${esc(th.id + '/' + idea.id)}">${def ? 'Trotzdem prüfen (Rüstungsnähe)' : 'Kauf erfassen'}</button><button type="button" class="btn ghost" data-action="jl-new" data-typ="nein">Ablehnen (Scoreboard)</button></div></section>`;
    }
  }
  return [out, 'Ideen'];
}
function defenceForTicker(ticker, name) {
  if (!entdeckenData) return null;
  for (const th of entdeckenData.themes || []) {
    const st = Ent.findStock(th, ticker) || (name ? Ent.allStocks(th).find(s => (s.name || '').toLowerCase() === String(name).toLowerCase()) : null);
    if (st && Ent.isDefenceExposure(st)) return Ent.defenceNote(st);
  }
  return null;
}
function vMerkliste() {
  const list = state.watchlist || [];
  if (!list.length) return `<section class="card one"><p class="statement">Noch nichts gemerkt.</p><p class="muted">Tippe bei einer Idee auf den Stern ☆, dann erscheint sie hier.</p><a class="btn primary" href="#ideen">Themen ansehen</a></section>`;
  const rows = list.map(key => {
    const parts = String(key).split('/');
    if (parts[0] === 'entdecken') {
      const th = entdeckenData && Ent.findTheme(entdeckenData, parts[1]); const st = th && Ent.findStock(th, parts[2]);
      return { key, name: st?.name || parts[2], sub: th ? th.name.split(' (')[0] + ' · Entdecken' : 'Entdecken', href: '#ideen/entdecken/' + encodeURIComponent(parts[1]) + '/' + encodeURIComponent(parts[2]) };
    }
    const th = Ideas.findTheme(ideasData, parts[0]); const idea = Ideas.findIdea(th, parts[1]);
    return { key, name: idea ? (idea.kurzname || idea.name) : key, sub: th ? th.name.split(' (')[0] : '', href: '#ideen/' + encodeURIComponent(parts[0]) + (parts[1] ? '/' + encodeURIComponent(parts[1]) : '') };
  });
  return `<section class="card flat"><ul class="list">${rows.map(x => `<li class="with-star"><a href="${x.href}"><span class="grow"><b>${esc(x.name)}</b><span class="cap">${esc(x.sub)}</span></span><span class="chev">›</span></a><button type="button" class="star on" data-action="star" data-key="${esc(x.key)}" aria-label="Von der Merkliste nehmen">★</button></li>`).join('')}</ul></section>`;
}

// ---------- Verstehen ----------
const V_ICON = { lage: '☁️', risiko: '🛡️', ziel: '🎯', durchblick: '🔍', rueckblick: '🪞', journal: '📓', steuern: '🧾', brief: '✉️' };
const V_SUB = { lage: 'Was die Märkte gerade bewegt', risiko: 'Was in einem schlechten Jahr weg sein könnte', ziel: () => `Dein Ziel: ${fmtCHF(state.settings.vermoegenZiel || 500000)}`, durchblick: 'Regionen und grösste Firmen in deinen ETF', rueckblick: 'Wie ist es gelaufen, was hat ein Nein gekostet?', journal: 'Deine Entscheide, Reviews und der Verhaltens-Spiegel', steuern: 'Kosten und Steuer-Ampel nach Kreisschreiben 36', brief: 'Drei Dinge für diesen Monat, drucken oder als PDF' };
function vVerstehen(r) {
  if (r.sub === 'karte' || r.parts[1] === 'karte') return vKarte();
  if (!r.sub) {
    const ctx = analyseCtx();
    const num = slug => {
      const p = ['risiko', 'ziel', 'durchblick', 'rueckblick', 'steuern'].includes(slug) ? AU.plain(ctx, slug) : null;
      if (slug === 'risiko') return p ? fmtCHF(p.value) : '';
      if (slug === 'ziel') return p ? `${p.value} von 10` : '';
      if (slug === 'durchblick') return p ? `${AU.REGION_LABEL[p.region] || p.region} ${p.value} %` : '';
      if (slug === 'rueckblick') return p ? (p.value >= 0 ? '+' : '−') + fmtCHF(Math.abs(p.value)).replace('CHF ', 'CHF ') : '';
      if (slug === 'journal') return String((state.journal?.entries || []).length);
      if (slug === 'steuern') return p ? pill(p.level, (LV[p.level] || LV.grau)[0] === '✓' ? 'ok' : (LV[p.level] || LV.grau)[1]) : '';
      return '';
    };
    const sub = slug => slug === 'lage' && lageData?.leitSatz ? firstSentence(lageData.leitSatz, 90) : (typeof V_SUB[slug] === 'function' ? V_SUB[slug]() : V_SUB[slug]);
    let h = screenHead('Verstehen', 'verstehen', { lead: 'Warum sagt dir die App etwas? Hier steht es in Klartext.' });
    h += `<div class="big-tiles">${R.VERSTEHEN.map(v => `<a class="big-tile" href="#verstehen/${v.slug}"><span class="ico" aria-hidden="true">${V_ICON[v.slug]}</span><span class="grow"><b>${esc(v.label)}</b><span class="cap">${esc(sub(v.slug) || '')}</span></span><span class="n">${num(v.slug)}</span></a>`).join('')}</div>`;
    h += `<section class="card flat"><ul class="list"><li><a href="#mix"><span class="grow"><b>Mix neu rechnen</b><span class="cap">Fundament-Genius: Fragen, Vorschlag, übernehmen</span></span><span class="chev">›</span></a></li><li><a href="#verstehen/karte"><span class="grow"><b>Wo ist mein altes Feature?</b><span class="cap">Karte alt → neu</span></span><span class="chev">›</span></a></li></ul></section>`;
    return [h, 'Verstehen'];
  }
  const v = R.VERSTEHEN.find(x => x.slug === r.sub);
  const crumb = ['#verstehen', 'Verstehen'];
  if (r.sub === 'lage') {
    const h = screenHead('Lage', r.key, { crumb }) + `<section class="card one"><p class="label">Lagebild${lageData?.stand ? ' · Stand ' + esc(lageData.stand) : ''}</p><p class="statement">${esc(lageData?.leitSatz || 'Das Lagebild lädt …')}</p><a class="btn primary big" href="#mix">Mix neu rechnen</a></section>` + stripHead(vLage());
    return [h, 'Lage · Verstehen'];
  }
  const ctx = analyseCtx();
  const body = AU.page(ctx, { embedded: true });
  let hero = '';
  const p = AU.plain(ctx, r.sub);
  if (r.sub === 'risiko' && p) hero = `<section class="card one"><p class="label">In einem schlechten Jahr</p><div class="big">${fmtCHF(p.value)}</div><p class="statement">${esc(p.satz)}</p>${pill(p.level, p.level === 'rot' ? `Mehr als deine Toleranz von ${fmtPct(-p.tol, 0)}` : 'Innerhalb deiner Toleranz')}<p class="cap">${esc(p.sub)} Fachbegriff: ${term('cvar', 'CVaR 95 %')}<span class="fach-only inline"> = ${fmtPct(p.cvarPct)} · ${term('var', 'VaR 95 %')} = ${fmtPct(p.varPct)} · Volatilität ${fmtPct(p.vol * 100)}</span></p></section>`;
  if (r.sub === 'ziel' && p) hero = `<section class="card one"><p class="label">${term('mc', 'Szenario-Rechnung')}</p><div class="big">${p.value} von 10</div><p class="statement">${esc(p.satz)}</p>${pill(p.level, p.level === 'gruen' ? 'Gut möglich' : p.level === 'gelb' ? 'Knapp' : 'Unwahrscheinlich')}<p class="cap">${esc(p.sub)}<span class="fach-only inline"> Wahrscheinlichkeit ${fmtPct(p.p * 100, 0)}.</span></p></section>`;
  if (r.sub === 'durchblick' && p) hero = `<section class="card one"><p class="label">${term('lookthrough', 'Durchblick')}</p><div class="big">${p.value} %</div><p class="statement">${esc(p.satz)}</p>${p.list.map(x => `<div class="meter"><div class="mhead"><span>${esc(x.label)}</span><span class="num">${fmtPct(x.pct, 0)}</span></div><div class="mbar"><span class="fill gruen" style="width:${Math.min(100, x.pct)}%"></span></div></div>`).join('')}<p class="cap">${esc(p.sub)}</p></section>`;
  if (r.sub === 'rueckblick' && p) hero = `<section class="card one"><p class="label">Wert gegen Einstand</p><div class="big">${p.value >= 0 ? '+' : '−'}${fmtCHF(Math.abs(p.value))}</div><p class="statement">${esc(p.satz)}</p><p class="cap">${esc(p.sub)} Fachbegriff: ${term('xirr', 'XIRR')}<span class="fach-only inline"> · einfache Rendite ${fmtPct(p.pct)}</span></p></section>`;
  if (r.sub === 'steuern' && p) hero = `<section class="card one"><p class="label">Steuer-Ampel</p><div class="mb">${pill(p.level, p.level === 'gruen' ? 'Kriterien erfüllt' : p.level === 'grau' ? 'Angaben fehlen' : 'Ein Kriterium wackelt')}</div><p class="statement">${esc(p.satz)}</p><p class="cap">${esc(p.sub)} ${term('ks36', 'KS 36')}</p></section>`;
  if (r.sub === 'journal') {
    const n = (state.journal?.entries || []).length;
    hero = `<section class="card one"><p class="label">Journal</p><div class="big">${n}</div><p class="statement">${n ? `${n} festgehaltene Entscheid${n === 1 ? '' : 'e'}. Fällige Reviews erscheinen auf «Heute».` : 'Noch keine Entscheide festgehalten.'}</p><button type="button" class="btn primary big" data-action="kauf-start" data-src="frei">Kauf erfassen</button></section>`;
  }
  const wrapped = ['risiko', 'ziel', 'durchblick', 'rueckblick'].includes(r.sub) && hero ? fach(body, 'Details: Rechenweg, Szenarien, Tabellen') : body;
  return [screenHead(esc(v?.label || 'Verstehen'), r.key, { crumb }) + hero + wrapped, (v?.label || 'Verstehen') + ' · Verstehen'];
}
function vKarte() {
  let h = screenHead('Wo ist was?', 'verstehen/karte', { crumb: ['#verstehen', 'Verstehen'], lead: 'Vier Bereiche statt neun. Kein Feature ist verloren gegangen.' });
  h += `<section class="card flat"><ul class="list">${SITEMAP.map(row => `<li><a href="${row.href}"><span class="grow"><b>${esc(row.alt)}</b><span class="cap">→ ${esc(row.neu)}. ${esc(row.wie)}</span></span><span class="chev">›</span></a></li>`).join('')}</ul></section>`;
  return [h, 'Karte · Verstehen'];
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
  return html;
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
  location.hash = '#depot/aufbau';
}

// ---------- Ablauf «Kauf erfassen» (4 Schritte) ----------
function ideaForDraft(d) {
  if (!d) return null;
  if (d.src === 'ent' && entdeckenData) { const { theme, stock } = EntUI.lookup(entdeckenData, d.themeId, d.symbol); return stock ? Ent.asIdea(stock, theme) : null; }
  if (d.src === 'idee') return AU.findIdeaFromKey(ideasData, d.ideaKey);
  return null;
}
function startKauf(src, key, theme, symbol, navigate = true) {
  const d = { src, amount: null, expectation: '', preMortem: '', ack: false, date: today(), titel: '', isin: '', ticker: '', kategorie: '', defence: null, ideaKey: null, themeId: null, symbol: null };
  if (src === 'ent' && entdeckenData) {
    const { theme: th, stock } = EntUI.lookup(entdeckenData, theme, symbol);
    if (stock) {
      const idea = Ent.asIdea(stock, th);
      Object.assign(d, { themeId: theme, symbol, titel: idea.name, isin: idea.isin || '', ticker: idea.yahooTicker || idea.ticker || '', kategorie: idea.category || '', defence: Ent.isDefenceExposure(stock) ? Ent.defenceNote(stock) : null, ideaKey: Ent.stockKey(theme, stock), thema: th.name });
    }
  } else if (src === 'idee') {
    const idea = AU.findIdeaFromKey(ideasData, key);
    const th = Ideas.findTheme(ideasData, String(key).split('/')[0]);
    if (idea) Object.assign(d, { ideaKey: key, titel: idea.kurzname || idea.name, isin: idea.isin || '', ticker: idea.ticker || '', yahooTicker: idea.yahooTicker || '', kategorie: idea.category || idea.kategorie || '', defence: defenceForTicker(idea.ticker, idea.name), thema: th?.name || '' });
  }
  ui().kaufEntwurf = d; save(state);
  if (!navigate) return d;
  if (location.hash === '#kauf/1') render(); else location.hash = '#kauf/1';
  return d;
}
function kaufLimit(d) {
  const L = state.settings.limits;
  const wette = /wette/i.test(d.kategorie || '');
  return { max: wette ? L.wetteMax : L.kernMax, label: wette ? 'Wette' : 'Kernposition' };
}
function vKauf(r) {
  const step = r.step || '1';
  let d = ui().kaufEntwurf;
  if (!d && step !== 'fertig') d = startKauf('frei', null, null, null, false);
  const idea = ideaForDraft(d);
  if (step === '1') {
    let h = flowHead(1, 4, 'Was willst du kaufen?', '#ideen');
    if (d.titel && d.src !== 'frei') {
      h += `<section class="card one"><p class="label">Du willst kaufen</p><h1 class="flow-t">${esc(d.titel)}</h1><p class="cap">${d.kategorie ? pill(/wette/i.test(d.kategorie) ? 'gelb' : 'gruen', d.kategorie) + ' ' : ''}${esc([d.ticker, (d.thema || '').split(' (')[0]].filter(Boolean).join(' · '))}</p>${idea?.reasoning || idea?.thesis ? `<p class="statement">${esc(firstSentence(idea.reasoning || idea.thesis, 220))}</p>` : ''}
        <button type="button" class="btn primary big" data-action="kauf-go" data-to="2">Weiter: Gegenargumente</button><button type="button" class="btn ghost" data-action="kauf-frei">Anderen Titel wählen</button></section>`;
    } else {
      const opts = (ideasData?.themen || []).flatMap(th => (th.ideas || []).map(i => `<option value="${esc(th.id + '/' + i.id)}">${esc((i.kurzname || i.name) + (i.ticker ? ' (' + i.ticker + ')' : ''))}</option>`)).join('');
      h += `<section class="card one"><p class="label">Titel wählen</p><form id="kaufPick" class="form">
        <label>Aus den Ideen<select name="ideaKey"><option value="">— eigener Titel —</option>${opts}</select></label>
        <label>Oder eigener Titel<input name="titel" value="${esc(d.titel || '')}" placeholder="Name"></label>
        <label>ISIN oder Ticker<input name="isin" value="${esc(d.isin || d.ticker || '')}" placeholder="z. B. CH0012005267"></label>
        <label>Art<select name="kategorie"><option value="Kernposition" ${/wette/i.test(d.kategorie) ? '' : 'selected'}>Kernposition</option><option value="Wette" ${/wette/i.test(d.kategorie) ? 'selected' : ''}>Wette</option></select></label>
        <button class="btn primary big" type="submit">Weiter: Gegenargumente</button></form></section>`;
    }
    return [h, 'Kauf erfassen'];
  }
  if (step === '2') {
    const lt = A.lookThroughPortfolio(status().positions, state.fx, lookCatalog);
    const allArgs = A.advocatusArgs(idea || { name: d.titel, ticker: d.ticker }, lt);
    const norm = x => String(x || '').trim().replace(/[.\s]+$/, '');
    const dupe = a => d.defence && (norm(a.text) === norm(Ent.DEFENCE_RULE) || norm(a.text) === norm(d.defence));
    const args = allArgs.filter(a => !dupe(a)).length ? allArgs.filter(a => !dupe(a)) : allArgs;
    const inEtf = A.alreadyInEtfs(d.titel || d.ticker, lt)[0];
    let h = flowHead(2, 4, 'Gegenargumente', '#kauf/1');
    if (d.defence) h += `<section class="card defence-banner" role="note"><p><b>${esc(Ent.DEFENCE_RULE)}</b> ${esc(d.defence)}</p><label class="check big-check"><input type="checkbox" data-action="kauf-ack" ${d.ack ? 'checked' : ''}> Ich habe den Hinweis gelesen und prüfe den Titel bewusst trotzdem.</label></section>`;
    h += `<section class="card one"><p class="label">${term('advocatus', 'Der Anwalt des Teufels')}</p><p class="statement">${args.length >= 3 ? 'Drei Gründe' : args.length === 2 ? 'Zwei Gründe' : 'Ein Grund'}, warum das schiefgehen kann${d.defence ? ' (der Rüstungs-Hinweis steht oben)' : ''}.</p><ol class="adv">${args.map((a, i) => `<li><span class="advn">${i + 1}</span><span><b>${esc({ gegenthese: 'Gegenthese.', bewertung: 'Bewertung.', verschuldung: 'Verschuldung.', momentum: 'Momentum.', konzentration: 'Konzentration.', prozess: 'Frage an dich.' }[a.typ] || '')}</b> ${esc(a.text)}${a.quelle ? `<span class="cap">${esc(a.quelle)}${a.stand ? ' · ' + esc(a.stand) : ''}</span>` : ''}</span></li>`).join('')}</ol>
      <div class="note"><b>${term('lookthrough', 'Durchblick')}:</b> ${inEtf && inEtf.pct > 0 ? `${esc(inEtf.name)} steckt über deine ETF bereits zu rund ${fmtPct(inEtf.pct)} im Depot. Ein Einzeltitel erhöht die Konzentration.` : `${esc(d.titel || 'Dieser Titel')} steckt nach den Daten nicht in deinen ETF${lt.stand ? ` (Index-Näherung, Stand ${esc(lt.stand)})` : ''}.`}</div>
      <button type="button" class="btn primary big" data-action="kauf-go" data-to="3" ${d.defence && !d.ack ? 'disabled' : ''}>Gelesen, weiter: Betrag</button></section>`;
    return [h, 'Kauf erfassen · Gegenargumente'];
  }
  if (step === '3') {
    const st = status(); const lim = kaufLimit(d);
    const amt = d.amount ?? Math.round(Math.max(1000, Math.min(lim.max / 100 * (st.total || 0) * 0.5, 5000)) / 500) * 500;
    const pct = st.total > 0 ? amt / (st.total) * 100 : null;
    const lv = pct == null ? 'grau' : pct > lim.max ? 'rot' : pct > lim.max * 0.9 ? 'gelb' : 'gruen';
    let h = flowHead(3, 4, 'Wie viel?', '#kauf/2');
    h += `<section class="card one"><p class="label">Betrag in CHF</p><div class="stepper"><button type="button" class="btn" data-action="kauf-amt" data-d="-500" aria-label="500 weniger">−</button><input id="kaufAmt" inputmode="decimal" value="${Math.round(amt)}" aria-label="Betrag in CHF"><button type="button" class="btn" data-action="kauf-amt" data-d="500" aria-label="500 mehr">+</button></div>
      <p class="statement" id="kaufPct">${pct == null ? 'Ohne erfasstes Depot lässt sich der Anteil nicht berechnen.' : `${fmtPct(pct, 1)} deines Vermögens.`}</p><div id="kaufLv">${pill(lv, lv === 'gruen' ? 'Im Rahmen' : lv === 'gelb' ? 'Knapp unter der Limite' : lv === 'rot' ? 'Über der Limite' : 'Keine Daten')}</div>
      <p class="cap">Limite für eine ${lim.label}: ${lim.max} % je Titel (deine Einstellung).</p>
      <button type="button" class="btn primary big" data-action="kauf-go" data-to="4">Weiter: Pre-Mortem</button></section>`;
    if (d.amount == null) d.amount = amt;
    return [h, 'Kauf erfassen · Betrag'];
  }
  if (step === '4') {
    let h = flowHead(4, 4, 'Pre-Mortem', '#kauf/3');
    h += `<section class="card one"><form id="kaufForm" class="form"><p class="label">${term('premortem', 'Pre-Mortem')}</p>
      <label class="wide">Stell dir vor, es ist zwei Jahre später und die Idee ist gescheitert. Warum?<textarea name="preMortem" id="pm" rows="4" required placeholder="Gescheitert, weil …">${esc(d.preMortem || '')}</textarea></label>
      <label class="wide">Was muss in zwei Jahren wahr sein, damit es eine gute Entscheidung war?<textarea name="expectation" rows="3" placeholder="Die These trägt, wenn …">${esc(d.expectation || '')}</textarea></label>
      <label>Datum<input type="date" name="date" value="${esc(d.date || today())}"></label>
      <button class="btn primary big" type="submit" id="saveKauf">Im Journal festhalten</button><p class="cap">Ohne Pre-Mortem lässt sich der Kauf nicht festhalten.</p></form></section>`;
    return [h, 'Kauf erfassen · Pre-Mortem'];
  }
  // fertig
  const last = (state.journal?.entries || []).slice().reverse().find(e => e.typ === 'kauf');
  let h = flowHead(4, 4, 'Fertig', '#heute');
  h += `<section class="card">${doneBurst('Festgehalten.', 'Jetzt bei Saxo von Hand kaufen.')}
    <ol class="steps"><li>Saxo öffnen und «${esc(last?.titel || 'den Titel')}» suchen${last?.ticker ? ` (Ticker ${esc(last.ticker)})` : ''}.</li><li>Etwa ${fmtCHF(last?.betrag || 0)} kaufen.</li><li>Danach die Position erfassen. Das Review nach 6 und 12 Monaten erscheint auf «Heute».</li></ol>
    <div class="stack"><button type="button" class="btn primary big" data-action="kauf-pos">Position erfassen</button><a class="btn ghost" href="#heute">Zurück zu Heute</a></div></section>`;
  return [h, 'Kauf festgehalten'];
}
function bindKauf() {
  const amt = document.getElementById('kaufAmt');
  if (amt) amt.addEventListener('input', () => { const d = ui().kaufEntwurf; if (!d) return; d.amount = parseNum(amt.value) || 0; save(state); paintKaufAmt(); });
  document.querySelectorAll('#kaufForm textarea').forEach(t => t.addEventListener('input', () => { const d = ui().kaufEntwurf; if (d) { d[t.name] = t.value; save(state); } }));
}
function paintKaufAmt() {
  const d = ui().kaufEntwurf; const st = status(); const lim = kaufLimit(d);
  const pct = st.total > 0 ? (d.amount || 0) / st.total * 100 : null;
  const lv = pct == null ? 'grau' : pct > lim.max ? 'rot' : pct > lim.max * 0.9 ? 'gelb' : 'gruen';
  const a = document.getElementById('kaufPct'); if (a) a.textContent = pct == null ? 'Ohne erfasstes Depot lässt sich der Anteil nicht berechnen.' : `${fmtPct(pct, 1)} deines Vermögens.`;
  const b = document.getElementById('kaufLv'); if (b) b.innerHTML = pill(lv, lv === 'gruen' ? 'Im Rahmen' : lv === 'gelb' ? 'Knapp unter der Limite' : lv === 'rot' ? 'Über der Limite' : 'Keine Daten');
}
function saveKauf(form) {
  const d = ui().kaufEntwurf; if (!d) return;
  const fd = new FormData(form);
  const pm = String(fd.get('preMortem') || '').trim();
  if (!pm) return toast('Das Pre-Mortem ist Pflicht: Warum wäre die Idee in zwei Jahren gescheitert?');
  const entry = { id: uid(), typ: 'kauf', date: fd.get('date') || today(), titel: d.titel || 'Kauf', isin: d.isin || '', ticker: d.ticker || '', expectation: String(fd.get('expectation') || '').trim(), preMortem: pm, until: null, kaufdatum: null, ideaId: d.ideaKey || null, betrag: d.amount || null, kategorie: d.kategorie || '', review6: null, review12: null, closed: false, quelle: 'Ablauf Kauf erfassen' };
  const linked = ideaFromKey(entry.ideaId);
  if (linked?.yahooTicker) entry.yahooTicker = linked.yahooTicker;
  if (d.defence) entry.ruestungBestaetigt = !!d.ack;
  (state.journal || (state.journal = { entries: [] })).entries.push(entry);
  ui().kaufEntwurf = { ...d, savedId: entry.id };
  save(state);
  location.hash = '#kauf/fertig';
}

// ---------- Ablauf «Monat abschliessen» (3 Schritte) ----------
let monat = { betrag: null };
function monatlichDefault() { return state.monatlichEinzahlung || state.plan?.input?.monatlich || 0; }
function vMonat(r) {
  const n = Number(r.step) || 1;
  const ym = today().slice(0, 7);
  const mName = new Date().toLocaleDateString('de-CH', { month: 'long' });
  if (n === 1) {
    const already = (state.deposits || []).find(x => String(x.date || '').slice(0, 7) === ym);
    let h = flowHead(1, 3, 'Einzahlung', '#depot');
    h += `<section class="card one"><p class="label">${esc(mName)}: neues Geld</p><form id="monatForm" class="form"><label>Einzahlung auf das Saxo-Konto (CHF)<input name="betrag" inputmode="decimal" value="${esc(monat.betrag ?? (already ? '' : monatlichDefault() || ''))}" placeholder="0"></label>
      <p class="cap">Wird als Einzahlung für die Rendite-Rechnung festgehalten und zur Liquidität addiert, sobald diese als echter Kontostand erfasst ist (Mein Depot › Positionen oder Saxo-Bericht).${already ? ` Diesen Monat schon erfasst: ${fmtCHF(already.amount)}.` : ''}</p>
      <button class="btn primary big" type="submit">Weiter: Verteilen</button><button type="button" class="btn ghost" data-action="monat-skip">Keine Einzahlung diesen Monat</button></form></section>`;
    return [h, 'Monat abschliessen'];
  }
  if (n === 2) {
    const pi = planInfo();
    let h = flowHead(2, 3, 'Verteilen', '#monat/1');
    if (pi?.active && pi.next) {
      const t = pi.next;
      h += `<section class="card one"><p class="label">Tranche ${t.nr} von ${state.plan.tranches.length}${pi.overdue ? ' · fällig' : ` · ${fmtDate(t.datum)}`}</p><p class="statement">${fmtCHF(t.items.filter(i => !i.done).reduce((s, i) => s + i.chf, 0))} bei Saxo kaufen und hier abhaken.</p><ul class="checklist">${t.items.map(i => itemRow(t, i)).join('')}</ul><button type="button" class="btn primary big" data-action="monat-go" data-to="3">Weiter</button></section>`;
    } else {
      rb.mode = 'einzahlung'; if (monat.betrag != null) rb.betrag = String(monat.betrag);
      const { all } = computeRebal();
      const buys = all.filter(o => o.chf > 0);
      h += `<section class="card one"><p class="label">${term('rebal', 'Neues Geld verteilen')}</p>${buys.length ? `<p class="statement">So fliesst das neue Geld in die kleinsten Bausteine:</p><ul class="list orders">${buys.map(o => `<li><div class="item"><span class="grow"><b>${esc(o.titel || o.name || LABEL[o.baustein])}</b><span class="cap">${esc(LABEL[o.baustein] || '')}${o.grund ? ' · ' + esc(o.grund) : ''}</span></span><b class="val">${fmtCHF(o.chf)}</b></div></li>`).join('')}</ul>` : `<p class="statement">${monat.betrag > 0 ? 'Nichts zu kaufen: alles liegt im Band.' : 'Ohne Einzahlung gibt es diesen Monat nichts zu verteilen.'}</p>`}
        <p class="cap">Gehandelt wird von Hand bei Saxo. Kurse: ${esc(kurseStamp() || 'manuell')}.</p><button type="button" class="btn primary big" data-action="monat-go" data-to="3">Weiter</button><a class="btn ghost" href="#depot/ausgleich">Ausführlich im Ausgleich</a></section>`;
    }
    return [h, 'Monat abschliessen · Verteilen'];
  }
  let h = flowHead(3, 3, 'Fertig', '#heute');
  h += `<section class="card">${doneBurst(`${esc(mName.charAt(0).toUpperCase() + mName.slice(1))} abgeschlossen.`, 'Der Punkt ist von «Heute» verschwunden.')}<a class="btn primary big" href="#heute">Zurück zu Heute</a></section>`;
  return [h, 'Monat abgeschlossen'];
}

// ---------- Ablauf «Mix neu rechnen» (Fundament-Genius, 3 Schritte) ----------
function vMix(r) {
  if (r.step === 'fragen') {
    const html = vGenius();
    return [flowHead(1, 3, `Fragen ${hashPath().ideaId || 1} von ${G.QUESTIONS.length}`, '#mix/1') + stripHead(html), 'Mix neu rechnen · Fragen'];
  }
  const n = Number(r.step) || 1;
  if (n === 1) {
    const tilts = lageData?.tilts || [];
    let h = flowHead(1, 3, 'Lage', '#verstehen');
    h += `<section class="card one"><p class="label">Was hat sich geändert?</p><p class="statement">${esc(lageData?.leitSatz || 'Das Lagebild lädt …')}</p>${lageData?.stand ? `<p class="cap">Lagebild vom ${esc(lageData.stand)}</p>` : ''}
      ${tilts.length ? `<ul class="list">${tilts.map(t => `<li><div class="item"><b class="val ${t.pp > 0 ? 'pos' : t.pp < 0 ? 'neg' : ''}">${t.pp > 0 ? '+' : ''}${fmtNum(t.pp, 1)}</b><span class="grow"><b>${esc({ usa: 'USA', europaRest: 'Europa', japan: 'Japan', em: 'Schwellenländer', schweiz: 'Schweiz' }[t.block] || t.block)}</b><span class="cap">${esc(firstSentence(t.grund, 140))}</span></span></div></li>`).join('')}</ul><p class="cap">Prozentpunkte gegenüber dem neutralen Mix.</p>` : ''}
      <a class="btn primary big" href="${state.geniusComplete ? '#mix/2' : '#mix/fragen/1'}">${state.geniusComplete ? 'Weiter: Vorschlag' : 'Weiter: Fragen beantworten'}</a>${state.geniusComplete ? '<a class="btn ghost" href="#mix/fragen/1">Meine Angaben ändern</a>' : ''}</section>`;
    return [h, 'Mix neu rechnen'];
  }
  if (n === 2) {
    if (!state.geniusComplete) { location.replace('#mix/fragen/1'); return ['', 'Mix neu rechnen']; }
    const html = stripHead(vGenius()).replace(/<button type="button" class="btn primary" data-action="genius-adopt">[^<]*<\/button>/, '<a class="btn primary" href="#mix/3">Weiter: Übernehmen</a>');
    return [flowHead(2, 3, 'Vorschlag', '#mix/1') + html + `<div class="sticky-cta"><a class="btn primary big" href="#mix/3">Weiter: Übernehmen</a></div>`, 'Mix neu rechnen · Vorschlag'];
  }
  const { mix } = currentMix();
  let h = flowHead(3, 3, 'Übernehmen', '#mix/2');
  const lines = (mix.lines || []).slice(0, 10);
  h += `<section class="card one"><p class="statement">Soll dieser Mix dein Basisplan werden?</p>${lines.length ? `<ul class="list">${lines.map(l => `<li><div class="item"><span class="grow"><b>${esc(l.etf?.name || l.block)}</b><span class="cap">${esc(l.etf?.isin || '')}</span></span><b class="val">${fmtNum(l.weight, 1)} %</b></div></li>`).join('')}</ul><p class="cap">Anteile am Aktien-Basisplan.</p>` : ''}
    <p class="muted">Offene Tranchen im Aufbauplan werden neu verteilt. Bereits gekaufte Positionen bleiben unverändert.</p>
    <div class="stack"><button type="button" class="btn primary big" data-action="genius-adopt">Ja, als Basisplan übernehmen</button><a class="btn ghost" href="#verstehen/lage">Nein, so lassen</a></div></section>`;
  return [h, 'Mix neu rechnen · Übernehmen'];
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
      <label>Plankapital (CHF)${numIn('kapital', d.kapital, 'required placeholder="z.B. 400\'000"')}<small>Planzahl: das Kapital, das du über die Tranchen investieren willst (inkl. Reserve). Es zählt nicht als Liquidität oder Vermögen in Mein Depot. Bereits Investiertes wird automatisch berücksichtigt.</small></label>
      <label>Laufende Einzahlung pro Monat (CHF)${numIn('monatlich', d.monatlich, 'placeholder="z.B. 2\'000"')}</label>
      <label>Staffelungsdauer (Monate)<select name="dauer">${[6, 12, 18, 24, 36].map(n => `<option ${+d.dauer === n ? 'selected' : ''}>${n}</option>`).join('')}${[6, 12, 18, 24, 36].includes(+d.dauer) ? '' : `<option selected>${d.dauer}</option>`}</select></label>
      <label>Rhythmus<select name="rhythmus"><option value="monatlich" ${d.rhythmus === 'monatlich' ? 'selected' : ''}>monatlich</option><option value="quartalsweise" ${d.rhythmus === 'quartalsweise' ? 'selected' : ''}>quartalsweise</option></select></label>
      <label>Erste Tranche am<input type="date" name="start" value="${esc(d.start)}" required></label>
    </div>
    <label class="check"><input type="checkbox" name="parkIdeen" ${state.settings.parkIdeen ? 'checked' : ''}> «Eigene Ideen» vorerst im Basisplan-ETF parken (empfohlen, bis eigene Titel ausgewählt sind). Sonst: Themen-ETF als Platzhalter.</label>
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
  h += `<div class="card planhead">${D.ringSvg(pct, 112, 'umgesetzt')}<div class="grow"><div class="progress"><div style="width:${Math.min(100, pct).toFixed(1)}%"></div></div><p class="cap"><span class="tag">Plan</span> Plankapital ${fmtCHF(p.input.kapital)}${p.input.monatlich > 0 ? ' + ' + fmtCHF(p.input.monatlich) + ' pro Monat' : ''}. Planzahl, kein Vermögen: In Mein Depot zählt nur echtes Cash und echte Positionen.</p><p class="muted">${fmtPct(pct, 0)} des Plans umgesetzt · Ziel nach Plan: ${fmtCHF(p.endInvested)} investiert, ${fmtCHF(p.endWealth - p.endInvested)} Liquidität</p>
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
      ${t.einzahlung > 0 ? `<label class="check einz"><input type="checkbox" data-action="einz" data-t="${t.nr}" ${t.einzahlungDone ? 'checked' : ''}> Einzahlung von ${fmtCHF(t.einzahlung)} auf das Saxo-Konto ist eingegangen (zählt zur Liquidität, sobald Cash als echter Kontostand erfasst ist)</label>` : ''}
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
    if (state.liquiditaetQuelle) state.liquiditaet = Math.max(0, (state.liquiditaet || 0) - i.appliedCHF);
    toast(`Gebucht: ${stueck} × ${e.ticker}${state.liquiditaetQuelle ? ', Liquidität −' + fmtCHF(i.appliedCHF) : ''}`);
    celebrateTick(iid, before);
    return;
  } else {
    const pos = state.positions.find(p => p.id === i.posId);
    if (pos) { const cost = pos.stueck * (pos.einstand ?? pos.kurs) - i.appliedStueck * i.appliedKurs; pos.stueck -= i.appliedStueck; if (pos.stueck <= 1e-9) state.positions = state.positions.filter(p => p !== pos); else pos.einstand = cost / pos.stueck; }
    if (state.liquiditaetQuelle) state.liquiditaet = (state.liquiditaet || 0) + (i.appliedCHF || 0);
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
function bars(st, planActive) {
  const T = state.settings.targets;
  return `<div class="isb">${C.BAUSTEINE.map(b => { const t = T[b]; const p = st.pct[b]; const max = 100; const ok = st.inBand[b];
    return `<div class="isb-row"><div class="isb-head"><span class="isb-name">${LABEL[b]}</span><span><b>${fmtPct(p)}</b> <span class="muted">Ziel ${t.target} %</span></span></div>
    <div class="isb-track" title="Bandbreite ${t.min}–${t.max} %"><div class="band" style="left:${t.min / max * 100}%;width:${(t.max - t.min) / max * 100}%"></div><div class="tgt" style="left:${t.target / max * 100}%"></div><div class="fill ${ok || planActive ? 'ok' : 'off'} b-${b}" style="width:${Math.min(100, p) / max * 100}%"></div></div>
    <div class="muted small isb-foot">${fmtCHF(st.by[b])} · Band ${t.min}–${t.max} %</div></div>`; }).join('')}</div>`;
}
// v16: Mein Depot zeigt nur echte Angaben (Saxo-Bericht, erfasste Positionen, echtes Cash). Plan-Zahlen stehen nur im Aufbauplan.
function liqQuelleText() {
  const q = state.liquiditaetQuelle;
  if (!(state.liquiditaet > 0) || !q) return '';
  if (q.art === 'saxo') return 'Saxo-Bericht vom ' + fmtDate(q.stichtag);
  return 'von dir erfasst' + (q.datum ? ' am ' + fmtDate(q.datum) : '');
}
function liqHinweisCard() {
  const hn = ui().liqHinweis; if (!hn) return '';
  return `<section class="card note" id="liqHinweis"><p class="label">Neu: nur echte Zahlen</p><p>Cash zählt in Mein Depot jetzt nur noch aus einem Saxo-Bericht oder als echter Kontostand, den du selbst erfasst. Die bisherigen ${fmtCHF(Number(hn.alt))} waren das Kapital deines Aufbauplans, keine echte Liquidität. Sie bleiben im <a href="#depot/aufbau">Aufbauplan</a> als Planzahl (${fmtCHF(Number(hn.planKapital))}) erhalten und zählen nicht als Gesamtvermögen.</p><button type="button" class="btn" data-action="liq-hint-ok">Verstanden</button></section>`;
}
function depotLeer() {
  const da = state.depotAnalyse?.bericht;
  return `<section class="card one emptyd"><p class="label">Mein Depot</p><p class="statement">Noch keine echten Positionen. Saxo-Bericht laden oder Position erfassen.</p><p class="muted">Hier erscheint nur, was wirklich auf deinem Konto liegt: Positionen aus dem Saxo-Bericht oder von dir erfasst, dazu echtes Cash.${da ? ' Ein Saxo-Bericht (Stand ' + fmtDate(da.stichtag) + ') ist geladen, aber noch nicht übernommen.' : ''} Das Kapital des Aufbauplans ist nur eine Planzahl.</p>
    <div class="stack">${da ? '<a class="btn primary big" href="#depot/analyse">In Mein Depot übernehmen</a>' : '<a class="btn primary big" href="#depot/analyse">Saxo-Bericht laden</a>'}<a class="btn" href="#depot/positionen">Position erfassen</a>${state.plan ? '<a class="btn ghost" href="#depot/aufbau">Aufbauplan ansehen (Plan)</a>' : '<a class="btn ghost" href="#depot/aufbau">Aufbauplan starten</a>'}</div></section>`;
}
function vPortfolio() {
  const st = status(); const pi = planInfo();
  const aA = C.ampelAufteilung(st, pi?.active);
  let h = '<h1>Portfolio</h1>' + liqHinweisCard();
  if (st.total > 0) {
    const out = C.BAUSTEINE.filter(b => !st.inBand[b]);
    h += head(aA, pi?.active ? `Aufbau läuft: ${fmtCHF(st.total - st.by.liq)} investiert, ${fmtCHF(st.by.liq)} Liquidität.` : out.length ? `${out.map(b => LABEL[b]).join(', ')} ${out.length > 1 ? 'liegen' : 'liegt'} ausserhalb der Bandbreite.` : 'Ist und Soll passen zusammen: alle Bausteine liegen in ihrer Bandbreite.', `Gesamtvermögen ${fmtCHF(st.total)} (echte Angaben)`);
    h += `<section class="card"><h2>Ist gegen Soll</h2>${bars(st, pi?.active)}</section>`;
  } else h += depotLeer();
  h += `<section class="card"><h2>Liquidität</h2><form id="liqForm" class="inline"><label>Cash in CHF (echter Kontostand)${numIn('liq', state.liquiditaet ? Math.round(state.liquiditaet * 100) / 100 : '', 'placeholder="0"')}</label><button class="btn" type="submit">Speichern</button></form>${liqQuelleText() ? `<p class="small"><span class="tag">Quelle</span> ${esc(liqQuelleText())}</p>` : ''}<p class="muted small">Kontostand bei Saxo in CHF, aus dem Saxo-Bericht oder von dir erfasst. Fremdwährungs-Cash bitte umgerechnet eintragen. Das Plankapital des Aufbauplans gehört nicht hierher.</p></section>`;
  h += `<section class="card"><div class="sechead"><h2>Positionen (${state.positions.length})</h2><div class="btns"><button class="btn primary" data-action="pos-new">+ Position</button><button class="btn" data-action="csv-open">CSV importieren</button><a class="btn ghost" href="#depot/analyse">Saxo-Bericht (PDF)</a></div></div>`;
  if (!state.positions.length) h += `<p class="muted">Noch keine echten Positionen. Lade den <a href="#depot/analyse">Saxo-Bericht</a>, erfasse sie von Hand, importiere einen Saxo-Export als CSV oder hake im <a href="#depot/aufbau">Aufbauplan</a> gekaufte Tranchen ab.</p>`;
  else {
    h += `<ul class="poscards">${st.positions.map(p => `<li class="poscard"><div class="grow"><b>${esc(p.titel)}</b><span class="cap"><span class="tag b-${p.baustein}">${LABEL[p.baustein]}</span>${p.typ === 'aktie' && p.kategorie ? ' ' + (p.kategorie === 'kern' ? 'Kernposition' : 'Wette') : ''}${p.thema ? ' · ' + esc(p.thema) : ''}</span></div><div class="pv"><b>${p.wert == null ? pill('gelb', 'Kurs fehlt') : fmtCHF(p.wert)}</b><span class="cap">${fmtPct(p.anteil)}${p.gv != null ? ` · <span class="${p.gv >= 0 ? 'pos-g' : 'neg'}">${p.gv > 0 ? '+' : ''}${fmtCHF(p.gv)}</span>` : ''}</span></div><button class="icon" data-action="pos-edit" data-id="${p.id}" aria-label="${esc(p.titel)} bearbeiten">✎</button></li>`).join('')}</ul>`;
    h += fach(`<div class="tablewrap"><table class="pos"><thead><tr><th>Titel</th><th>Baustein</th><th class="r">Stück</th><th class="r">Kurs</th><th class="r">Wert CHF</th><th class="r">Anteil</th><th class="r">G/V</th><th></th></tr></thead><tbody>${st.positions.map(p => `<tr>
      <td><b>${esc(p.titel)}</b><br><span class="muted small">${esc([p.isin, p.ticker].filter(Boolean).join(' · '))}${p.schweiz ? ' · 🇨🇭' : ''}${p.typ === 'aktie' && p.kategorie ? ' · ' + (p.kategorie === 'kern' ? 'Kernposition' : 'Wette') : ''}${p.thema ? ' · ' + esc(p.thema) : ''}</span></td>
      <td><span class="tag b-${p.baustein}">${LABEL[p.baustein]}</span></td>
      <td class="r">${fmtNum(p.stueck, p.stueck % 1 ? 3 : 0)}</td>
      <td class="r"><input class="kursin" inputmode="decimal" data-action="pos-kurs" data-id="${p.id}" value="${p.kurs ?? ''}" aria-label="Kurs ${esc(p.titel)}"> <span class="muted small">${esc(p.waehrung)}</span>${p.kursDatum ? `<br><span class="muted small">${fmtDate(p.kursDatum)}</span>` : ''}</td>
      <td class="r">${p.wert == null ? '<span class="tag gelb">fehlt</span>' : fmtCHF(p.wert)}</td>
      <td class="r">${fmtPct(p.anteil)}</td>
      <td class="r ${p.gv > 0 ? 'pos-g' : p.gv < 0 ? 'neg' : ''}">${p.gv == null ? '–' : (p.gv > 0 ? '+' : '') + fmtCHF(p.gv)}</td>
      <td class="r nowrap"><button class="icon" data-action="pos-edit" data-id="${p.id}" aria-label="Bearbeiten">✎</button><button class="icon" data-action="pos-del" data-id="${p.id}" aria-label="Löschen">🗑</button></td></tr>`).join('')}</tbody></table></div>`, 'Tabelle mit Kursen');
  }
  h += '</section>';
  // Schweiz & Währungen
  const L = state.settings.limits;
  const chBlock = `<section class="grid2"><div class="card"><h2>Schweiz-Anteil an Aktien</h2><p class="big">${st.chShare == null ? '–' : fmtPct(st.chShare)}</p><p class="muted">Ziel ${L.chShare} %, taktisch bis ${L.chMax} %. Gezählt werden Positionen mit «Land Schweiz». Welt-ETF zählen als Ausland (enthalten selbst ca. 2–3 % Schweiz).</p></div>
    <div class="card"><h2>Währungen</h2>${Object.keys(st.ccy).length && st.total > 0 ? `<ul class="plain">${Object.entries(st.ccy).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li><b>${k}</b> ${fmtCHF(v)} <span class="muted">(${fmtPct(v / st.total * 100)})</span></li>`).join('')}</ul>` : '<p class="muted">–</p>'}<p class="muted small">Handelswährung der Positionen; ein Welt-ETF in CHF bleibt wirtschaftlich in Fremdwährung investiert.</p></div></section>`;
  h += fxCard();
  h += fach(chBlock + fachTable(st) + `<h4>Limiten</h4>${limitsTable(st)}`, 'Details: Schweiz-Anteil, Währungen, Limiten');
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
  const n = !p || !!p._neu; p = p || { baustein: 'basis', typ: 'etf', waehrung: 'CHF', schweiz: false, kategorie: '' };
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
  if (!(st0.total > 0) && !(parseNum(rb.betrag) > 0)) return h + head('grau', 'Noch nichts zum Ausgleichen: Noch keine echten Positionen. Saxo-Bericht laden oder Position erfassen.') + `<div class="card btns"><a class="btn primary" href="#depot/analyse">Saxo-Bericht laden</a><a class="btn" href="#depot/positionen">Position erfassen</a><a class="btn ghost" href="#depot/aufbau">Aufbauplan (Plan)</a></div>`;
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
  let h = '<h1>Einstellungen</h1><section class="card flat"><ul class="list"><li><a href="#verstehen/karte"><span class="grow"><b>Wo ist was?</b><span class="cap">Karte: alte Bereiche, neue Orte</span></span><span class="chev">›</span></a></li></ul></section>';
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
    ${localStorage.getItem(BACKUP_KEY) ? '<div class="btns"><button class="btn ghost" data-action="backup-pre13">Sicherheitskopie vor v13 exportieren</button></div><p class="muted small">Beim ersten Start von v13 wurde eine unveränderte Kopie deiner bisherigen Daten im Browser abgelegt. Gelöscht wurde nichts.</p>' : ''}
    ${localStorage.getItem(BACKUP_KEY_V16) ? '<div class="btns"><button class="btn ghost" data-action="backup-pre16">Sicherheitskopie vor v16 exportieren</button></div><p class="muted small">Beim ersten Start von v16 wurde eine unveränderte Kopie abgelegt (enthält u. a. die frühere Liquidität).</p>' : ''}
    ${localStorage.getItem(BACKUP_KEY_V14) ? '<div class="btns"><button class="btn ghost" data-action="backup-pre14">Sicherheitskopie vor v14 exportieren</button></div><p class="muted small">Beim ersten Start von v14 wurde ebenfalls eine unveränderte Kopie abgelegt.</p>' : ''}
    <div class="btns">${state.demo ? '<button class="btn ghost" data-action="demo-clear">Beispieldaten entfernen</button>' : ''}<button class="btn ghost danger" data-action="wipe">Alle Daten löschen</button></div>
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
        state.geniusComplete = true; vGenius._reveal = true; persist(); location.hash = '#mix/2';
      } else {
        persist(); location.hash = '#mix/fragen/' + (idx + 2);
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
    'jl-new': () => { const typ = el.dataset.typ || 'kauf'; if (typ === 'kauf') return startKauf('frei'); openDialog(AU.journalDialog(typ, analyseCtx(), { titel: el.dataset.titel || '' })); bindJournalDialog(); },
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
    'ent-buy': () => startKauf('ent', null, el.dataset.theme, el.dataset.symbol),
    'kauf-start': () => startKauf(el.dataset.src || 'frei', el.dataset.key),
    'kauf-frei': () => { ui().kaufEntwurf = { ...ui().kaufEntwurf, src: 'frei', titel: '', isin: '', ticker: '', ideaKey: null, defence: null, ack: false }; save(state); render(); },
    'kauf-go': () => { location.hash = '#kauf/' + el.dataset.to; },
    'kauf-amt': () => { const d = ui().kaufEntwurf; if (!d) return; d.amount = Math.max(0, (d.amount || 0) + Number(el.dataset.d)); save(state); const i = document.getElementById('kaufAmt'); if (i) i.value = Math.round(d.amount); paintKaufAmt(); },
    'kauf-pos': () => { const d = ui().kaufEntwurf || {}; posDialog({ titel: d.titel || '', isin: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(d.isin || '') ? d.isin : '', ticker: d.ticker || '', baustein: 'ideen', typ: 'aktie', kategorie: /wette/i.test(d.kategorie || '') ? 'wette' : 'kern', thema: (d.thema || '').split(' (')[0], waehrung: 'CHF', kaufdatum: today(), _neu: true }); },
    'monat-skip': () => { monat.betrag = 0; location.hash = '#monat/2'; },
    'monat-go': () => { if (el.dataset.to === '3') { ui().monatDone = today().slice(0, 7); save(state); } location.hash = '#monat/' + el.dataset.to; },
    'these-ok': () => { ui().theseChecked[el.dataset.key] = today(); persist(); toast('Geprüft. Der Hinweis ist für 30 Tage von «Heute» verschwunden.'); location.hash = '#heute'; },
    'fach-toggle': () => { const k = el.dataset.key; fachPrefs = R.setFach(localStorage, k, !fachOn(k)); render(); },
    'term': () => { const x = TERMS[el.dataset.term]; if (x) { openDialog(`<div class="term-sheet"><p class="label">Fachbegriff</p><h2>${esc(x[0])}</h2><p>${esc(x[1])}</p><button type="button" class="btn big" data-action="dlg-close">Verstanden</button></div>`); } },
    'backup-pre13': () => { const raw = localStorage.getItem(BACKUP_KEY); if (!raw) return toast('Keine Sicherheitskopie vorhanden.'); download('anlage-app-sicherung-vor-v13.json', JSON.stringify({ app: 'anlage-app', version: 1, exportiert: new Date().toISOString(), data: JSON.parse(raw) }, null, 2)); },
    'backup-pre14': () => { const raw = localStorage.getItem(BACKUP_KEY_V14); if (!raw) return toast('Keine Sicherheitskopie vorhanden.'); download('anlage-app-sicherung-vor-v14.json', JSON.stringify({ app: 'anlage-app', version: 1, exportiert: new Date().toISOString(), data: JSON.parse(raw) }, null, 2)); },
    'ent-nein': () => openEntJournal('nein', el.dataset.theme, el.dataset.symbol),
    'da-import': () => daImportDialog(),
    'liq-hint-ok': () => { ui().liqHinweis = null; persist(); },
    'backup-pre16': () => { const raw = localStorage.getItem(BACKUP_KEY_V16); if (!raw) return toast('Keine Sicherheitskopie vorhanden.'); download('anlage-app-sicherung-vor-v16.json', JSON.stringify({ app: 'anlage-app', version: 1, exportiert: new Date().toISOString(), data: JSON.parse(raw) }, null, 2)); },
    'da-delete': () => { if (confirm('Gelesenen Saxo-Bericht aus diesem Browser löschen? Übernommene Positionen bleiben.')) { state.depotAnalyse = null; daError = null; persist(); toast('Bericht gelöscht.'); } },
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
  else if (a === 'kauf-ack') { const d = ui().kaufEntwurf; if (d) { d.ack = el.checked; save(state); } const nx = document.querySelector('[data-action=kauf-go][data-to="3"]'); if (nx) nx.disabled = !el.checked; }
  else if (a === 'einz') { const t = state.plan.tranches.find(x => x.nr === +el.dataset.t); if (el.checked !== !!t.einzahlungDone) { if (state.liquiditaetQuelle) state.liquiditaet = Math.max(0, (state.liquiditaet || 0) + (el.checked ? t.einzahlung : -t.einzahlung)); t.einzahlungDone = el.checked; persist(); } }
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
  else if (el.id === 'saxoFile') { const file = el.files && el.files[0]; readSaxoFile(file); }
  else if (el.id === 'backupFile') {
    const file = el.files[0]; if (!file) return;
    file.text().then(t => { try { const s = validateBackup(JSON.parse(t)); if (confirm('Sicherung importieren? Die aktuellen Daten werden ersetzt.')) { state = s; persist(); toast('Sicherung importiert.'); } } catch (e) { toast(e.message || 'Datei ungültig.'); } });
  }
});
document.addEventListener('submit', ev => {
  const f = ev.target; ev.preventDefault();
  if (f.id === 'planForm') createPlan(f);
  else if (f.id === 'kaufForm') saveKauf(f);
  else if (f.id === 'kaufPick') {
    const fd = new FormData(f); const key = fd.get('ideaKey');
    if (key) { startKauf('idee', key); return; }
    const titel = String(fd.get('titel') || '').trim(); if (!titel) return toast('Bitte einen Titel wählen oder eingeben.');
    const isin = String(fd.get('isin') || '').trim().toUpperCase();
    ui().kaufEntwurf = { ...(ui().kaufEntwurf || {}), src: 'manuell', titel, isin, ticker: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) ? '' : isin, kategorie: fd.get('kategorie') || 'Kernposition', defence: defenceForTicker(isin, titel), ack: false, ideaKey: null };
    save(state); location.hash = '#kauf/2';
  }
  else if (f.id === 'monatForm') {
    const b = Math.max(0, parseNum(new FormData(f).get('betrag')) || 0);
    monat.betrag = b;
    if (b > 0) { if (state.liquiditaetQuelle) state.liquiditaet = (state.liquiditaet || 0) + b; (state.deposits || (state.deposits = [])).push({ date: today(), amount: b, note: 'Monat abschliessen' }); state.monatlichEinzahlung = b; persist(); toast(`Einzahlung ${fmtCHF(b)} festgehalten.${state.liquiditaetQuelle ? '' : ' Die Liquidität ändert sich erst mit echtem Cash.'}`); }
    location.hash = '#monat/2';
  }
  else if (f.id === 'posForm') savePos(f);
  else if (f.id === 'daImportForm') daImportApply(f);
  else if (f.id === 'csvForm') importCsv(f);
  else if (f.id === 'liqForm') { const v = Math.max(0, parseNum(new FormData(f).get('liq')) || 0); state.liquiditaet = v; state.liquiditaetQuelle = v > 0 ? { art: 'manuell', datum: today() } : null; persist(); toast('Liquidität gespeichert.'); }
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
D.fetchBundledIdeas().then(d => { bundledIdeas = d; if (!state.ideas) { ideasData = d; render(); } }).catch(() => {});
fetchJson('data/entdecken-2026-12.json').then(Ent.normalize).then(d => {
  bundledEntdecken = d;
  if (state.entdecken) { try { entdeckenData = Ent.normalize(state.entdecken); } catch { entdeckenData = d; } }
  else entdeckenData = d;
  render();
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
  render();
}).catch(e => console.warn(e));
fetchJson('data/depot-analyse-2026-12.json').then(d => { daData = d; if (route().key === 'depot/analyse') render(); }).catch(e => console.warn(e));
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
  d.innerHTML = `<p>Neue Version verfügbar: v15 bewertet deine ETF und zeigt deine grössten Einzeltitel. Bitte neu laden, deine Daten bleiben erhalten.</p><button type="button" class="btn primary" id="swReload">Neu laden</button>`;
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
window.__app = { get state() { return state; }, C, A, AU, Ent, EntUI, R, H, DA, SX, migration: lastMigration };
