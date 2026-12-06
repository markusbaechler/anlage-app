// Darstellung: Fragebogen, Mix, Lagebild und Donut.
import { esc } from './ideas.js';
import { fmtCHF, fmtPct, fmtNum } from './calc.js';
import * as G from './genius.js';

export const BLOCK_COLOR = {
  schweiz: '#8b3a3a', usa: '#1f6b5c', japan: '#c4622a', europaRest: '#2a7aa8',
  welt: '#1f4f4a', em: '#8a6a2a', qualitaet: '#6b5ea7', obligationen: '#5a6a7a',
};
export const BLOCK_LABEL = {
  schweiz: 'Schweiz', usa: 'USA', japan: 'Japan', europaRest: 'Europa und übrige',
  welt: 'Welt', em: 'Schwellenländer', qualitaet: 'Qualität', obligationen: 'CHF-Obligationen',
};

export function donut(lines, size = 240) {
  const cx = 120, cy = 120, r = 78, w = 36;
  const c = 2 * Math.PI * r;
  let off = 0;
  const segs = [];
  const sum = lines.reduce((s, l) => s + l.weight, 0) || 1;
  for (const l of lines) {
    const frac = l.weight / sum;
    const dash = frac * c;
    const col = BLOCK_COLOR[l.block] || '#1f6b5c';
    segs.push(`<circle class="donut-seg" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}"
      stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})"></circle>`);
    off += dash;
  }
  const ter = G.weightedTerPct(lines);
  return `<div class="donut-wrap" style="--size:${size}px">
    <svg class="donut" viewBox="0 0 240 240" width="${size}" height="${size}" role="img" aria-label="Zusammensetzung des Basisplans">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${w}"/>
      ${segs.join('')}
    </svg>
    <div class="donut-label"><b>${lines.length}</b><small>ETFs</small><span>TER ${fmtNum(ter, 2)} %</span></div>
  </div>`;
}

export function geniusTeaser(hasMix) {
  return `<section class="card genius-teaser">
    <p class="hero-kicker">Portfolio Genius</p>
    <h2>Dein Basisplan, aus Präferenzen und Lagebild</h2>
    <p>Zehn kurze Fragen, ein nachvollziehbarer Mix aus liquiden, günstigen ETFs – handelbar über die SIX, typischerweise bei Saxo CH. Das Lagebild darf den Mix nur so weit verschieben, wie du es zulässt.</p>
    <div class="btns">
      <a class="btn primary" href="${hasMix ? '#genius/mix' : '#genius/fragen/1'}">${hasMix ? 'Aktuellen Mix ansehen' : 'Genius starten'}</a>
      <a class="btn" href="#lage">Lagebild Dezember 2026</a>
    </div>
  </section>`;
}

export function regionEditor(prefs, opts = {}) {
  const p = G.normalizePrefs(prefs);
  const weights = opts.weights || {};
  const rows = (G.REGION_DEFS || []).map(def => {
    const cur = p.regionen[def.key];
    const ov = p.regionGewichte[def.key];
    const hasOv = ov != null;
    const shown = hasOv ? ov : (weights[def.block] != null ? weights[def.block] : '');
    const vals = G.VIEW_OPTIONS.slice();
    const extra = def.key === 'em' ? [{ value: 'acwi', label: 'Wie ACWI', kurz: 'ACWI' }] : [];
    const btns = vals.concat(extra).map(v =>
      `<button type="button" class="seg-btn${cur === v.value && !hasOv ? ' on' : ''}" data-action="genius-region" data-key="${esc(def.key)}" data-value="${esc(v.value)}">${esc(v.kurz || v.label)}</button>`
    ).join('');
    const sliderVal = hasOv ? ov : Math.max(0, Math.min(G.WEIGHT_CAP, Number(shown) || 0));
    const slider = `<div class="q-slider">
      <label class="sl-toggle"><input type="checkbox" data-action="genius-weight-toggle" data-key="${esc(def.key)}" ${hasOv ? 'checked' : ''}> Gewicht selbst festlegen</label>
      <input type="range" min="0" max="${G.WEIGHT_CAP}" step="0.5" value="${sliderVal}" data-action="genius-weight" data-key="${esc(def.key)}" ${hasOv ? '' : 'disabled'}>
      <span class="w-val">${hasOv ? fmtNum(ov, 1) + ' %' : '—'}</span>
    </div>`;
    return `<div class="q-reg">
      <div class="q-reg-head"><span>${esc(def.label)}</span>${hasOv ? '<span class="tag gelb">direkt</span>' : ''}</div>
      <div class="seg qseg">${btns}</div>
      ${slider}
      ${def.hint ? `<p class="muted small">${esc(def.hint)}</p>` : ''}
    </div>`;
  }).join('');
  return `<div class="q-regions">${rows}</div>`;
}

