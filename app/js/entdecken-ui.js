// Entdecken-Ansicht: Landing, Thema, Titelkarte.
import * as C from './calc.js';
import * as E from './entdecken.js';
import * as Ideas from './ideas.js';

const { fmtCHF, fmtPct, fmtNum, fmtDate } = C;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ampel = (l, big) => `<span class="ampel ${l || 'grau'}${big ? ' big' : ''}" role="img" aria-label="Ampel ${l || 'grau'}"></span>`;
const fach = (inner, title = 'Fachansicht') => `<details class="fach"><summary>${title}<span class="hint">Methode, Gewichte, Quellen</span></summary><div class="fach-body">${inner}</div></details>`;

export function subnav(current = 'entdecken') {
  return `<nav class="an-sub ent-sub" aria-label="Themen und Entdecken"><ul>
    <li><a href="#themen" class="${current === 'themen' ? 'active' : ''}"><span class="nl">Ideen des Monats</span><span class="ns">Ideen</span></a></li>
    <li><a href="#entdecken" class="${current === 'entdecken' ? 'active' : ''}"><span class="nl">Entdecken</span><span class="ns">Entd.</span></a></li>
  </ul></nav>`;
}

export function page(ctx) {
  const data = ctx.entdecken;
  if (!data) {
    return `<div class="entdecken"><h1>Entdecken</h1>${subnav('entdecken')}
      <section class="lead card">${ampel('grau', true)}<div><p class="lead-s">Die Entdecken-Datei ist noch nicht geladen.</p>
      <p class="muted">Erwartet wird eine datierte Datei wie <code>data/entdecken-2026-12.json</code>. In den Einstellungen kannst du sie importieren, oder der Updater legt sie mit <code>python3 updater/monthly.py --entdecken …</code> ab.</p></div></section></div>`;
  }
  const themeId = ctx.path?.themeId;
  const symbol = ctx.path?.ideaId ? decodeURIComponent(ctx.path.ideaId) : null;
  if (themeId) {
    const th = E.findTheme(data, themeId);
    if (!th) return `<div class="entdecken"><h1>Entdecken</h1>${subnav('entdecken')}<section class="card"><p>Thema «${esc(themeId)}» nicht gefunden. <a href="#entdecken">Zur Übersicht</a>.</p></section></div>`;
    if (symbol) {
      const st = E.findStock(th, symbol);
      if (st) return stockPage(ctx, data, th, st);
    }
    return themePage(ctx, data, th);
  }
  return landing(ctx, data);
}

export function teaser(data) {
  if (!data) return '';
  const o = E.overallLists(data);
  const n = E.counts(data);
  const under = (o.undervalued || []).slice(0, 3).map(x => x.name?.split(' ')[0] || x.yahooSymbol).join(' · ');
  return `<section class="card teasers ent-teaser">
    <div class="sechead"><div><h2>Entdecken</h2><p class="muted small">${esc(data.asOf || '')} · ${n.themes} Themen, je Top 10</p></div><span class="tag">Recherche</span></div>
    <p>Pro Thema eine Auswahl der Top 10 mit Fundamentaldaten, Analystenmeinung, Vergleich und einer begründeten Top-3-Empfehlung. Plus die drei am stärksten über- und unterbewerteten Titel — auch über alle Themen hinweg.</p>
    ${under ? `<p class="muted small">Im Gesamtbild eher günstig (unterbewertet, Modell): ${esc(under)}.</p>` : ''}
    <a class="linkish" href="#entdecken">Zum Entdecken-Bereich</a>
  </section>`;
}

