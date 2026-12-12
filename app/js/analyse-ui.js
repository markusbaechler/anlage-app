// Analyse-Bereich: Zielpfad, Durchblick, Performance, Risiko, Kosten, Journal, Bericht.
import * as C from './calc.js';
import * as A from './analyse.js';
import * as Ideas from './ideas.js';
import * as BL from './bl.js';

const { fmtCHF, fmtPct, fmtNum, fmtDate } = C;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const SUBS = [
  { id: '', label: 'Übersicht', short: 'Home' },
  { id: 'ziel', label: 'Zielpfad', short: 'Ziel' },
  { id: 'blick', label: 'Durchblick', short: 'Blick' },
  { id: 'performance', label: 'Performance', short: 'Perf.' },
  { id: 'risiko', label: 'Risiko', short: 'Risiko' },
  { id: 'kosten', label: 'Kosten & Steuern', short: 'Steuer' },
  { id: 'journal', label: 'Journal', short: 'Journal' },
  { id: 'bericht', label: 'Bericht', short: 'Bericht' },
];

const ALIAS = { thesen: 'journal', alarme: 'journal', scoreboard: 'performance', brief: 'bericht', steuer: 'kosten', durchblick: 'blick', mc: 'ziel' };

let whatIf = null;
let twOverrides = {};

export function subOf(path) {
  const raw = (path?.themeId || '').toLowerCase();
  return ALIAS[raw] || raw;
}