export function warningList(warnings) {
  if (!warnings || !warnings.length) return '';
  return `<section class="card warn-card"><h2>Hinweise</h2>
    <ul class="warn-list">${warnings.map(w => `<li>${esc(w.text)}</li>`).join('')}</ul>
    <p class="muted small">Das sind weiche Warnungen, kein Stopp. Du kannst die Gewichte so lassen oder im Editor anpassen.</p>
  </section>`;
}

export function questionsPage(prefs, step) {
  const qs = G.QUESTIONS;
  const i = Math.max(1, Math.min(qs.length, Number(step) || 1)) - 1;
  const q = qs[i];
  const p = G.normalizePrefs(prefs);
  const n = qs.length;
  let body = '';
  if (q.kind === 'regions') {
    body = `${regionEditor(p, { sliders: true, compact: false })}
    <p class="muted small">«Raus» setzt 0 % fest; Lagebild-Tilts dürfen diese Region nicht wieder anheben. Freies Gewicht geht anteilig an die übrigen Regionen, die Schweiz-Regel bleibt bestehen, bis du sie selbst übersteuerst. Warnungen bei 0 % oder hoher Konzentration (etwa USA über 70 %) erscheinen im Mix – du darfst es trotzdem so lassen.</p>
    <div class="btns"><a class="btn primary" href="#genius/fragen/${i + 2}">Weiter</a></div>`;
  } else {
    body = `<div class="q-opts">${q.options.map(o => {
      const val = o.value;
      const cur = p[q.id];
      const on = String(cur) === String(val);
      return `<button type="button" class="q-opt${on ? ' on' : ''}" data-action="genius-answer" data-qid="${esc(q.id)}" data-value="${esc(val)}">
        <b>${esc(o.label)}</b>${o.teaser ? `<span>${esc(o.teaser)}</span>` : ''}
      </button>`;
    }).join('')}</div>`;
  }
  const prev = i === 0 ? '#lage' : `#genius/fragen/${i}`;
  const skip = q.kind === 'regions' ? '' : (i + 1 < n ? `<a class="muted small" href="#genius/fragen/${i + 2}">Überspringen</a>` : '');
  return `<h1>Portfolio Genius</h1>
    <p class="q-prog"><span>${i + 1} von ${n}</span><span class="q-bar"><i style="width:${((i + 0.15) / n) * 100}%"></i></span></p>
    <section class="card q-card">
      <h2>${esc(q.titel)}</h2>
      <p>${esc(q.text)}</p>
      ${body}
    </section>
    <p class="q-nav"><a href="${prev}">Zurück</a> ${skip}</p>`;
}