function landing(ctx, data) {
  const o = E.overallLists(data);
  const n = E.counts(data);
  const w = E.weightsOf(data);
  const defAll = (data.themes || []).flatMap(t => E.defenceInTheme(t).map(s => ({ t, s })));
  let h = `<div class="entdecken"><h1>Entdecken</h1>${subnav('entdecken')}`;
  h += `<section class="lead card">${ampel('gelb', true)}<div>
    <p class="lead-s">${n.themes} Themen, ${n.stocks} Top-Titel. Stand: ${esc(data.asOf || 'ohne Datum')}. Keine Anlageberatung.</p>
    <p class="muted">${esc(data.disclaimer || '')}</p>
  </div></section>`;
  if (defAll.length) {
    h += defenceBanner(`Im aktuellen Lauf sind ${defAll.length} Titel mit Rüstungsnähe markiert: ${defAll.map(x => `${x.s.name} (${x.s.ticker || x.s.yahooSymbol})`).join(', ')}. Sie erscheinen in den Listen zur Transparenz, nicht als Kaufempfehlung.`);
  }
  h += `<section class="grid2 ent-overall">
    ${mispricingCard('Am stärksten unterbewertet (alle Themen)', o.undervalued, 'unter', data)}
    ${mispricingCard('Am stärksten überbewertet (alle Themen)', o.overvalued, 'ueber', data)}
  </section>`;
  h += `<section class="card"><h2>Themen</h2><div class="themen-tiles">`;
  for (const t of data.themes || []) {
    const top = (t.top3 || []).map(x => shortName(x.name)).join(' · ');
    const def = E.defenceInTheme(t).length;
    const farbe = E.THEME_COLORS[t.id] || '#2a7aa8';
    h += `<a class="tile" href="#entdecken/${esc(t.id)}" style="--tile:${esc(farbe)}">
      <b>${esc((t.name || '').split(' (')[0])}</b>
      ${def ? '<span class="tag rot">Rüstungsnähe</span>' : ''}
      <span>${esc(top)}</span>
    </a>`;
  }
  h += `</div></section>`;
  h += fach(scoringFach(data, w));
  h += `</div>`;
  return h;
}

function mispricingCard(title, rows, kind, data) {
  const items = rows || [];
  return `<section class="card misp ${kind}"><h2>${esc(title)}</h2>
    ${!items.length ? '<p class="muted">Keine Einträge in der Datei.</p>' : `<ol class="misp-list">${items.map(r => {
      const href = themeOfSymbol(data, r.yahooSymbol);
      return `<li>
        <div><b>${href ? `<a href="${href}">${esc(r.name)}</a>` : esc(r.name)}</b>
          <span class="muted">${esc(r.yahooSymbol || '')}${r.themes ? ' · ' + esc((r.themes || []).join(', ')) : ''}</span>
          <p>${esc(r.reasoning || '')}</p>
        </div>
        <span class="idx">${fmtNum(r.mispricingIndexGlobal ?? r.mispricingIndex, 0)}</span>
      </li>`;
    }).join('')}</ol>`}
    <p class="muted small">Fehlbewertungs-Index aus der Recherche-Datei (positiv = günstiger im Verhältnis zu Qualität, Wachstum und Kurszielen). Modellzahl, keine Prognose.</p>
  </section>`;
}

function themeOfSymbol(data, sym) {
  if (!sym) return null;
  for (const t of data.themes || []) {
    if (E.findStock(t, sym)) return `#entdecken/${t.id}/${encodeURIComponent(sym)}`;
  }
  return `#entdecken`;
}

function themePage(ctx, data, th) {
  const watched = ctx.watched || new Set();
  const def = E.defenceInTheme(th);
  let h = `<div class="entdecken" data-ent-theme="${esc(th.id)}"><h1>${esc(th.name)}</h1>${subnav('entdecken')}`;
  h += `<p class="crumb"><a href="#entdecken">Entdecken</a> · ${esc(data.asOf || '')}</p>`;
  h += `<section class="lead card">${ampel(def.length ? 'rot' : 'gelb', true)}<div>
    <p class="lead-s">Top 10 nach dem dokumentierten Score. Darunter die begründete Top 3 und die drei am stärksten über- bzw. unterbewerteten Titel im Thema.</p>
    <p class="muted">Kennzahlen: Yahoo Finance (inoffiziell) und eigene Rechnungen daraus, Stand ${esc(data.asOf || '')}. «Ungeprüft» heisst: nicht gegen den Geschäftsbericht gehalten oder als unsicher markiert. Keine Anlageberatung.</p>
  </div></section>`;
  if (def.length) {
    h += defenceBanner(`In diesem Thema markiert: ${def.map(s => `${s.name} (${s.ticker || s.yahooSymbol}) — ${E.defenceNote(s)}`).join(' ')}`);
  }
  h += top3Block(th, data, watched);
  h += `<div class="grid2 ent-overall">
    ${mispricingCard('3 unterbewertet im Thema', th.undervalued, 'unter', data)}
    ${mispricingCard('3 überbewertet im Thema', th.overvalued, 'ueber', data)}
  </div>`;
  h += `<section class="card"><div class="sechead"><h2>Die Top 10</h2><span class="tag">${(th.stocks || []).length}</span></div>
    <div class="ent-cards">${(th.stocks || []).map(st => stockCard(th, st, data, watched, ctx)).join('')}</div>
  </section>`;
  h += comparisonTable(th, data);
  if ((th.furtherCandidates || []).length) {
    h += `<section class="card"><h2>Weitere Kandidaten</h2><p class="muted">Nicht in den Top 10, aber in der Recherche geführt.</p>
      <ul class="idea-list">${th.furtherCandidates.map(st => `<li><a href="${E.stockHref(th.id, st)}">${esc(st.name)}</a> <span class="muted">${esc(st.yahooSymbol || st.ticker || '')}</span></li>`).join('')}</ul>
    </section>`;
  }
  h += fach(scoringFach(data, E.weightsOf(data), th));
  h += `</div>`;
  return h;
}