export function subnav(current) {
  const cur = current || '';
  return `<nav class="an-sub" aria-label="Analyse"><ul>${SUBS.map(s => {
    const href = s.id ? `#analyse/${s.id}` : '#analyse';
    const on = cur === s.id;
    return `<li><a href="${href}" class="${on ? 'active' : ''}" ${on ? 'aria-current="page"' : ''}><span class="nl">${esc(s.label)}</span><span class="ns">${esc(s.short)}</span></a></li>`;
  }).join('')}</ul></nav>`;
}

const ampel = (l, big) => `<span class="ampel ${l || 'grau'}${big ? ' big' : ''}" role="img" aria-label="Ampel ${l || 'grau'}"></span>`;
const fach = (inner, title = 'Details') => `<details class="fach"><summary>${title}<span class="hint">Kennzahlen und Berechnungsweg</span></summary><div class="fach-body">${inner}</div></details>`;
const head = (level, sentence, sub = '') => `<section class="lead card">${ampel(level, true)}<div><p class="lead-s">${sentence}</p>${sub ? `<p class="muted">${sub}</p>` : ''}</div></section>`;

export function page(ctx, opts = {}) {
  const sub = subOf(ctx.path);
  const body = ({
    '': uebersicht, ziel, blick, performance, risiko, kosten, journal, bericht,
  }[sub] || uebersicht)(ctx);
  if (opts.embedded) return `<div class="analyse" data-an-sub="${esc(sub)}">${body}</div>`;
  return `<div class="analyse" data-an-sub="${esc(sub)}"><h1>Analyse</h1>${subnav(sub)}${body}</div>`;
}

// ---------- Klartext-Zahlen für v13 (eine Zahl, ein Satz) ----------
const REGION_NAMES = { usa: 'den USA', japan: 'Japan', schweiz: 'der Schweiz', vereinigtesKoenigreich: 'Grossbritannien', kanada: 'Kanada', uebrigeDM: 'übrigen Industrieländern', em: 'Schwellenländern' };
export const REGION_LABEL = { usa: 'USA', japan: 'Japan', schweiz: 'Schweiz', vereinigtesKoenigreich: 'Grossbritannien', kanada: 'Kanada', uebrigeDM: 'Übrige Industrieländer', em: 'Schwellenländer' };
const _plainCache = new Map();
export function plain(ctx, which) {
  const st = ctx.status;
  const key = which + '|' + (st?.total || 0) + '|' + (ctx.state?.updated || '') + '|' + (ctx.blAnnahmen ? 1 : 0) + '|' + (ctx.lookCatalog ? 1 : 0);
  if (_plainCache.has(key)) return _plainCache.get(key);
  let r = null;
  try { r = ({ risiko: plainRisk, ziel: plainZiel, durchblick: plainBlick, rueckblick: plainPerf, steuern: plainKs })[which]?.(ctx) ?? null; }
  catch (e) { console.warn(e); r = null; }
  if (_plainCache.size > 40) _plainCache.clear();
  _plainCache.set(key, r);
  return r;
}
function plainRisk(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0) || !ctx.blAnnahmen) return null;
  const lt = lookOf(ctx);
  const muBl = BL.expectedReturns(ctx.blAnnahmen), cov = BL.covariance(ctx.blAnnahmen);
  const total = st.total, eqW = {};
  for (const k of A.BLOCKS) eqW[k] = ((lt.regionBlocks?.[k] || 0) / 100) * ((st.by.basis + st.by.ideen) / total);
  const goldW = (st.by.gold || 0) / total, cashW = (st.by.liq || 0) / total;
  const vol = A.portfolioVolFromWeights(eqW, cov);
  const volTotal = Math.sqrt(vol * vol + (goldW * A.GOLD_VOL) ** 2);
  const mu = A.expectedMuFromWeights(eqW, muBl, goldW, cashW);
  const v = A.varCvarNormal(total, mu, volTotal, 0.95, 1);
  if (!v) return null;
  const loss = Math.round(Math.max(0, v.cvarLoss ?? (-(v.cvarPct || 0) / 100 * total)) / 1000) * 1000;
  const tol = ctx.state.settings?.limits?.lossTolerance ?? -30;
  const level = v.cvarPct != null && v.cvarPct < tol ? 'rot' : 'gruen';
  return { value: loss, cvarPct: v.cvarPct, varPct: v.varPct, vol: volTotal, tol, level,
    satz: `In einem schlechten Jahr wären etwa ${fmtCHF(loss)} weg.`, sub: `«Schlecht» heisst: eines der schlechtesten 5 von 100 Jahren. Gemessen an ${fmtCHF(total)}. Schätzung, keine Prognose.` };
}
function plainZiel(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0) && !(ctx.state.plan?.input?.kapital > 0) && !(ctx.state.plan?.input?.monatlich > 0)) return null;
  const inp = A.buildMcInputs(ctx.state, st, ctx.blAnnahmen, { nPaths: 1000, seed: 42 }, lookOf(ctx));
  const r = A.runMonteCarlo(inp);
  if (r.pHitEnd == null) return null;
  const n = Math.round(r.pHitEnd * 10);
  const level = r.pHitEnd >= 0.6 ? 'gruen' : r.pHitEnd >= 0.35 ? 'gelb' : 'rot';
  return { value: n, p: r.pHitEnd, level, target: inp.target, years: inp.years, monthly: inp.monthlyDeposit,
    satz: `In ${n} von 10 Szenarien erreichst du ${fmtCHF(inp.target)} in ${inp.years} Jahren.`, sub: `Mit ${fmtCHF(inp.monthlyDeposit)} pro Monat. Eine Schätzung aus Renditeannahmen, keine Prognose.` };
}
function plainBlick(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0)) return null;
  const lt = A.lookThroughPortfolio(st.positions, ctx.state.fx, ctx.lookCatalog);
  const reg = Object.entries(lt.regionen || {}).filter(([k]) => REGION_NAMES[k]);
  const sum = reg.reduce((s, [, v]) => s + (v.pct || 0), 0);
  if (!reg.length || !(sum > 0)) return null;
  reg.sort((a, b) => b[1].pct - a[1].pct);
  const top = reg[0];
  const pct = top[1].pct / sum * 100;
  return { value: Math.round(pct), region: top[0], list: reg.slice(0, 5).map(([k, v]) => ({ k, label: REGION_LABEL[k], pct: v.pct / sum * 100 })),
    satz: `Etwa ${Math.round(pct)} % deiner Aktien stecken in ${REGION_NAMES[top[0]]}.`, sub: `Aufgeschlüsselt über die Index-Factsheets deiner ETF (Stand ${lt.stand || 'datiert'}). Eine Näherung.` };
}
function plainPerf(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0)) return null;
  const rep = A.performanceReport(ctx.state, st, ctx.today);
  const by = Object.values(rep.byBaustein || {});
  const gv = by.reduce((s, x) => s + (x.gv || 0), 0);
  const kosten = by.reduce((s, x) => s + (x.kosten || 0), 0);
  if (!(kosten > 0)) return null;
  return { value: gv, pct: gv / kosten * 100, level: gv >= 0 ? 'gruen' : 'gelb',
    satz: gv >= 0 ? `Deine Anlagen sind ${fmtCHF(gv)} mehr wert, als du bezahlt hast.` : `Deine Anlagen sind ${fmtCHF(-gv)} weniger wert, als du bezahlt hast.`, sub: 'Einfacher Vergleich Wert gegen Einstand, ohne Liquidität. Der genaue Rechenweg steht in den Details.' };
}
function plainKs(ctx) {
  const ks = A.ks36(ksInput(ctx));
  const level = ks.missing ? 'grau' : ks.level;
  return { level, satz: ks.allPass && !ks.missing ? 'Du giltst gemäss deinen Angaben als privater Anleger.' : ks.sentence, sub: 'Vorprüfung nach Kreisschreiben 36 der ESTV. Hilfsraster, keine Steuerberatung.' };
}

export function bind(ctx) {
  const root = document.querySelector('.analyse');
  if (!root) return;
  root.querySelectorAll('#mcForm input[type=range], #mcForm input[type=number]').forEach(el => {
    el.addEventListener('input', () => {
      whatIf = readWhatIf(root);
      const box = document.getElementById('mcOut');
      if (box) box.innerHTML = zielOut(ctx, whatIf);
    });
  });
  root.querySelectorAll('#twForm input[type=range], #twForm input[type=number]').forEach(el => {
    el.addEventListener('input', () => {
      twOverrides = readTw(root);
      const box = document.getElementById('twOut');
      if (box) box.innerHTML = taiwanOut(ctx, twOverrides);
    });
  });
}

function readWhatIf(root) {
  const g = name => root.querySelector(`[name="${name}"]`)?.value;
  return {
    monthly: num(g('monthly')),
    years: num(g('years')),
    equityShare: num(g('equityShare')),
    fees: num(g('fees')),
    target: num(g('target')),
    nPaths: 2000, seed: 42,
  };
}
function readTw(root) {
  const g = name => num(root.querySelector(`[name="${name}"]`)?.value);
  return { welt: g('tw_welt'), em: g('tw_em'), schweiz: g('tw_schweiz'), gold: g('tw_gold') };
}
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }

// ---------- Übersicht ----------
function uebersicht(ctx) {
  const { state, status: st } = ctx;
  const zielCHF = state.settings?.vermoegenZiel || 500000;
  const alerts = alertsOf(ctx);
  const rot = alerts.filter(a => a.level === 'rot').length;
  const level = !st.total ? 'grau' : rot ? 'rot' : alerts.length ? 'gelb' : 'gruen';
  const sentence = !st.total
    ? 'Noch kein Depot in der App. Der Zielpfad funktioniert auch mit einem Aufbauplan; Positionen machen Durchblick, Performance und Risiko lebendig.'
    : rot
      ? `${rot} wichtige Warnung${rot > 1 ? 'en' : ''} — zuerst die Limiten und den Risikopuffer ansehen.`
      : alerts.length
        ? 'Das Depot ist im Blick, aber ein paar Punkte verdienen eine Prüfung.'
        : `Gesamtvermögen ${fmtCHF(st.total)}. Nächster Blick: liegt der Zielpfad für ${fmtCHF(zielCHF)} in Reichweite?`;
  let h = head(level, sentence, kurseLine(ctx));
  h += `<section class="grid4 an-tiles">${[
    ['Zielpfad', '#analyse/ziel', 'Monte-Carlo zum Vermögensziel, mit Schiebereglern.'],
    ['Durchblick', '#analyse/blick', 'Region, Währung, Sektor, Überlappung, Nvidia-Anteil.'],
    ['Performance', '#analyse/performance', 'Dietz und XIRR, Bausteine, Scoreboard.'],
    ['Risiko', '#analyse/risiko', 'Historische Stress-Analogien und Taiwan-Annahmen.'],
    ['Kosten & Steuern', '#analyse/kosten', 'TCO und die KS-36-Ampel.'],
    ['Journal', '#analyse/journal', 'Thesen, Pre-Mortem, Reviews, Verhaltens-Spiegel.'],
    ['Bericht', '#analyse/bericht', 'Monatsbrief, Drucken, CSV.'],
    ['Rebalancing', '#rebalancing', 'Bänder, Kosten, nächster Termin.'],
  ].map(([t, href, s]) => `<a class="card ampelcard" href="${href}"><div><h3>${t}</h3><p>${s}</p></div></a>`).join('')}</section>`;
  if (alerts.length) {
    h += `<section class="card"><h2>Hinweise</h2><ul class="an-alerts">${alerts.slice(0, 8).map(a => `<li class="lv-${a.level}">${ampel(a.level)}<div><b>${esc(a.titel)}</b><p>${esc(a.text)}</p></div><a class="btn" href="${a.href}">Ansehen</a></li>`).join('')}</ul></section>`;
  }
  h += `<p class="muted small">Alle Modellzahlen sind Schätzungen. Historische Schocks tragen Quelle und Datum. Was live sein muss und nicht vorliegt, bleibt leer oder manuell.</p>`;
  return h;
}

function kurseLine(ctx) {
  const k = ctx.kurse;
  if (k && (k.stand || k.asOf)) return `Kurse vom ${fmtDate(k.stand || k.asOf)}${k.quelle ? ` · ${esc(k.quelle)}` : ''}. Manuelle Kurse in einer Position behalten Vorrang.`;
  return 'Keine Kursdatei geladen — Kurse kommen aus deinen Positionen (manuell). Der Updater legt später eine datierte Datei ab.';
}

function alertsOf(ctx) {
  const rebal = A.nextRebalanceDate(ctx.state.lastRebalance, 6, ctx.today);
  const ks = ctx.ks || A.ks36(ksInput(ctx));
  const thesen = A.matchThesen(ctx.status?.positions || [], ctx.thesenStatus);
  return A.evaluateAlerts({ status: ctx.status, state: ctx.state, ks, rebal, today: ctx.today, thesen });
}

function ksInput(ctx) {
  const s = ctx.state.ks36 || {};
  const year = s.jahr || new Date((ctx.today || '') + 'T00:00:00').getFullYear() || new Date().getFullYear();
  const fromTx = A.umsatzFromTransactions(ctx.state.transactions, year);
  const holds = (ctx.state.positions || []).map(p => ({ kaufdatum: p.kaufdatum, sold: false }));
  for (const e of (ctx.state.journal?.entries || [])) {
    if (e.typ === 'verkauf') holds.push({ kaufdatum: e.kaufdatum, sold: true, soldDate: e.date });
  }
  return {
    today: ctx.today,
    holdings: holds,
    startbestandJahr: s.startbestandJahr,
    umsatzJahr: s.umsatzJahr != null ? s.umsatzJahr : (fromTx.umsatz || null),
    reineinkommen: s.reineinkommen,
    realisierteGewinne: s.realisierteGewinne != null ? s.realisierteGewinne : fromTx.realisierteGewinne,
    fremdkapital: !!s.fremdkapital,
    derivate: s.derivate || 'keine',
  };
}

// ---------- Zielpfad ----------
function ziel(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0) && !(ctx.state.plan?.kapital > 0) && !((ctx.state.plan?.monatlich) > 0)) {
    return head('grau', 'Für den Zielpfad braucht es ein Startvermögen oder einen Aufbauplan.', 'Lege Positionen an oder erstelle einen Plan — die Simulation verwendet die erwarteten Renditen und Volatilitäten des Genius-Modells.')
      + `<div class="card btns"><a class="btn primary" href="#aufbau">Zum Aufbauplan</a><a class="btn" href="#portfolio">Positionen</a></div>`;
  }
  const wi = whatIf || defaultsWhatIf(ctx);
  let h = head('gelb', `Wie wahrscheinlich ist das Ziel von ${fmtCHF(wi.target || 500000)} bis in ${wi.years} Jahren?`, 'Monte-Carlo mit den erwarteten Renditen, Volatilitäten und Korrelationen des Fundament-Genius (Black-Litterman-light). Die Bänder sind Schätzungen, keine Prognose.');
  h += `<section class="card"><h2>Was wäre wenn</h2>
    <form id="mcForm" class="mc-form" onsubmit="return false">
      <label>Monatliche Einzahlung (CHF)<input type="range" name="monthly" min="0" max="10000" step="100" value="${esc(wi.monthly ?? 0)}"><output>${fmtNum(wi.monthly ?? 0)}</output></label>
      <label>Horizont (Jahre)<input type="range" name="years" min="3" max="40" step="1" value="${esc(wi.years)}"><output>${esc(wi.years)}</output></label>
      <label>Aktienanteil (%)<input type="range" name="equityShare" min="0" max="100" step="1" value="${esc(Math.round((wi.equityShare ?? 0)) )}"><output>${esc(Math.round(wi.equityShare ?? 0))} %</output></label>
      <label>Kosten p.a. (%)<input type="range" name="fees" min="0" max="1.5" step="0.05" value="${esc(wi.fees ?? 0.2)}"><output>${fmtNum(wi.fees ?? 0, 2)} %</output></label>
      <label>Ziel (CHF)<input type="number" name="target" min="0" step="10000" value="${esc(wi.target ?? 500000)}"></label>
    </form>
    <p class="muted small">Aktienanteil verschiebt die Mischung gegen Liquidität; der Goldanteil bleibt, soweit er ins Total passt. Kosten werden von der erwarteten Rendite abgezogen (TER plus, was du hier setzt).</p>
    </section>`;
  h += `<div id="mcOut">${zielOut(ctx, wi)}</div>`;
  return h;
}

function defaultsWhatIf(ctx) {
  const inp = A.buildMcInputs(ctx.state, ctx.status, ctx.blAnnahmen, {}, lookOf(ctx));
  return {
    monthly: inp.monthlyDeposit,
    years: inp.years,
    equityShare: Math.round(inp.equityShare * 100),
    fees: Math.round((inp.feeAnnual || 0) * 10000) / 100,
    target: inp.target,
  };
}

function lookOf(ctx) {
  const lt = A.lookThroughPortfolio(ctx.status?.positions || [], ctx.state.fx, ctx.lookCatalog);
  const tco = A.estimateTco(ctx.status?.positions || [], ctx.state.fx, ctx.costAssumptions || {}, { terOf: p => terOf(p, ctx) });
  return { regionBlocks: lt.regionBlocks, ter: tco.terPct || 0, ...lt };
}

function zielOut(ctx, wi) {
  // keep outputs on sliders in sync
  const form = typeof document !== 'undefined' ? document.getElementById('mcForm') : null;
  if (form) {
    const setOut = (name, txt) => { const l = form.querySelector(`[name="${name}"]`); const o = l?.parentElement.querySelector('output'); if (o) o.textContent = txt; };
    setOut('monthly', fmtNum(wi.monthly ?? 0));
    setOut('years', String(wi.years));
    setOut('equityShare', `${Math.round(wi.equityShare ?? 0)} %`);
    setOut('fees', `${fmtNum(wi.fees ?? 0, 2)} %`);
  }
  const inp = A.buildMcInputs(ctx.state, ctx.status, ctx.blAnnahmen, {
    monthly: wi.monthly, years: wi.years, equityShare: wi.equityShare, fees: wi.fees, target: wi.target, nPaths: 2000, seed: 42,
  }, lookOf(ctx));
  const r = A.runMonteCarlo(inp);
  const p = r.pHitEnd;
  const level = p == null ? 'grau' : p >= 0.6 ? 'gruen' : p >= 0.35 ? 'gelb' : 'rot';
  const sentence = p == null
    ? 'Kein Ziel gesetzt.'
    : `Geschätzte Wahrscheinlichkeit, das Ziel am Horizont zu erreichen: <b>${fmtPct(p * 100, 0)}</b>. Median-Endvermögen ${fmtCHF(r.median)} (5.–95. Perzentil: ${fmtCHF(r.p5)} bis ${fmtCHF(r.p95)}).`;
  let h = `<section class="card">${ampel(level, true)}<div><p class="lead-s">${sentence}</p><p class="muted">«Jederzeit erreicht» (Pfad berührt das Ziel vorher): ${p == null ? '–' : fmtPct(r.pHitAnytime * 100, 0)}. ${r.medianYearsToHit != null ? `Median der Erstberührung: ${fmtNum(r.medianYearsToHit, 1)} Jahre.` : ''}</p></div></section>`;
  h += `<section class="card"><h2>Fächer der Vermögenpfade</h2>${fanSvg(r.fan, r.target)}<ul class="legend"><li><i class="lg lg-95"></i> 5.–95. Perzentil</li><li><i class="lg lg-75"></i> 25.–75. Perzentil</li><li><i class="lg lg-50"></i> Median</li><li><i class="lg lg-ziel"></i> Ziel</li></ul><p class="muted small">${r.label} ${inp.nPaths} Pfade, Start ${fmtCHF(inp.startWealth)}, monatlich ${fmtCHF(inp.monthlyDeposit)}.</p></section>`;
  h += fach(`<p>Gewichte in der Simulation (Summe 1):</p><div class="tablewrap"><table><thead><tr><th>Baustein</th><th class="r">Gewicht</th><th class="r">μ p.a.</th><th class="r">σ p.a.</th></tr></thead><tbody>${inp.keys.map((k, i) => `<tr><td>${esc(k)}</td><td class="r">${fmtPct(inp.weights[i] * 100)}</td><td class="r">${fmtPct(inp.mu[i] * 100)}</td><td class="r">${fmtPct(inp.vol[i] * 100)}</td></tr>`).join('')}</tbody></table></div>${inp.notes.map(n => `<p class="muted small">${esc(n)}</p>`).join('')}`);
  return h;
}

function fanSvg(fan, target) {
  if (!fan || !fan.length) return '<p class="muted">Keine Pfade.</p>';
  const w = 680, h = 300, pL = 58, pR = 16, pT = 16, pB = 36;
  const ys = fan.flatMap(f => [f.p5, f.p95, target].filter(x => x != null));
  const yMax = Math.max(...ys, 1) * 1.05;
  const yMin = 0;
  const x = (i, n) => pL + (i / Math.max(1, n - 1)) * (w - pL - pR);
  const y = v => pT + (1 - (v - yMin) / (yMax - yMin)) * (h - pT - pB);
  const pts = (key) => fan.map((f, i) => `${x(i, fan.length)},${y(f[key])}`).join(' ');
  const area = (lo, hi) => {
    const up = fan.map((f, i) => `${x(i, fan.length)},${y(f[hi])}`).join(' ');
    const dn = fan.map((f, i) => `${x(i, fan.length)},${y(f[lo])}`).reverse().join(' ');
    return `${up} ${dn}`;
  };
  const grid = [];
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = yMin + (yMax - yMin) * i / ticks;
    const yy = y(v);
    grid.push(`<line x1="${pL}" x2="${w - pR}" y1="${yy}" y2="${yy}" class="g"/>`);
    grid.push(`<text x="${pL - 8}" y="${yy + 4}" class="tl" text-anchor="end">${esc(fmtNum(v, 0))}</text>`);
  }
  fan.forEach((f, i) => {
    grid.push(`<text x="${x(i, fan.length)}" y="${h - 10}" class="tl" text-anchor="middle">${f.year}</text>`);
  });
  const ziel = target != null ? `<line x1="${pL}" x2="${w - pR}" y1="${y(target)}" y2="${y(target)}" class="ziel"/>` : '';
  return `<svg class="fan" viewBox="0 0 ${w} ${h}" role="img" aria-label="Fächerchart der simulierten Vermögenpfade">${grid.join('')}<polygon class="b95" points="${area('p5', 'p95')}"/><polygon class="b75" points="${area('p25', 'p75')}"/><polyline class="med" points="${pts('p50')}"/>${ziel}</svg>`;
}

// ---------- Durchblick ----------
function blick(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0)) return head('grau', 'Ohne Positionen gibt es nichts durchzuleuchten.', '') + `<div class="card btns"><a class="btn primary" href="#portfolio">Positionen erfassen</a></div>`;
  const lt = A.lookThroughPortfolio(st.positions, ctx.state.fx, ctx.lookCatalog);
  const nvidia = A.alreadyInEtfs('NVIDIA', lt)[0] || A.alreadyInEtfs('Nvidia', lt)[0];
  const apple = A.alreadyInEtfs('Apple', lt)[0];
  const sentence = nvidia
    ? `Im Look-through stecken bereits rund <b>${fmtPct(nvidia.pct)}</b> NVIDIA (Index-Näherung, ${lt.stand || 'datiert'}). Ein zusätzlicher Einzeltitel würde die Konzentration erhöhen.`
    : apple
      ? `Grösstes bekanntes Einzeltitel-Gewicht im Look-through: ${esc(apple.name)} mit rund ${fmtPct(apple.pct)} (Index-Näherung).`
      : 'Look-through über datierte Index-Factsheets, wo vorhanden — sonst bleibt das Feld leer statt erfunden.';
  let h = head('gelb', sentence, lt.disclaimer || '');
  h += blockBars('Regionen', lt.regionen, { usa: 'USA', japan: 'Japan', schweiz: 'Schweiz', vereinigtesKoenigreich: 'UK', kanada: 'Kanada', uebrigeDM: 'Übrige DM', em: 'Schwellenländer', gold: 'Gold', unmapped: 'Nicht aufgeschlüsselt' });
  h += blockBars('Wirtschaftliche Währung (Näherung nach Listing-Land, nicht Handelswährung des ETF)', lt.waehrung, { USD: 'USD', JPY: 'JPY', GBP: 'GBP', CAD: 'CAD', CHF: 'CHF', uebrigeDM: 'Übrige DM (EUR u. a.)', Gold: 'Gold', unmapped: 'Unbekannt' });
  h += blockBars('Sektoren', lt.sektoren, null);
  h += `<section class="card"><h2>Konzentration</h2>
    <p>HHI über bekannte Emittenten: <b>${fmtNum(lt.hhiIssuer, 0)}</b> (0–10'000). Anteil der Top-10 bekannten Emittenten: <b>${fmtPct(lt.top10.pct)}</b>. Erfasster Look-through der Top-Titel: ${fmtPct(lt.knownHoldingsPct)} — der Rest der Fondsbestände ist nicht in der datierten Top-Liste, der HHI ist deshalb eine Untergrenze der Konzentration.</p>
    ${table(lt.issuers.slice(0, 12), [
      { label: 'Emittent', fn: r => esc(r.name) },
      { label: 'Anteil am Look-through', fn: r => fmtPct(r.pct), cls: 'r' },
      { label: 'CHF', fn: r => fmtCHF(r.chf), cls: 'r' },
    ])}</section>`;
  if (lt.overlaps.length) {
    h += `<section class="card"><h2>ETF-Überlappung</h2><p class="muted">Summe der gemeinsamen Top-Titel-Gewichte (Index-Näherung). Zwei Welt-ETF überlappen sich fast vollständig in den bekannten Top-10.</p>
      ${table(lt.overlaps.slice(0, 8), [
        { label: 'Paar', fn: r => `${esc(r.a)} · ${esc(r.b)}` },
        { label: 'gemeinsame Top-Gewichte', fn: r => fmtPct(r.overlapPctOfEachFund), cls: 'r' },
      ])}</section>`;
  }
  h += fach(`<p>Quelle Look-through: ${esc(ctx.lookCatalog?.titel || '')}, Stand ${esc(ctx.lookCatalog?.stand || '')}.</p>
    <ul>${(lt.items || []).map(it => `<li><b>${esc(it.pos.titel)}</b> (${esc(it.art)}): ${esc(it.hinweis || '')}${it.stand ? ` — Stand ${esc(it.stand)}` : ''}${it.quelle ? ` — ${esc(it.quelle)}` : ''}</li>`).join('')}</ul>`);
  return h;
}

function blockBars(title, obj, labels) {
  const rows = Object.entries(obj || {}).map(([k, v]) => ({ k, label: (labels && labels[k]) || k, ...v })).sort((a, b) => b.pct - a.pct);
  if (!rows.length) return `<section class="card"><h2>${esc(title)}</h2><p class="muted">Keine geprüften Daten.</p></section>`;
  return `<section class="card"><h2>${esc(title)}</h2><ul class="bars">${rows.map(r => `<li><span class="bl">${esc(r.label)}</span><span class="bt"><i style="width:${Math.max(0, r.pct)}%"></i></span><span class="bv">${fmtPct(r.pct)}</span></li>`).join('')}</ul></section>`;
}

function table(rows, cols) {
  if (!rows.length) return '<p class="muted">Keine Zeilen.</p>';
  return `<div class="tablewrap"><table><thead><tr>${cols.map(c => `<th class="${c.cls || ''}">${c.label}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.cls || ''}">${c.fn(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- Performance ----------
function performance(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0)) return head('grau', 'Ohne Positionen keine Performance-Rechnung.', '') + `<a class="btn primary" href="#portfolio">Positionen</a>`;
  const rep = A.performanceReport(ctx.state, st, ctx.today);
  const level = rep.allDated ? 'gelb' : 'grau';
  const sentence = rep.allDated
    ? `Money-weighted Return (XIRR, Schätzung): <b>${rep.irr != null ? fmtPct(rep.irr * 100) : '–'}</b> p.a. Modified Dietz: <b>${rep.dietZ?.md != null ? fmtPct(rep.dietZ.md * 100) : '–'}</b> über die Periode, annualisiert ${rep.dietZ?.annualized != null ? fmtPct(rep.dietZ.annualized * 100) : '–'}.`
    : 'Für einen echten Money-weighted Return fehlen noch Kaufdaten. Unten steht der einfache Kursgewinn (Wert vs. Einstand) — das ist kein TWR.';
  let h = head(level, sentence, rep.caveat);
  h += `<section class="card"><h2>Nach Baustein</h2>${table(Object.entries(rep.byBaustein).map(([k, v]) => ({ k, ...v })), [
    { label: 'Baustein', fn: r => esc(C.LABEL[r.k] || r.k) },
    { label: 'Wert', fn: r => fmtCHF(r.wert), cls: 'r' },
    { label: 'Einstand', fn: r => fmtCHF(r.kosten), cls: 'r' },
    { label: 'G/V', fn: r => fmtCHF(r.gv), cls: 'r' },
    { label: 'einfache Rendite', fn: r => fmtPct((r.ret || 0) * 100), cls: 'r' },
  ])}<p class="muted small">Einfache Rendite = (aktueller Wert − Einstand) / Einstand, in CHF. Kein zeitgewichteter Return.</p></section>`;
  h += `<section class="card"><h2>Nach Thema</h2>${table(Object.values(rep.byThema), [
    { label: 'Thema', fn: r => esc(r.name) },
    { label: 'Wert', fn: r => fmtCHF(r.wert), cls: 'r' },
    { label: 'G/V', fn: r => fmtCHF(r.gv), cls: 'r' },
    { label: 'einfache Rendite', fn: r => fmtPct((r.ret || 0) * 100), cls: 'r' },
  ])}</section>`;
  const sb = A.scoreboardRows(st.positions, ctx.state.fx, ctx.kurse, ctx.ideas, { worldTicker: 'URTH' });
  h += `<section class="card"><h2>Ehrliches Scoreboard</h2><p>Jede Idee gegen ihren Themen-ETF und gegen einen Welt-ETF — <b>nur</b>, wenn eine datierte Kursreihe seit dem Kauf vorliegt. Sonst bleibt die Differenz leer, statt eine Zahl zu erfinden.</p>`;
  if (!sb.rows.length) h += '<p class="muted">Keine Positionen im Baustein «Eigene Ideen».</p>';
  else h += table(sb.rows, [
    { label: 'Position', fn: r => `${esc(r.titel)}${r.kategorie ? ` <span class="tag">${esc(r.kategorie)}</span>` : ''}` },
    { label: 'einfache Rendite', fn: r => fmtPct((r.ret || 0) * 100), cls: 'r' },
    { label: 'vs. Welt-ETF', fn: r => r.vsWorld != null ? fmtPct(r.vsWorld * 100) : '–', cls: 'r' },
    { label: 'vs. Themen-ETF', fn: r => r.vsBench != null ? fmtPct(r.vsBench * 100) : '–', cls: 'r' },
    { label: 'Hinweis', fn: r => esc(r.caveat) },
  ]);
  const rej = A.rejectedScoreboard(ctx.state.rejectedIdeas || rejectedFromWatch(ctx), ctx.kurse);
  h += `<h3>Was hat dein Nein gekostet?</h3><p class="muted">Ideen, die du abgelehnt oder nur beobachtet hast, ab dem Datum des Entscheids. Ohne Historie keine Zahl.</p>`;
  if (!rej.length) h += '<p class="muted">Noch keine abgelehnten Ideen mit Datum. Im Journal oder in der Beobachtungsliste ein Entscheiddatum festhalten.</p>';
  else h += table(rej, [
    { label: 'Idee', fn: r => `${esc(r.name)} <span class="muted">${esc(r.ticker || '')}</span>` },
    { label: 'seit', fn: r => fmtDate(r.date) },
    { label: 'Idee', fn: r => r.ideaRet != null ? fmtPct(r.ideaRet * 100) : '–', cls: 'r' },
    { label: 'Welt', fn: r => r.worldRet != null ? fmtPct(r.worldRet * 100) : '–', cls: 'r' },
    { label: 'Differenz', fn: r => r.costOfNo != null ? fmtPct(r.costOfNo * 100) : '–', cls: 'r' },
  ]);
  h += `</section>`;
  h += fach(`<p>${esc(rep.caveat)}</p>${rep.missingDates?.length ? `<p>Ohne Kaufdatum: ${rep.missingDates.map(p => esc(p.titel)).join(', ')}.</p>` : ''}`);
  return h;
}

function rejectedFromWatch(ctx) {
  // watchlist keys theme/idea — we only have a date if stored as objects; default watchlist is string keys.
  const out = [];
  for (const r of (ctx.state.rejectedIdeas || [])) out.push(r);
  return out;
}

// ---------- Risiko ----------
function risiko(ctx) {
  const st = ctx.status;
  if (!(st?.total > 0)) return head('grau', 'Ohne Vermögen kein Stress-Test.', '');
  const bundle = ctx.stressBundle;
  const results = A.applyAllStress(st.positions, ctx.state.fx, bundle, ctx.lookCatalog, ctx.state.liquiditaet || 0, ctx.state.settings?.limits);
  const tol = ctx.state.settings?.limits?.lossTolerance ?? -30;
  const worst = results.filter(r => r.lossPct != null && (r.scenario.schocks && Object.keys(r.scenario.schocks).length)).sort((a, b) => a.lossPct - b.lossPct)[0];
  const vsTol = worst && worst.lossPct < tol;
  const lt = lookOf(ctx);
  const muBl = ctx.blAnnahmen ? BL.expectedReturns(ctx.blAnnahmen) : null;
  const cov = ctx.blAnnahmen ? BL.covariance(ctx.blAnnahmen) : null;
  const eqW = {};
  const total = st.total || 1;
  for (const k of A.BLOCKS) eqW[k] = ((lt.regionBlocks?.[k] || 0) / 100) * ((st.by.basis + st.by.ideen) / total);
  const goldW = (st.by.gold || 0) / total;
  const cashW = (st.by.liq || 0) / total;
  const vol = cov ? A.portfolioVolFromWeights(eqW, cov) : null;
  const volTotal = vol != null ? Math.sqrt(vol * vol + (goldW * A.GOLD_VOL) ** 2) : null;
  const mu = muBl ? A.expectedMuFromWeights(eqW, muBl, goldW, cashW) : null;
  const var95 = (mu != null && volTotal != null) ? A.varCvarNormal(st.total, mu, volTotal, 0.95, 1) : null;
  const mc = A.runMonteCarlo({ ...A.buildMcInputs(ctx.state, st, ctx.blAnnahmen, { years: 10, nPaths: 1500, seed: 42 }, lt) });
  const dd = mc.maxDdMedian;
  const ddLevel = dd != null && dd * 100 <= tol ? 'rot' : 'gelb';
  let h = head(vsTol ? 'rot' : 'gelb',
    worst ? `Härtestes historisches Analogon in der Datei: <b>${esc(worst.scenario.titel)}</b> mit geschätztem Vermögensrückgang von ${fmtPct(worst.lossPct)} (${fmtCHF(worst.lossCHF)}). Deine Toleranz liegt bei ${fmtPct(tol)}.` : 'Stressszenarien mit Quelle und Datum.',
    'Historische Index-Drawdowns sind keine Prognose. Wo ein Fenster ein Kalenderjahr ist, steht das dabei. Gold ohne geprüfte Zahl im selben Fenster bleibt unberührt.');
  h += `<section class="card"><h2>Kennzahlen (Modell, Schätzung)</h2>
    <ul class="scenario-pills">
      <li><span>Erwartete Volatilität</span><b>${volTotal != null ? fmtPct(volTotal * 100) : '–'}</b><small>Aktien aus BL-Kovarianz, Gold-Volatilität ${fmtPct(A.GOLD_VOL * 100)} Annahme, Korrelation 0</small></li>
      <li class="${ddLevel === 'rot' ? 'is-base' : ''}"><span>Median max. Drawdown (MC, 10 J.)</span><b>${dd != null ? fmtPct(dd * 100) : '–'}</b><small>vs. Toleranz ${fmtPct(tol)}</small></li>
      <li><span>VaR 95 % (1 Jahr)</span><b>${var95 ? fmtPct(var95.varPct) : '–'}</b><small>${var95 ? var95.label : ''}</small></li>
      <li><span>CVaR 95 % (1 Jahr)</span><b>${var95 ? fmtPct(var95.cvarPct) : '–'}</b><small>Normalverteilungs-Annahme, dickere Enden in der Realität</small></li>
    </ul></section>`;
  h += `<section class="card"><h2>Historische Analogien</h2><div class="stress-grid">${results.map(r => stressCard(r, st, tol)).join('')}</div></section>`;
  h += `<section class="card"><h2>Taiwan-Krise — ausdrückliche Annahmen</h2>
    <p>Das ist <b>kein</b> historisches Ereignis und keine publizierte Haus-Zahl. Die Schocks sind Annahmen, die du verschieben kannst, um die Wirkung auf dein Vermögen zu sehen.</p>
    <form id="twForm" class="mc-form" onsubmit="return false">
      <label>Weltaktien (%)<input type="range" name="tw_welt" min="-60" max="10" step="1" value="${esc(twOverrides.welt ?? -25)}"><output>${fmtPct(twOverrides.welt ?? -25, 0)}</output></label>
      <label>Schwellenländer (%)<input type="range" name="tw_em" min="-70" max="10" step="1" value="${esc(twOverrides.em ?? -35)}"><output>${fmtPct(twOverrides.em ?? -35, 0)}</output></label>
      <label>Schweiz (%)<input type="range" name="tw_schweiz" min="-50" max="10" step="1" value="${esc(twOverrides.schweiz ?? -15)}"><output>${fmtPct(twOverrides.schweiz ?? -15, 0)}</output></label>
      <label>Gold (%)<input type="range" name="tw_gold" min="-20" max="40" step="1" value="${esc(twOverrides.gold ?? 10)}"><output>${fmtPct(twOverrides.gold ?? 10, 0)}</output></label>
    </form>
    <div id="twOut">${taiwanOut(ctx, twOverrides)}</div></section>`;
  h += corrMatrix(ctx);
  h += fach(`<p>Faustrechnung auf der Startseite (Aktien × ${ctx.state.settings?.limits?.stressEquity} %, Gold × ${ctx.state.settings?.limits?.stressGold} %) bleibt als grober Puffer. Hier ersetzen datierte Index-Analogien die pauschale Zahl, sobald ein Szenario einen Schock trägt.</p>
    <p>Quellen je Szenario stehen auf der Karte. MSCI World Factsheet 30.11.2026, Dimensional 19.01.2021 (Covid), NZZ/AWP 15.01.2015 (CHF), Business Statistics als Sekundärquelle für 2000–02.</p>`);
  return h;
}

function stressCard(r, st, tol) {
  const sc = r.scenario;
  const has = sc.schocks && Object.keys(sc.schocks).length;
  const level = !has ? 'grau' : (r.lossPct != null && r.lossPct < tol) ? 'rot' : 'gelb';
  const by = { basis: 0, ideen: 0, gold: 0, liq: 0 };
  // liq unchanged
  by.liq = (st.by?.liq || 0);
  for (const row of r.rows) {
    const b = row.baustein || 'basis';
    by[b] = (by[b] || 0) + (row.wertAfter - row.wert);
  }
  return `<article class="stress ${level}">${ampel(level)}<div>
    <h3>${esc(sc.titel)}</h3>
    <p class="muted small">${esc(sc.fenster || '')} · ${esc(sc.art || '')}</p>
    ${has ? `<p class="big">${r.lossPct != null ? fmtPct(r.lossPct) : '–'} <span class="muted">${fmtCHF(r.lossCHF)}</span></p>
      <ul class="mini-by">${C.BAUSTEINE.map(b => `<li>${C.LABEL[b]}: ${fmtCHF(by[b] || 0)}</li>`).join('')}</ul>` : `<p>${esc(sc.hinweis || 'Kein Portfolio-Multiplikator hinterlegt.')}</p>`}
    <p class="src">Quelle: ${esc(sc.quelle || '')}${sc.stand ? ` · Stand ${esc(sc.stand)}` : ''}${sc.url ? ` · <a href="${esc(sc.url)}" target="_blank" rel="noopener">Link</a>` : ''}</p>
    ${(sc.nichtAngewendet || []).length ? `<p class="muted small">${esc((sc.nichtAngewendet || []).join(' '))}</p>` : ''}
  </div></article>`;
}

function taiwanOut(ctx, ov) {
  const form = typeof document !== 'undefined' ? document.getElementById('twForm') : null;
  if (form) {
    for (const k of ['welt', 'em', 'schweiz', 'gold']) {
      const el = form.querySelector(`[name="tw_${k}"]`);
      const o = el?.parentElement.querySelector('output');
      if (o) o.textContent = fmtPct(ov[k] ?? A.taiwanAssumptions().defaults[k], 0);
    }
  }
  const sc = A.taiwanAssumptions(ov);
  const st = ctx.status;
  const r = A.applyStress(st.positions, ctx.state.fx, sc, ctx.lookCatalog, ctx.state.liquiditaet || 0);
  const by = { basis: 0, ideen: 0, gold: 0, liq: 0 };
  by.liq = 0;
  for (const row of r.rows) by[row.baustein] = (by[row.baustein] || 0) + (row.wertAfter - row.wert);
  return `<p class="lead-s">Geschätzte Wirkung: <b>${fmtPct(r.lossPct)}</b> (${fmtCHF(r.lossCHF)}). Nach Baustein: ${C.BAUSTEINE.map(b => `${C.LABEL[b]} ${fmtCHF(by[b] || 0)}`).join(' · ')}.</p>
    <p class="muted small">${esc(sc.hinweis)}</p>`;
}

function corrMatrix(ctx) {
  const werte = ((((ctx.blAnnahmen || {}).kovarianz || {}).korrelation) || {}).werte || {};
  const keys = A.BLOCKS;
  if (!Object.keys(werte).length) return '';
  const src = (((ctx.blAnnahmen || {}).kovarianz || {}).korrelation) || {};
  let h = `<section class="card"><h2>Korrelationsmatrix (Aktien-Blöcke)</h2>
    <p class="muted small">Quelle: ${esc(src.quelleLongRun || '')}${src.url ? ` · <a href="${esc(src.url)}" target="_blank" rel="noopener">Link</a>` : ''}. Gold und Liquidität sind in dieser Matrix nicht enthalten (Annahme 0 in der Simulation).</p>
    <div class="tablewrap"><table class="corr"><thead><tr><th></th>${keys.map(k => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>`;
  for (const i of keys) {
    h += `<tr><th>${esc(i)}</th>`;
    for (const j of keys) {
      if (i === j) { h += '<td class="r">1.00</td>'; continue; }
      const p = werte[`${i}_${j}`] || werte[`${j}_${i}`];
      h += `<td class="r">${p && p.rho != null ? fmtNum(p.rho, 2) : '–'}</td>`;
    }
    h += '</tr>';
  }
  return h + '</tbody></table></div></section>';
}

// ---------- Kosten & Steuern ----------
function kosten(ctx) {
  const st = ctx.status;
  const tco = A.estimateTco(st.positions || [], ctx.state.fx, ctx.costAssumptions || {}, {
    terOf: p => terOf(p, ctx),
  });
  const ks = A.ks36(ksInput(ctx));
  const note = A.irishVsUsNote();
  let h = head(ks.level, ks.sentence, ks.quelle + (ks.url ? ` (${ks.url})` : ''));
  h += `<section class="card"><h2>Kreisschreiben Nr. 36 — Vorprüfung</h2>
    <ul class="ks-list">${ks.criteria.map(c => `<li>${ampel(c.ok === true ? 'gruen' : c.ok === false ? 'rot' : 'grau')}<div><b>${esc(c.titel)}</b><p class="muted">${esc(c.detail)}</p></div></li>`).join('')}</ul>
    <form id="ksForm" class="form ks-form">
      <label>Reineinkommen in der Steuerperiode (CHF, manuell)<input name="reineinkommen" inputmode="decimal" value="${esc(ctx.state.ks36?.reineinkommen ?? '')}"></label>
      <label>Realisierte Kapitalgewinne (CHF, manuell)<input name="realisierteGewinne" inputmode="decimal" value="${esc(ctx.state.ks36?.realisierteGewinne ?? '')}"></label>
      <label>Wertschriften + Guthaben zu Jahresbeginn (CHF)<input name="startbestandJahr" inputmode="decimal" value="${esc(ctx.state.ks36?.startbestandJahr ?? '')}"></label>
      <label>Transaktionsvolumen Käufe + Verkäufe im Jahr (CHF)<input name="umsatzJahr" inputmode="decimal" value="${esc(ctx.state.ks36?.umsatzJahr ?? '')}"></label>
      <label class="check"><input type="checkbox" name="fremdkapital" ${ctx.state.ks36?.fremdkapital ? 'checked' : ''}> Fremdkapital / Hebel im Depot</label>
      <label>Derivate<select name="derivate"><option value="keine" ${ctx.state.ks36?.derivate === 'keine' || !ctx.state.ks36?.derivate ? 'selected' : ''}>Keine</option><option value="absicherung" ${ctx.state.ks36?.derivate === 'absicherung' ? 'selected' : ''}>Nur Absicherung eigener Bestände</option><option value="mehr" ${ctx.state.ks36?.derivate === 'mehr' ? 'selected' : ''}>Auch über Absicherung hinaus</option></select></label>
      <div class="btns"><button class="btn primary" type="submit">Ampel aktualisieren</button></div>
    </form>
    <p class="muted small">Das Raster ersetzt keine Steuererklärung und keine Beratung. Wenn nicht alle Kriterien erfüllt sind, folgt die Einzelfallprüfung — nicht automatisch «gewerbsmässig».</p>
  </section>`;
  h += `<section class="card"><h2>Total Cost of Ownership (Schätzung)</h2>
    <p>Gewichtete TER: <b>${fmtPct(tco.terPct, 2)}</b> p.a. ≈ ${fmtCHF(tco.terChf)} pro Jahr auf den aktuellen Bestand. Kommission, Umsatzabgabe, Devisenmarge und Spread fallen beim Handel an (siehe Rebalancing-Vorschlag).</p>
    ${table(tco.rows, [
      { label: 'Position', fn: r => esc(r.titel) },
      { label: 'TER %', fn: r => r.ter ? fmtNum(r.ter, 2) : '–', cls: 'r' },
      { label: 'TER CHF / Jahr', fn: r => fmtCHF(r.terChf, 0), cls: 'r' },
      { label: 'Umsatzabgabe (Kauf)', fn: r => fmtPct(r.stampPct, 3), cls: 'r' },
      { label: 'FX-Marge', fn: r => r.fxPct ? fmtPct(r.fxPct, 2) : '–', cls: 'r' },
    ])}
    <p class="muted small">${esc(tco.hinweis)} Saxo Classic: Kommission 0.08 % min. CHF 3 (fr-CH Produktseite, 06.12.2026), FX ±0.25 %, Custody 0. Gesetzliche Umsatzabgabe 0.075 / 0.15 %.</p>
  </section>`;
  h += `<section class="card"><h2>${esc(note.titel)}</h2><p>${esc(note.text)}</p><p class="muted small">${esc(note.quelle)}</p></section>`;
  const er = ctx.state.steuerErtraege || [];
  h += `<section class="card"><h2>Erträge für den Steuerausweis (manuell)</h2>
    <p class="muted">Dividenden und ausschüttungsgleiche Erträge trägst du aus dem Steuerausweis oder dem Saxo-Report ein. Die App erfindet keine Erträge.</p>
    ${er.length ? table(er, [
      { label: 'Jahr', fn: r => esc(r.jahr) },
      { label: 'Titel', fn: r => esc(r.titel) },
      { label: 'Betrag CHF', fn: r => fmtCHF(r.betrag), cls: 'r' },
      { label: 'Art', fn: r => esc(r.typ || 'Ertrag') },
      { label: '', fn: r => `<button class="icon" data-action="ertrag-del" data-id="${esc(r.id)}" aria-label="Löschen">🗑</button>` },
    ]) : '<p class="muted">Noch keine Einträge.</p>'}
    <form id="ertragForm" class="inline">
      <label>Jahr<input name="jahr" value="${new Date().getFullYear()}" inputmode="numeric"></label>
      <label>Titel<input name="titel" required></label>
      <label>Betrag CHF<input name="betrag" inputmode="decimal" required></label>
      <label>Art<input name="typ" placeholder="Dividende, Zins, …"></label>
      <button class="btn" type="submit">Eintragen</button>
    </form>
  </section>`;
  return h;
}

function terOf(p, ctx) {
  const isin = (p.isin || '').toUpperCase();
  const e = (ctx.state.settings?.etfs || []).find(x => (x.isin || '').toUpperCase() === isin);
  if (e && e.ter != null) return e.ter;
  const u = (ctx.universum || []).find?.(x => (x.isin || '').toUpperCase() === isin) || (ctx.universum?.etfs || []).find(x => (x.isin || '').toUpperCase() === isin);
  return u?.ter;
}

// ---------- Journal ----------
function journal(ctx) {
  const st = ctx.status;
  const thesen = A.matchThesen(st.positions || [], ctx.thesenStatus);
  const mirror = A.behaviorMirror(ctx.state.journal, st.positions, st, ctx.kurse);
  const entries = [...(ctx.state.journal?.entries || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const alerts = alertsOf(ctx).filter(a => a.typ === 'these' || a.typ === 'taktik' || a.typ === 'review' || a.typ === 'drawdown');
  let h = head(thesen.some(t => t.level === 'rot') ? 'rot' : thesen.some(t => t.level === 'gelb') || alerts.length ? 'gelb' : 'gruen',
    'Journal und Thesen-Wächter: jede Wette braucht eine Erwartung, ein Pre-Mortem und einen Blick nach sechs und zwölf Monaten — gegen das Nichtstun.',
    'Thesen-Status kommt aus thesen-status.json (Updater), sobald die Datei existiert. Ohne Datei bleibt die Ampel grau oder manuell.');
  h += `<section class="card"><h2>Thesen-Wächter</h2>`;
  if (!thesen.length) h += '<p class="muted">Keine Positionen im Baustein «Eigene Ideen». Wetten und Kernpositionen erscheinen hier, sobald sie im Depot sind.</p>';
  else h += `<ul class="thesen">${thesen.map(t => `<li class="lv-${t.level || 'grau'}">${ampel(t.level || 'grau')}<div>
      <b>${esc(t.name)}</b> <span class="muted">${esc(t.ticker || '')}</span>
      <p>${esc(t.grund || t.kurz || t.hinweis || 'Noch nicht maschinell geprüft.')}</p>
      ${t.exitCriterion || t.kriterium ? `<p class="muted small">Kriterium: ${esc(t.exitCriterion || t.kriterium)}</p>` : ''}
      ${t.pruefung === 'manuell' || t.manual ? '<span class="tag gelb">manuell prüfen</span>' : ''}
      ${t.stand ? `<p class="muted small">Stand ${esc(fmtDate(t.stand))}${t.quelle ? ' · ' + esc(t.quelle) : ''}</p>` : ''}
    </div></li>`).join('')}</ul>`;
  h += `</section>`;
  h += `<section class="card"><h2>Verhaltens-Spiegel</h2><ul class="mirror">${mirror.notes.map(n => `<li>${ampel(n.level)}<div><b>${esc(n.titel)}</b><p>${esc(n.text)}</p></div></li>`).join('')}</ul></section>`;
  h += `<section class="card"><h2>Entscheidungen</h2>
    <p class="muted">Vor einem Kauf: drei Gegenargumente und ein Pre-Mortem («Warum ist diese Wette in zwei Jahren gescheitert?»). Nach 6 und 12 Monaten: Review gegen das Nichtstun. Taktische Abweichungen brauchen ein Ablaufdatum.</p>
    <div class="btns">
      <button class="btn primary" data-action="jl-new" data-typ="kauf">Kauf dokumentieren</button>
      <button class="btn" data-action="jl-new" data-typ="verkauf">Verkauf</button>
      <button class="btn" data-action="jl-new" data-typ="taktik">Taktische Abweichung</button>
      <button class="btn" data-action="jl-new" data-typ="nein">Idee abgelehnt</button>
    </div>`;
  if (!entries.length) h += '<p class="muted">Noch keine Einträge.</p>';
  else h += `<ul class="journal-list">${entries.map(e => journalItem(e, ctx)).join('')}</ul>`;
  h += `</section>`;
  return h;
}

function journalItem(e, ctx) {
  const due6 = e.date ? A.addMonths(e.date, 6) : null;
  const due12 = e.date ? A.addMonths(e.date, 12) : null;
  const today = ctx.today;
  return `<li>
    <div class="jl-head"><span class="tag">${esc(e.typ)}</span> <b>${esc(e.titel || e.note || 'Eintrag')}</b> <span class="muted">${fmtDate(e.date)}</span></div>
    ${e.expectation ? `<p><b>Erwartung:</b> ${esc(e.expectation)}</p>` : ''}
    ${e.preMortem ? `<p><b>Pre-Mortem:</b> ${esc(e.preMortem)}</p>` : ''}
    ${e.typ === 'taktik' ? `<p>Gültig bis ${fmtDate(e.until)}${e.closed ? ' · geschlossen' : ''}</p>` : ''}
    ${(e.typ === 'kauf' || e.typ === 'these') ? `<p class="muted small">Review 6 Monate (${fmtDate(due6)}): ${e.review6 ? esc(e.review6) : (due6 && due6 <= today ? '<span class="tag gelb">fällig</span>' : 'offen')} · 12 Monate (${fmtDate(due12)}): ${e.review12 ? esc(e.review12) : (due12 && due12 <= today ? '<span class="tag gelb">fällig</span>' : 'offen')}</p>
      ${!e.review6 && due6 && due6 <= today ? `<button class="btn" data-action="jl-review" data-id="${esc(e.id)}" data-which="review6">6-Monats-Review</button>` : ''}
      ${!e.review12 && due12 && due12 <= today ? `<button class="btn" data-action="jl-review" data-id="${esc(e.id)}" data-which="review12">12-Monats-Review</button>` : ''}
      ${e.review6 && !e.review12 && due12 && due12 > today ? '' : ''}` : ''}
    <div class="btns">${e.typ === 'taktik' && !e.closed ? `<button class="btn" data-action="jl-close" data-id="${esc(e.id)}">Schliessen</button>` : ''}
    <button class="btn ghost" data-action="jl-del" data-id="${esc(e.id)}">Löschen</button></div>
  </li>`;
}

export function journalDialog(typ, ctx, prefill = {}) {
  const ideaOpts = ideaOptions(ctx);
  if (typ === 'kauf') {
    return `<form id="jlForm" class="form"><h2>Kauf dokumentieren</h2>
      <input type="hidden" name="typ" value="kauf">
      <label>Idee oder Titel<select name="ideaId"><option value="">— frei —</option>${ideaOpts}</select></label>
      <label>Titel<input name="titel" required value="${esc(prefill.titel || '')}"></label>
      <label>ISIN / Ticker<input name="isin" value="${esc(prefill.isin || '')}" placeholder="ISIN oder Ticker"></label>
      <label>Datum<input type="date" name="date" required value="${esc(prefill.date || ctx.today)}"></label>
      <label class="wide">Erwartung: was soll in 2 Jahren wahr sein?<textarea name="expectation" required rows="3" placeholder="Die These trägt, wenn …"></textarea></label>
      <div id="advocatusBox" class="advocatus"><p class="muted">Wähle eine Idee aus dem Steckbrief, dann erscheinen die drei stärksten Gegenargumente.</p></div>
      <label class="wide">Pre-Mortem: Warum ist diese Wette in zwei Jahren gescheitert?<textarea name="preMortem" required rows="3" placeholder="Ich habe übersehen, dass …"></textarea></label>
      <p class="muted small">Ohne Pre-Mortem lässt sich der Kauf nicht speichern. Die Gegenargumente kommen aus der Gegenthese des Steckbriefs und aus datierten Warnsignalen (Bewertung, Verschuldung, Momentum, Konzentration).</p>
      <div class="btns"><button class="btn primary" type="submit">Im Journal festhalten</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`;
  }
  if (typ === 'taktik') {
    return `<form id="jlForm" class="form"><h2>Taktische Abweichung</h2>
      <input type="hidden" name="typ" value="taktik">
      <label class="wide">Was weicht vom Plan ab?<input name="titel" required></label>
      <label>Gültig bis<input type="date" name="until" required value="${esc(A.addMonths(ctx.today, 3))}"></label>
      <label>Datum<input type="date" name="date" required value="${esc(ctx.today)}"></label>
      <label class="wide">Warum, und wann kehrst du zurück?<textarea name="expectation" required rows="3"></textarea></label>
      <div class="btns"><button class="btn primary" type="submit">Speichern</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`;
  }
  if (typ === 'nein') {
    return `<form id="jlForm" class="form"><h2>Idee abgelehnt</h2>
      <input type="hidden" name="typ" value="nein">
      <label>Idee<select name="ideaId"><option value="">—</option>${ideaOpts}</select></label>
      <label>Name<input name="titel" required></label>
      <label>Ticker<input name="ticker"></label>
      <label>Datum des Neins<input type="date" name="date" required value="${esc(ctx.today)}"></label>
      <label class="wide">Warum nicht?<textarea name="expectation" rows="3"></textarea></label>
      <div class="btns"><button class="btn primary" type="submit">Festhalten</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`;
  }
  return `<form id="jlForm" class="form"><h2>${typ === 'verkauf' ? 'Verkauf' : 'Eintrag'}</h2>
    <input type="hidden" name="typ" value="${esc(typ)}">
    <label>Titel<input name="titel" required value="${esc(prefill.titel || '')}"></label>
    <label>Datum<input type="date" name="date" required value="${esc(ctx.today)}"></label>
    <label>Kaufdatum (für Haltedauer)<input type="date" name="kaufdatum"></label>
    <label class="wide">Begründung / Erwartung<textarea name="expectation" rows="3"></textarea></label>
    <div class="btns"><button class="btn primary" type="submit">Speichern</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`;
}

export function advocatusHtml(idea, look) {
  const args = A.advocatusArgs(idea, look);
  if (!idea) return '<p class="muted">Keine Idee gewählt — die Gegenthese aus dem Steckbrief erscheint, sobald du eine auswählst. Das Pre-Mortem bleibt Pflicht.</p>';
  return `<h3>Advocatus Diaboli — drei Gegenargumente</h3><ol class="adv-list">${args.map(a => `<li><b>${esc(labelAdv(a.typ))}</b> ${esc(a.text)}${a.quelle ? `<span class="src">${esc(a.quelle)}${a.stand ? ' · ' + esc(a.stand) : ''}</span>` : ''}</li>`).join('')}</ol>`;
}

function labelAdv(t) {
  return { gegenthese: 'Gegenthese', bewertung: 'Bewertung', verschuldung: 'Verschuldung', momentum: 'Momentum', konzentration: 'Konzentration', prozess: 'Prozess' }[t] || t;
}

function ideaOptions(ctx) {
  const rows = [];
  for (const th of (ctx.ideas?.themen || [])) {
    for (const i of (th.ideas || [])) {
      rows.push(`<option value="${esc(th.id)}/${esc(i.id)}" data-ticker="${esc(i.ticker || '')}" data-isin="${esc(i.isin || '')}">${esc(i.kurzname || i.name)} (${esc(i.ticker || '')})</option>`);
    }
  }
  return rows.join('');
}

export function findIdeaFromKey(ideas, key) {
  if (!key || !ideas) return null;
  const [tid, iid] = String(key).split('/');
  const th = Ideas.findTheme(ideas, tid);
  return Ideas.findIdea(th, iid);
}

export function reviewDialog(entry, which) {
  const label = which === 'review6' ? '6-Monats-Review' : '12-Monats-Review';
  return `<form id="reviewForm" class="form"><h2>${label}</h2>
    <p>Entscheidung: <b>${esc(entry.titel || '')}</b> am ${fmtDate(entry.date)}. Erwartung: ${esc(entry.expectation || '–')}</p>
    <label class="wide">Was ist gegenüber dem Nichtstun passiert?<textarea name="text" required rows="4" placeholder="Hätte ich nichts getan, wäre … Tatsächlich ist …"></textarea></label>
    <input type="hidden" name="id" value="${esc(entry.id)}">
    <input type="hidden" name="which" value="${esc(which)}">
    <div class="btns"><button class="btn primary" type="submit">Review speichern</button><button class="btn ghost" type="button" data-action="dlg-close">Abbrechen</button></div></form>`;
}

// ---------- Bericht / Monatsbrief ----------
function bericht(ctx) {
  const st = ctx.status;
  const brief = ctx.monatsbrief;
  const alerts = alertsOf(ctx);
  const ks = A.ks36(ksInput(ctx));
  const onTrack = !alerts.some(a => a.level === 'rot') && (st.total > 0) && Object.values(st.inBand || {}).every(Boolean);
  const drei = threeThings(ctx, alerts, onTrack);
  const decision = brief?.entscheidung || 'Welche eine Entscheidung steht diesen Monat an? Im Journal festhalten.';
  let h = `<article class="monatsbrief card" id="monatsbrief">
    <header><p class="muted">Monatsbrief${brief?.monat ? ' · ' + esc(brief.monat) : ' · ' + monthLabel(ctx.today)}</p>
    <h2>${onTrack ? 'On Track' : 'Noch nicht ganz on track'}</h2></header>
    <p class="lead-s">${brief?.lage || (onTrack
      ? `Das Depot liegt in den Bändern, keine rote Limite. Vermögen ${fmtCHF(st.total)}.`
      : `Es gibt Punkte, die nach einer Entscheidung rufen. Vermögen ${fmtCHF(st.total)}.`)}</p>
    <h3>Drei Dinge</h3>
    <ol class="drei">${drei.map(x => `<li>${x}</li>`).join('')}</ol>
    <h3>Eine Entscheidung</h3>
    <p>${esc(decision)}</p>
    ${brief ? `<p class="muted small">Textteile aus ${esc(brief.datei || 'monatsbrief-JSON')}${brief.stand ? ', Stand ' + esc(brief.stand) : ''}. Persönliche Zahlen kommen nur aus deinem Browser, nicht aus dem Repo.</p>` : '<p class="muted small">Kein Monatsbrief-JSON geladen — die Seite mischt den lokalen Depotstand mit einem kurzen Raster. Der monatliche Inhalt (Lage, Empfehlung) kommt später aus einer datierten Datei, die der Updater nur veröffentlicht, wenn du sie eingespielt hast.</p>'}
    <p class="muted small">In zwei Minuten lesbar. Keine Anlageberatung.</p>
  </article>`;
  h += `<div class="card btns no-print">
    <button class="btn primary" data-action="an-print">Drucken / als PDF sichern</button>
    <button class="btn" data-action="an-csv-pos">CSV Positionen</button>
    <button class="btn" data-action="an-csv-cf">CSV Cashflows</button>
    <button class="btn" data-action="an-csv-lt">CSV Look-through</button>
  </div>`;
  h += `<section class="card print-extra"><h2>Depotüberblick</h2>${table(C.BAUSTEINE.map(b => ({ b, wert: st.by?.[b], pct: st.pct?.[b], ziel: ctx.state.settings?.targets?.[b]?.target })), [
    { label: 'Baustein', fn: r => C.LABEL[r.b] },
    { label: 'CHF', fn: r => fmtCHF(r.wert), cls: 'r' },
    { label: 'Ist', fn: r => fmtPct(r.pct), cls: 'r' },
    { label: 'Ziel', fn: r => r.ziel != null ? `${r.ziel} %` : '–', cls: 'r' },
  ])}<p>Total ${fmtCHF(st.total)}. ${kurseLine(ctx)}</p></section>`;
  return h;
}

function threeThings(ctx, alerts, onTrack) {
  const brief = ctx.monatsbrief;
  if (brief?.drei && brief.drei.length) return brief.drei.map(x => esc(x));
  const out = [];
  for (const a of alerts.slice(0, 3)) out.push(`<b>${esc(a.titel)}:</b> ${esc(a.text)}`);
  const st = ctx.status;
  if (out.length < 3 && st.total > 0) out.push(`Schweiz-Anteil an Aktien: ${st.chShare != null ? fmtPct(st.chShare) : '–'} (Band ${ctx.state.settings?.limits?.chMin}–${ctx.state.settings?.limits?.chMax} %).`);
  if (out.length < 3) out.push('Nächstes Rebalancing und die Steuer-Ampel einmal kurz prüfen.');
  if (onTrack && out.length < 3) out.push('Kein akuter Handlungsdruck — den Aufbauplan weiter abarbeiten.');
  return out.slice(0, 3);
}

function monthLabel(iso) {
  const [y, m] = String(iso || '').split('-');
  const names = ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
  return m ? `${names[Number(m) - 1] || m} ${y}` : '';
}

export function csvPositions(ctx) {
  const rows = ctx.status?.positions || [];
  return A.toCsv(rows, [
    { label: 'Titel', key: 'titel' }, { label: 'ISIN', key: 'isin' }, { label: 'Ticker', key: 'ticker' },
    { label: 'Baustein', key: 'baustein' }, { label: 'Art', key: 'typ' },
    { label: 'Stück', key: 'stueck' }, { label: 'Einstand', key: 'einstand' }, { label: 'Kurs', key: 'kurs' },
    { label: 'Währung', key: 'waehrung' }, { label: 'Wert CHF', fn: r => r.wert },
    { label: 'Kaufdatum', key: 'kaufdatum' },
  ]);
}
export function csvCashflows(ctx) {
  const { flows } = A.cashflowsFromState(ctx.state, ctx.status, ctx.today);
  return A.toCsv(flows, [
    { label: 'Datum', key: 'date' }, { label: 'Art', key: 'typ' }, { label: 'Titel', key: 'titel' }, { label: 'Betrag CHF', key: 'amount' },
  ]);
}
export function csvLookthrough(ctx) {
  const lt = A.lookThroughPortfolio(ctx.status?.positions || [], ctx.state.fx, ctx.lookCatalog);
  return A.toCsv(lt.issuers, [
    { label: 'Emittent', key: 'name' }, { label: 'CHF', key: 'chf' }, { label: 'Anteil %', key: 'pct' },
  ]);
}

export { ksInput, alertsOf, lookOf, terOf };