export function mixPage(mix, baseline, opts = {}) {
  const lines = mix.lines || [];
  const reveal = opts.reveal ? ' genius-reveal' : '';
  let h = `<h1>Dein Basisplan-Mix</h1>`;
  h += `<section class="lead card">${ampelDot('gruen')}<div><p class="lead-s">Vier Bausteine, klar begründet: ${fmtNum(mix.prefs.chAnteil, 0)} % Schweiz, Japan übergewichtet, Europa untergewichtet, das Lagebild nur leicht im Spiel. Gewichtete TER ${fmtNum(mix.weightedTer, 2)} %.</p>
    <p class="muted">Das ist der Kern – 50 % des Gesamtvermögens. Gold (5 %) und Liquidität (25 %) bleiben eigene Bausteine. Keine Anlageberatung.</p></div></section>`;
  // Fix lead to be generic, not hardcode "Vier" or Markus only - compute from mix
  const n = lines.length;
  const jp = lines.find(l => l.block === 'japan');
  const lead = `${n} ${n === 1 ? 'ETF' : 'ETFs'} für den Basisplan (50 % des Vermögens). Gewichtete TER ${fmtNum(mix.weightedTer, 2)} % p.a. ${jp ? 'Japan ist als eigene Linie vertreten.' : ''}`.trim();
  h = `<h1>Dein Basisplan-Mix</h1>`;
  h += `<section class="lead card">${ampelDot('gruen')}<div><p class="lead-s">${esc(lead)}</p>
    <p class="muted">${mix.capital ? `Bezogen auf ${fmtCHF(mix.capital)} sind das ${fmtCHF(mix.basisChf)} im Basisplan.` : 'Lege im Aufbauplan dein Kapital fest, dann erscheinen hier Frankenbeträge.'} Saxo-Verfügbarkeit: SIX-kotiert, wahrscheinlich – vor dem Kauf in der Saxo-Suche prüfen. Keine Anlageberatung.</p></div></section>`;

  h += `<section class="card mix-hero${reveal}">
    ${donut(lines, 220)}
    <ul class="mix-legend">${lines.map(l => `<li><i style="background:${BLOCK_COLOR[l.block] || '#1f6b5c'}"></i><div><b>${esc(BLOCK_LABEL[l.block] || l.block)} · ${fmtNum(l.weight, 1)} %</b>
      <span>${esc(shortEtf(l.etf))}${l.chf != null ? ' · ' + fmtCHF(l.chf) : ''}</span></div></li>`).join('')}</ul>
  </section>`;

  h += warningList(mix.warnings);

  h += `<section class="card mix-editor"><h2>Gewichtung anpassen</h2>
    <p>Hier kannst du Regionen stark untergewichten, auf 0 % setzen oder ein Gewicht direkt wählen. Der Mix rechnet sofort neu. Die Schweiz-Regel bleibt, bis du sie hier übersteuerst.</p>
    ${regionEditor(mix.prefs, { sliders: true, weights: mix.weights })}
  </section>`;

  h += `<section class="card"><h2>Warum dieser Mix</h2>
    <p>${esc(whyPlain(mix))}</p>
    <ul class="why">${whyBullets(mix).map(t => `<li>${t}</li>`).join('')}</ul>
    <div class="btns">
      <button type="button" class="btn primary" data-action="genius-adopt">Als Basisplan übernehmen</button>
      <a class="btn" href="#genius/fragen/1">Angaben ändern</a>
      <a class="btn ghost" href="#lage">Lagebild lesen</a>
    </div>
  </section>`;

  h += `<div class="tablewrap"><table class="etf-mix"><thead><tr><th>ETF</th><th>ISIN · Ticker</th><th>SIX</th><th class="r">TER</th><th class="r">Fonds</th><th class="r">Gewicht</th><th class="r">Betrag</th></tr></thead><tbody>`;
  for (const l of lines) {
    const e = l.etf;
    h += `<tr>
      <td><b>${esc(e.name)}</b><br><span class="muted small">${esc(BLOCK_LABEL[l.block] || l.block)}${e.waehrungsgesichert ? ' · CHF-gesichert' : ''}${e.groesseUnter1Mrd ? ' · <span class="tag gelb">unter 1 Mrd.</span>' : ''}</span></td>
      <td class="mono">${esc(e.isin)}<br>${esc(e.ticker)}</td>
      <td>${esc(e.sixCcy)}${e.saxo ? `<br><span class="muted small">${esc(e.saxo)}</span>` : ''}</td>
      <td class="r">${fmtNum(e.ter, 2)} %</td>
      <td class="r">${fmtSize(e)}</td>
      <td class="r"><b>${fmtNum(l.weight, 1)} %</b></td>
      <td class="r">${l.chf != null ? fmtCHF(l.chf) : '–'}</td>
    </tr>`;
  }
  h += `</tbody></table>
    <p class="muted small">Quelle der Kennzahlen: ${esc(lines[0]?.etf.quelle || '')}. ${esc(lines[0]?.etf.groesseChfHinweis || '')}</p></div>`;

  h += regionCard(mix);
  if (baseline) h += baselineCard(mix, baseline);
  h += fach(mix);
  return h;
}