function stockPage(ctx, data, th, st) {
  const watched = ctx.watched || new Set();
  return `<div class="entdecken"><h1>${esc(st.name)}</h1>${subnav('entdecken')}
    <p class="crumb"><a href="#entdecken">Entdecken</a> · <a href="#entdecken/${esc(th.id)}">${esc((th.name || '').split(' (')[0])}</a></p>
    ${stockCard(th, st, data, watched, ctx, true)}
    ${fach(scoringFach(data, E.weightsOf(data), th))}
  </div>`;
}

function top3Block(th, data, watched) {
  const rows = th.top3 || [];
  if (!rows.length) return '';
  return `<section class="card ent-top3"><h2>Top 3 Empfehlungen</h2>
    <p class="muted">${esc(data.scoringMethod?.top3Rule || 'Ausgangspunkt die drei höchsten Scores; qualitative Abweichungen stehen in der Begründung.')}</p>
    <ol class="top3-list">${rows.map((r, i) => {
      const st = E.findStock(th, r.yahooSymbol || r.ticker) || r;
      const def = E.isDefenceExposure(st);
      const cat = r.category || E.inferCategory(st, th.top3);
      return `<li>
        <div class="t3-head"><span class="t3-n">${i + 1}</span>
          <div><h3><a href="${E.stockHref(th.id, st)}">${esc(r.name)}</a> ${Ideas.starBtn(E.stockKey(th.id, st), watched, r.name)}</h3>
            <p class="muted">${esc(r.yahooSymbol || r.ticker || '')} · Score ${fmtNum(r.score, 0)} · <span class="tag ${cat === 'Wette' ? 'gelb' : 'gruen'}">${esc(cat)}</span>
            ${def ? `<span class="tag rot">${esc(E.DEFENCE_RULE)}</span>` : ''}</p>
          </div>
        </div>
        <p>${esc(r.reasoning || '')}</p>
        ${def ? `<p class="warn">${esc(E.defenceNote(st))} Keine Kaufempfehlung.</p>` : ''}
        ${!def ? actionBtns(th, st) : actionBtns(th, st, true)}
      </li>`;
    }).join('')}</ol>
  </section>`;
}

