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
    <p>Zehn kurze Fragen, ein nachvollziehbarer Mix aus liquiden, günstigen ETFs – handelbar über die SIX, typischerweise bei Saxo CH. Der Anker mischt Marktkapitalisierung und BIP, damit die USA nicht den Neutralmix dominieren. Das Lagebild darf den Mix nur so weit verschieben, wie du es zulässt.</p>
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
  h += modelStatsCard(mix);
  h += waterfallCard(mix);

  h += `<section class="card mix-editor"><h2>Gewichtung anpassen</h2>
    <p>Hier kannst du Regionen stark untergewichten, auf 0 % setzen oder ein Gewicht direkt wählen. Der Anker (Marktanteil vs. BIP) und die Höchstquote einer Region sind ebenfalls änderbar. Der Mix rechnet sofort neu. Die Schweiz-Regel bleibt, bis du sie hier übersteuerst.</p>
    ${modelSliders(mix.prefs)}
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
  const usaA = mix.wAnker && mix.wAnker.usa;
  const usaE = mix.weights && mix.weights.usa;
  if (usaA != null && usaE != null) bits.push(`Der Anker mischt Marktkapitalisierung (MSCI ACWI) und BIP-Anteile, deshalb starten die USA bei rund ${fmtNum(usaA, 0)} % – nicht bei den gut 65 % des ACWI. Nach Bewertung und Meinungen liegen sie bei ${fmtNum(usaE, 1)} %, unter der Kappe von ${fmtNum(p.maxRegion || 45, 0)} %.`);
  if (p.regionen.em !== 'raus') bits.push('Schwellenländer sind im Anker enthalten (ACWI und BIP) und bekommen eine eigene Linie, sobald das Gewicht die Schwelle erreicht.');
  if (p.taktik === 'leicht') bits.push('Das Lagebild vom Dezember 2026 wirkt nur mit halber Kraft.');
  if (p.taktik === 'keine') bits.push('Das Lagebild hat die Gewichte nicht verschoben.');
  if (p.taktik === 'kraeftig') bits.push('Das Lagebild wirkt mit voller Taktik-Kraft, bleibt aber eine begrenzte Rendite-View, keine Umschichtung um jeden Preis.');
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
  const s = mix.stats || {}, sb = mix.statsBaseline || {};
  const rend = s.expectedValuation != null ? `<p>Modellschätzung der erwarteten 10-Jahres-Rendite (CHF-adjustiert, aus den Bewertungszahlen, keine Prognose): Genius-Mix ${fmtNum(s.expectedValuation, 2)} % p.a. bei einer Modell-Volatilität von ${fmtNum(s.vol, 1)} %. Der schlichte Welt-plus-Schweiz-Mix kommt auf ${sb.expected != null ? fmtNum(sb.expected, 2) + ' % p.a.' : '–'} bei ${sb.vol != null ? fmtNum(sb.vol, 1) + ' %' : '–'} Volatilität.</p>` : '';
  return `<section class="card"><h2>Vergleich mit Welt plus Schweiz</h2>
    ${rend}
    <p>Gewichtete TER: Welt plus Schweiz ${fmtNum(terB, 2)} %, Genius-Mix ${fmtNum(terM, 2)} % p.a.</p>
    <ul class="muted small">${(base.lines || []).map(l => `<li>${fmtNum(l.weight, 1)} % ${esc(shortEtf(l.etf))}</li>`).join('')}</ul>
    <p class="muted small">${esc(base.label)} Erwartete Rendite und Volatilität sind Modellschätzungen auf Basis der dokumentierten Annahmen, keine Prognose und keine Garantie.</p>
  </section>`;
}
function modelSliders(prefs) {
  const p = G.normalizePrefs(prefs);
  return `<div class="bl-sliders">
    <div class="bl-slider"><span>Anker: Marktkapitalisierung ↔ BIP</span>
      <input type="range" min="0" max="100" step="5" value="${p.ankerGdp}" data-action="genius-anker" data-suffix=" % BIP">
      <span class="w-val">${fmtNum(p.ankerGdp, 0)} % BIP</span></div>
    <div class="bl-slider"><span>Höchstgewicht einer Region</span>
      <input type="range" min="20" max="80" step="1" value="${p.maxRegion}" data-action="genius-maxregion">
      <span class="w-val">${fmtNum(p.maxRegion, 0)} %</span></div>
  </div>
  <p class="muted small">Standard: 50/50-Anker und höchstens 45 % in einer Region. Beides darfst du ändern.</p>`;
}
function modelStatsCard(mix) {
  const s = mix.stats || {};
  if (s.expectedValuation == null && s.vol == null) return '';
  const rows = [];
  const er = mix.expectedReturns || {};
  for (const k of ['usa','europaRest','japan','schweiz','em']) {
    const r = er[k]; if (!r) continue;
    rows.push(`<tr><td>${esc(BLOCK_LABEL[k] || k)}</td><td class="r">${r.cape != null ? fmtNum(r.cape, 1) : '–'}</td><td class="r">${fmtNum(r.nominalUsd, 2)} %</td><td class="r">${fmtNum(r.chf, 2)} %</td><td>${esc(r.art || '')}</td></tr>`);
  }
  return `<section class="card"><h2>Modellschätzung: Rendite und Risiko</h2>
    <p>Erwartete 10-Jahres-Rendite des Mix (CHF-adjustiert, aus den Bewertungszahlen): <b>${fmtNum(s.expectedValuation, 2)} % p.a.</b>. Modell-Volatilität: <b>${fmtNum(s.vol, 1)} %</b>. Das sind Modellschätzungen, keine Prognosen.</p>
    <div class="tablewrap"><table class="etf-mix"><thead><tr><th>Region</th><th class="r">CAPE</th><th class="r">Nominal USD</th><th class="r">CHF-adjustiert</th><th>Kennzeichnung</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
    <p class="muted small">USD-Nominal: Research Affiliates / Portfolio Lab, 30.11.2026. CHF-Anpassung: vereinfachte, gedämpfte Zinsdifferenz (λ = 0.25, Annahme). Schwellenländer und die Schweiz ohne Zinsabschlag (siehe Fachansicht).</p>
  </section>`;
}
function waterfallCard(mix) {
  const wf = mix.waterfall;
  if (!wf || !wf.length) return '';
  const cell = v => `<td class="r ${v > 0.05 ? 'up' : v < -0.05 ? 'down' : ''}">${v > 0 ? '+' : ''}${fmtNum(v, 1)}</td>`;
  const rows = wf.map(r => `<tr class="${r.ende < 0.2 ? 'is-zero' : ''}">
    <td>${esc(BLOCK_LABEL[r.block] || r.block)}</td>
    <td class="r">${fmtNum(r.anker, 1)}</td>
    ${cell(r.bewertung)}${cell(r.meinungen)}${cell(r.streuung)}
    <td class="r"><b>${fmtNum(r.ende, 1)}</b></td>
  </tr>`).join('');
  const bars = wf.map(r => {
    const a = Math.max(0, r.anker), e = Math.max(0, r.ende);
    return `<li><span>${esc(BLOCK_LABEL[r.block] || r.block)}</span>
      <span class="wf-track"><i class="wf-anker" style="width:${Math.min(100, a)}%"></i><i class="wf-ende" style="width:${Math.min(100, e)}%"></i></span>
      <b>${fmtNum(a, 1)} → ${fmtNum(e, 1)} %</b></li>`;
  }).join('');
  return `<section class="card wf-card"><h2>Vom Anker zum Mix</h2>
    <p>Jeder Schritt in Prozentpunkten. Anker (Markt + BIP, Schweiz-Regel), Bewertung, deine Meinungen inkl. «raus», danach Streuung (Kappe, Mindestlinie, leichte Risiko-Glättung).</p>
    <div class="tablewrap"><table class="etf-mix wf-table"><thead><tr><th>Region</th><th class="r">Anker</th><th class="r">Bewertung</th><th class="r">Meinungen</th><th class="r">Streuung</th><th class="r">Ende</th></tr></thead><tbody>${rows}</tbody></table></div>
    <ul class="wf-bars">${bars}</ul>
  </section>`;
}
function fach(mix) {
  const rows = (mix.steps || []).map(s => `<li>${esc(s.text)}${s.weights ? ` <span class="mono">${Object.entries(s.weights).filter(([,v]) => v).map(([k,v]) => `${k} ${fmtNum(v,1)} %`).join(' · ')}</span>` : ''}</li>`).join('');
  return `<details class="fach" id="fachansicht"><summary>Fachansicht<span class="hint">Jeder Rechenschritt und das Wasserfall</span></summary><div class="fach-body">
    <p>Der Genius rechnet deterministisch in vier Schichten (Black-Litterman-light): (1) Anker aus MSCI-ACWI-Marktkapitalisierung und IWF-BIP-Anteilen (Standard 50/50) plus Schweiz-Regel, (2) Bewertung: begrenzte Mischung mit einer Mean-Variance-Allokation auf datierte 10-Jahres-Modellerwartungen, (3) Meinungen und Lagebild als begrenzte Views mit Konfidenz; «raus» ist eine harte 0-%-Grenze und wird durch Lagebild-Tilts nicht wieder angehoben, (4) Streuung: Long only, Höchstgewicht, Mindestlinie, leichte Risiko-Glättung, danach Mapping auf liquide, günstige SIX-ETFs.</p>
    ${mix.waterfall ? '<p class="muted small">Das Wasserfall oben wiederholt Anker, Bewertung, Meinungen und Streuung je Region.</p>' : ''}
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