function whyPlain(mix) {
  const p = mix.prefs;
  const bits = [];
  bits.push(`Dein Horizont (${p.horizont === '10-20' ? '10 bis 20 Jahre' : p.horizont}) und die Risikobereitschaft «${p.risiko}» führen zu einem reinen Aktien-Kern – ohne Obligationen${p.obligationen ? ' (ausser dem eingeschalteten Schalter)' : ''}.`);
  const chW = mix.weights && mix.weights.schweiz != null ? mix.weights.schweiz : p.chAnteil;
  if (p.regionen.schweiz === 'raus' || (p.regionGewichte.schweiz === 0)) bits.push('Die Schweiz steht bei 0 % – die Heimmarkt-Regel ist bewusst ausgesetzt.');
  else bits.push(`Die Schweiz liegt bei ${fmtNum(chW, 0)} %${p.regionGewichte.schweiz != null || p.regionen.schweiz !== 'neutral' ? ' (von dir gesetzt)' : ', wie im Konzept vorgesehen'}.`);
  if (p.regionen.japan === 'leicht-ueber' || p.regionen.japan === 'stark-ueber' || p.regionen.japan === 'ueber') bits.push('Japan bekommt eine eigene Linie, weil du es übergewichten willst.');
  if (p.regionen.europa === 'raus' || p.regionGewichte.europa === 0) bits.push('Europa (und in diesem Block UK, Kanada, Pazifik) ist vollständig raus – der Europa-ETF entfällt, das Gewicht geht an die übrigen Regionen.');
  else if (p.regionen.europa === 'leicht-unter' || p.regionen.europa === 'stark-unter' || p.regionen.europa === 'unter') bits.push('Europa fällt kleiner aus als in der marktkapitalisierten Neutralposition.');
  if (p.taktik === 'leicht') bits.push('Das Lagebild vom Dezember 2026 wirkt nur mit halber Kraft: die USA etwas leichter, Japan etwas schwerer.');
  if (p.taktik === 'keine') bits.push('Das Lagebild hat die Gewichte nicht verschoben.');
  if (p.taktik === 'kraeftig') bits.push('Das Lagebild wirkt mit voller, aber begrenzter Kraft (höchstens 5 Prozentpunkte je Block).');
  return bits.join(' ');
}
function whyBullets(mix) {
  const out = [];
  for (const l of mix.lines) {
    const e = l.etf;
    out.push(`<b>${esc(shortEtf(e))}</b> für ${esc(BLOCK_LABEL[l.block] || l.block)}: TER ${fmtNum(e.ter, 2)} %, Fonds rund ${fmtSize(e)}, Handel an der SIX in ${esc(e.sixCcy)}. ${e.hinweis ? esc(e.hinweis.split('.')[0] + '.') : ''}`);
  }
  return out;
}
function regionCard(mix) {
  const r = mix.region || {};
  return `<section class="card"><h2>Regionen und Währung</h2>
    <ul class="bars">${['usa','europa','japan','schweiz','em'].map(k => {
      const lab = { usa:'USA', europa:'Europa und übrige', japan:'Japan', schweiz:'Schweiz', em:'Schwellenländer / Asien' }[k];
      const v = r[k] || 0;
      return `<li class="${v < 0.2 ? 'is-zero' : ''}"><span>${lab}</span><span class="bar"><i style="width:${Math.min(100, v)}%;background:${BLOCK_COLOR[k === 'europa' ? 'europaRest' : k]}"></i></span><b>${fmtNum(v, 1)} %</b></li>`;
    }).join('')}</ul>
    <p class="muted small">Die regionale Aufteilung bei einem Welt-ETF ist aus den offiziellen MSCI-World-Gewichten vom 30.11.2026 abgeleitet. ${esc(r.handelsWaehrungHinweis || '')}</p>
  </section>`;
}
function baselineCard(mix, base) {
  const terM = mix.weightedTer, terB = base.weightedTer;
  return `<section class="card"><h2>Vergleich mit Welt plus Schweiz</h2>
    <p>Ein schlichter Mix aus einem Welt-ETF und der Heimmarkt-Quote (${fmtNum(mix.prefs.chAnteil, 0)} % Schweiz), ohne regionale Sichten und ohne Lagebild, hätte eine gewichtete TER von ${fmtNum(terB, 2)} %. Dein Genius-Mix liegt bei ${fmtNum(terM, 2)} %.</p>
    <ul class="muted small">${(base.lines || []).map(l => `<li>${fmtNum(l.weight, 1)} % ${esc(shortEtf(l.etf))}</li>`).join('')}</ul>
    <p class="muted small">${esc(base.label)}</p>
  </section>`;
}
function fach(mix) {
  const rows = (mix.steps || []).map(s => `<li>${esc(s.text)}${s.weights ? ` <span class="mono">${Object.entries(s.weights).filter(([,v]) => v).map(([k,v]) => `${k} ${fmtNum(v,1)} %`).join(' · ')}</span>` : ''}</li>`).join('');
  return `<details class="fach"><summary>Fachansicht<span class="hint">Jeder Rechenschritt</span></summary><div class="fach-body">
    <p>Der Genius rechnet deterministisch in Schichten: (1) Neutral aus MSCI-World-Marktkapitalisierung plus Heimmarkt-Quote (oder deinem Schweiz-Override), (2) regionale Sichten – «raus» setzt 0 % fest, leicht/stark unter oder über sind ±5 bzw. ±15 Prozentpunkte, optionale Direktgewichte, danach Umverteilung des freien Gewichts auf die nicht gesperrten Regionen, (3) Lagebild-Tilts skaliert mit der Taktik-Lust, gekappt auf ±5 Pp; Tilts heben eine auf 0 % gesetzte Region nicht wieder an, (4) Mapping auf möglichst wenige ETFs aus dem geprüften Universum – Blöcke mit 0 % erhalten keine Linie.</p>
    <ol class="steps-fach">${rows}</ol>
    <p class="muted small">${esc(mix.disclaimer)}</p>
  </div></details>`;
}