function stockCard(th, st, data, watched, ctx, large = false) {
  const def = E.isDefenceExposure(st);
  const cat = E.inferCategory(st, th.top3);
  const f = st.fundamentals || {};
  const a = st.analysts || {};
  const flags = E.flagsForStock(st);
  const unge = flags.filter(x => x.ungeprueft);
  const euro = E.isEuropeUnderweight(st);
  const src = data.sources || {};
  const price = st.price;
  return `<article class="ent-card ${def ? 'is-defence' : ''} ${large ? 'large' : ''}" id="stk-${esc(st.yahooSymbol || st.ticker)}">
    <header>
      <span class="rank">${st.rank || '–'}</span>
      <div>
        <h3><a href="${E.stockHref(th.id, st)}">${esc(st.name)}</a> ${Ideas.starBtn(E.stockKey(th.id, st), watched, st.name)}</h3>
        <p class="muted">${esc(st.yahooSymbol || st.ticker || '')}${st.exchange ? ' · ' + esc(st.exchange) : ''} · ${esc(st.region || st.country || '')}
          ${euro ? '<span class="tag">Europa (im Konzept untergewichtet)</span>' : ''}
          <span class="tag ${cat === 'Wette' ? 'gelb' : 'gruen'}">${esc(cat)}</span>
        </p>
      </div>
      <div class="score-pill" title="Gesamtscore"><b>${fmtNum(st.scores?.total, 0)}</b><span>Score</span></div>
    </header>
    ${def ? `<p class="defence-inline"><b>${esc(E.DEFENCE_RULE)}</b> ${esc(E.defenceNote(st))}</p>` : ''}
    <dl class="facts">
      ${fact('Kurs', price?.v != null ? `${fmtNum(price.v, 2)} ${esc(price.unit || st.currency || '')}` : '–', price, src)}
      ${fact('Börsenwert', st.marketCap?.chf != null ? `${fmtNum(st.marketCap.chf, 1)} Mrd. CHF` : (st.marketCap?.v != null ? `${fmtNum(st.marketCap.v, 1)} Mrd. USD` : '–'), st.marketCap, src)}
      ${fact('KGV (Fwd / trail.)', joinDash(fmtM(f.peForward), fmtM(f.peTrailing)), f.peForward || f.peTrailing, src)}
      ${fact('EV/EBITDA', fmtM(f.evEbitda), f.evEbitda, src)}
      ${fact('Op. Marge', fmtM(f.operatingMargin, 'pct'), f.operatingMargin, src)}
      ${fact('ROIC', fmtM(f.roic, 'pct'), f.roic, src)}
      ${fact('Umsatz 3J p.a.', fmtM(f.revenueCagr3y, 'pct'), f.revenueCagr3y, src)}
      ${fact('ND/EBITDA', fmtM(f.netDebtEbitda), f.netDebtEbitda, src)}
      ${fact('FCF-Rendite', fmtM(f.fcfYield, 'pct'), f.fcfYield, src)}
      ${fact('vs. 52W-Hoch', fmtM(f.vsHigh52w, 'pct'), f.vsHigh52w, src)}
    </dl>
    <div class="analysts">
      <h4>Analystenmeinung</h4>
      <p><b>${esc(consensusLabel(a.consensus?.v))}</b>
        ${a.nAnalysts?.v != null ? ` · ${fmtNum(a.nAnalysts.v, 0)} Analyst${a.nAnalysts.v === 1 ? '' : 'en'}` : ''}
        ${a.targetMean?.v != null ? ` · Ziel ${fmtNum(a.targetMean.v, 2)} ${esc(a.targetMean.unit || st.currency || '')}` : ''}
        ${a.upside?.v != null ? ` · Potenzial ${fmtPct(a.upside.v, 0)}` : ''}
      </p>
      <p class="src">${srcLine(a.consensus || a.nAnalysts || a.targetMean, src)}</p>
      ${(a.nAnalysts?.v == null || a.nAnalysts.v < 3) ? '<p class="muted small">Weniger als 3 Analysten — das Analysten-Teilstück des Scores wird in der Methode abgeschwächt.</p>' : ''}
    </div>
    ${scoreBars(st.scores, E.weightsOf(data))}
    ${flags.length ? `<ul class="flags">${flags.map(f => `<li class="${f.defence ? 'def' : ''} ${f.ungeprueft ? 'unge' : ''}">${f.ungeprueft ? '<span class="tag gelb">ungeprüft</span> ' : ''}${esc(f.text)}</li>`).join('')}</ul>` : ''}
    ${st.isin ? `<p class="muted small">ISIN ${esc(st.isin)}${st.isinCheck?.checkDigitOk ? ' · Prüfziffer ok' : ''}${st.isinCheck?.source ? ' · ' + esc(st.isinCheck.source) : ''}${st.saxo ? ' · Saxo: ' + esc(st.saxo) : ''}</p>` : ''}
    ${actionBtns(th, st, def)}
  </article>`;
}

function fact(label, value, node, sources) {
  const u = node && E.isUngeprueft(node);
  return `<div><dt>${esc(label)}</dt><dd>${value}${u ? ' <span class="tag gelb">ungeprüft</span>' : ''}<span class="src">${srcLine(node, sources)}</span></dd></div>`;
}

function srcLine(node, sources) {
  if (!node) return '';
  const s = E.sourceLabel(node.src, sources);
  const bits = [];
  if (s) bits.push(typeof s === 'string' ? s : ((s.name || s.code) + (s.asOf ? ', ' + s.asOf : '')));
  else if (node.src) bits.push(node.src);
  if (node.date) bits.push(fmtDate(node.date));
  return bits.length ? bits.join(' · ') : '';
}

function fmtM(node, kind) { return E.fmtMetric(node, kind, fmtNum, fmtPct); }
function joinDash(a, b) { if (a === '–' && b === '–') return '–'; if (a === '–') return b; if (b === '–') return a; return `${a} / ${b}`; }
function shortName(n) { return String(n || '').replace(/\s+(Corporation|Company|Limited|Holdings?|Inc\.|AG|plc|Ltd\.?)\.?$/i, ''); }
function consensusLabel(v) {
  if (!v) return 'kein Konsens';
  const m = { strongBuy: 'Strong Buy', buy: 'Buy', hold: 'Hold', sell: 'Sell', strongSell: 'Strong Sell' };
  return m[v] || String(v);
}

function scoreBars(scores, weights) {
  if (!scores) return '';
  return `<ul class="score-bars" aria-label="Score-Zerlegung">${E.SCORE_ORDER.map(k => {
    const v = scores[k];
    const w = weights[k];
    return `<li><span class="sb-l">${esc(E.SCORE_LABELS[k])} <span class="muted">${w} %</span></span>
      <span class="sb-t"><i style="width:${Math.max(0, Math.min(100, v || 0))}%"></i></span>
      <span class="sb-v">${v != null ? fmtNum(v, 0) : '–'}</span></li>`;
  }).join('')}</ul>`;
}

function actionBtns(th, st, defence = false) {
  const sym = esc(st.yahooSymbol || st.ticker);
  const tid = esc(th.id);
  return `<div class="btns ent-actions">
    <button type="button" class="btn ${defence ? 'ghost' : 'primary'}" data-action="ent-buy" data-theme="${tid}" data-symbol="${sym}">Kaufen erfassen</button>
    <button type="button" class="btn" data-action="ent-nein" data-theme="${tid}" data-symbol="${sym}">Ablehnen (Scoreboard)</button>
    <a class="btn ghost" href="#themen/${tid}">Ideen des Monats</a>
  </div>`;
}

function defenceBanner(text) {
  return `<section class="card defence-banner" role="note"><p><b>${esc(E.DEFENCE_RULE)}</b> ${esc(text)}</p></section>`;
}