export function lagePage(lage, hasMix) {
  if (!lage) return `<h1>Lage</h1><p>Noch kein Lagebild geladen.</p>`;
  const tilts = lage.tilts || [];
  let h = `<h1>Lagebild</h1>
    <section class="lead card">${ampelDot('gelb')}<div><p class="lead-s">${esc(lage.leitSatz)}</p>
    <p class="muted">Stand ${esc(lage.stand)}. Jede Aussage ist als Fakt (mit Quelle) oder Einschätzung gekennzeichnet. ${esc(lage.disclaimer || '')}</p></div></section>`;
  h += geniusTeaser(hasMix);
  h += `<section class="card"><h2>Was das für den Mix heisst</h2>
    <ul class="tilt-list">${tilts.map(t => `<li><span class="tilt ${Number(t.pp) > 0 ? 'up' : Number(t.pp) < 0 ? 'down' : 'flat'}">${t.pp > 0 ? '+' : ''}${fmtNum(t.pp, 0)} Pp</span>
      <div><b>${esc(BLOCK_LABEL[t.block] || t.block)}</b><p>${esc(t.grund)}</p></div></li>`).join('')}</ul>
    <p class="muted small">${esc(lage.tiltHinweis || '')}</p>
  </section>`;
  const blocks = [
    ['Bewertung', lage.markt?.bewertung],
    ['Momentum', lage.markt?.momentum],
    ['Zinsen', lage.markt?.zinsen],
    ['Teuerung', lage.markt?.inflation],
    ['Devisen', lage.markt?.devisen],
    ['Geopolitik', lage.geopolitik],
    ['Stimmung', lage.stimmung],
  ];
  for (const [title, items] of blocks) {
    if (!items || !items.length) continue;
    h += `<section class="card"><h2>${esc(title)}</h2><ul class="lage-facts">`;
    for (const it of items) {
      const tag = it.art === 'Fakt' ? '<span class="tag gruen">Fakt</span>' : '<span class="tag gelb">Einschätzung</span>';
      const src = it.quelle ? `<span class="src">${esc(it.quelle)}${it.url ? ` · <a href="${esc(it.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</span>` : '';
      h += `<li>${tag}<div><p>${esc(it.text)}</p>${src}</div></li>`;
    }
    h += `</ul></section>`;
  }
  const g = lage.indexGewichte;
  if (g) h += `<details class="fach"><summary>Marktkapitalisierung MSCI World<span class="hint">Neutralgewichte</span></summary><div class="fach-body">
    <p>${esc(g.hinweis || '')}</p>
    <p class="mono">USA ${g.gewichte.usa} % · Japan ${g.gewichte.japan} % · UK ${g.gewichte.uk} % · Kanada ${g.gewichte.kanada} % · Schweiz ${g.gewichte.schweiz} % · übrige ${g.gewichte.other} %.</p>
    <p class="muted small">${esc(g.quelle)}.</p>
  </div></details>`;
  return h;
}

function shortEtf(e) { return String(e.name || '').replace(/\s+UCITS ETF.*$/, '').replace(/\s+ETF.*$/, ' ETF'); }
function fmtSize(e) {
  const n = e.groesseChfMio;
  if (!(n > 0)) return '–';
  return n >= 1000 ? `CHF ${fmtNum(n / 1000, 1)} Mrd.` : `CHF ${fmtNum(n, 0)} Mio.`;
}
function ampelDot(l) { return `<span class="ampel ${l} big" role="img" aria-label="Ampel"></span>`; }