function comparisonTable(th, data) {
  const cols = [
    { key: 'name', label: 'Titel', typ: 'text' },
    { key: 'score', label: 'Score', typ: 'num' },
    { key: 'bewertung', label: 'Bew.', typ: 'num' },
    { key: 'qualitaet', label: 'Qual.', typ: 'num' },
    { key: 'wachstum', label: 'Wachs.', typ: 'num' },
    { key: 'bilanz', label: 'Bilanz', typ: 'num' },
    { key: 'momentum', label: 'Mom.', typ: 'num' },
    { key: 'analysten', label: 'Anal.', typ: 'num' },
    { key: 'hypeScore', label: 'kein Hype', typ: 'num' },
    { key: 'evEbitda', label: 'EV/EBITDA', typ: 'num' },
    { key: 'peForward', label: 'KGV Fwd', typ: 'num' },
    { key: 'operatingMargin', label: 'Marge %', typ: 'pct' },
    { key: 'roic', label: 'ROIC %', typ: 'pct' },
    { key: 'revenueCagr3y', label: 'Ums. 3J %', typ: 'pct' },
    { key: 'netDebtEbitda', label: 'ND/EBITDA', typ: 'num' },
    { key: 'fcfYield', label: 'FCF %', typ: 'pct' },
    { key: 'perf3y', label: '3J %', typ: 'pct' },
    { key: 'vsHigh52w', label: 'vs Hoch %', typ: 'pct' },
    { key: 'upside', label: 'Potenzial %', typ: 'pct' },
  ];
  const rows = (th.comparison?.rows || []).map(r => {
    const st = E.findStock(th, r.yahooSymbol) || { name: r.name, yahooSymbol: r.yahooSymbol, ticker: r.yahooSymbol };
    return { ...r, _href: E.stockHref(th.id, st), _def: E.isDefenceExposure(st) };
  });
  const cell = (r, c) => {
    if (c.key === 'name') return `<a href="${r._href}">${esc(shortName(r.name))}</a>${r._def ? ' <span class="tag rot">Rüstung</span>' : ''}`;
    const v = r[c.key];
    if (v == null || v === '') return '–';
    if (c.typ === 'pct') return fmtPct(v, Math.abs(v) < 10 ? 1 : 0);
    if (c.typ === 'num') return fmtNum(v, Number.isInteger(v) ? 0 : 1);
    return esc(v);
  };
  return `<section class="card"><div class="sechead"><h2>Vergleich</h2><span class="muted small">Auf dem Telefon seitlich wischen. Tippe auf eine Spalte zum Sortieren.</span></div>
    <div class="table-swipe" tabindex="0"><div class="tablewrap ent-table"><table data-ent-sort>
      <thead><tr>${cols.map((c, i) => `<th class="${c.typ !== 'text' ? 'r' : ''}" data-sort="${esc(c.key)}" data-typ="${c.typ}" ${i === 0 ? 'data-sticky' : ''}><button type="button">${esc(c.label)}</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${cols.map((c, i) => `<td class="${c.typ !== 'text' ? 'r' : ''}" ${i === 0 ? 'data-sticky' : ''}>${cell(r, c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></div>
    <p class="muted small">${esc(th.comparison?.note || 'Werte aus der Entdecken-Datei. Fehlende Zahlen bleiben leer.')}</p>
  </section>`;
}

function scoringFach(data, w, th) {
  const sm = data.scoringMethod || {};
  const comps = sm.components || {};
  return `<p>${esc(sm.description || '')}</p>
    <div class="tablewrap"><table><thead><tr><th>Baustein</th><th class="r">Gewicht</th><th>Inhalt</th></tr></thead>
    <tbody>${E.SCORE_ORDER.map(k => `<tr><td>${esc(E.SCORE_LABELS[k])}</td><td class="r">${w[k]} %</td><td>${esc(comps[k] || '')}</td></tr>`).join('')}</tbody></table></div>
    <p><b>Top 10:</b> ${esc(sm.top10Rule || '')}</p>
    <p><b>Top 3:</b> ${esc(sm.top3Rule || '')}</p>
    <p><b>Kategorie:</b> ${esc(sm.categoryRule || '')}</p>
    <p><b>Über-/unterbewertet:</b> ${esc(sm.mispricingIndex || '')}</p>
    ${th?.themeMedians ? `<p class="muted small">Themenmediane: EV/EBITDA ${fmtM({ v: th.themeMedians.evEbitda })}, Forward-KGV ${fmtM({ v: th.themeMedians.fpe })}, op. Marge ${fmtM({ v: th.themeMedians.om }, 'pct')}.</p>` : ''}
    <p class="muted small">Quellen: ${Object.entries(data.sources || {}).map(([k, v]) => `${esc(k)} = ${esc(v.name)} (${esc(v.asOf || '')})`).join(' · ')}.</p>
    ${(data.caveats || []).length ? `<ul class="muted small">${data.caveats.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}`;
}

export function bind(root) {
  const table = root?.querySelector('table[data-ent-sort]');
  if (!table) return;
  let key = 'score', dir = 'desc';
  table.querySelectorAll('th[data-sort] button').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = btn.closest('th');
      const k = th.dataset.sort;
      dir = (key === k && dir === 'desc') ? 'asc' : 'desc';
      key = k;
      const typ = th.dataset.typ;
      const tbody = table.querySelector('tbody');
      const rows = [...tbody.querySelectorAll('tr')];
      const idx = [...th.parentElement.children].indexOf(th);
      rows.sort((a, b) => {
        const ta = a.children[idx]?.innerText.replace(/[–%' ]/g, '').replace(',', '.') || '';
        const tb = b.children[idx]?.innerText.replace(/[–%' ]/g, '').replace(',', '.') || '';
        if (typ === 'text') return (dir === 'asc' ? 1 : -1) * ta.localeCompare(tb, 'de-CH');
        const na = parseFloat(ta), nb = parseFloat(tb);
        const aN = Number.isFinite(na), bN = Number.isFinite(nb);
        if (!aN && !bN) return 0;
        if (!aN) return 1; if (!bN) return -1;
        return (dir === 'asc' ? 1 : -1) * (na - nb);
      });
      rows.forEach(r => tbody.appendChild(r));
      table.querySelectorAll('th[data-sort]').forEach(x => x.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
    });
  });
}

export function lookup(data, themeId, symbol) {
  const th = E.findTheme(data, themeId);
  if (!th) return {};
  return { theme: th, stock: E.findStock(th, symbol) };
}
