// Darstellung: Fragebogen, Mix, Lagebild und Donut.
import { esc } from './ideas.js';
import { fmtCHF, fmtPct, fmtNum } from './calc.js';
import * as G from './genius.js';

export const BLOCK_COLOR = {
  schweiz: '#8b3a3a', usa: '#1f6b5c', japan: '#c4622a', europaRest: '#2a7aa8',
  welt: '#1f4f4a', em: '#8a6a2a', qualitaet: '#6b5ea7', obligationen: '#5a6a7a',
  basis: '#1f6b5c', gold: '#c9a227', rohstoffe: '#8a5a2a', liq: '#5a7a9a', ideen: '#6b5ea7',
};
export const BLOCK_LABEL = {
  schweiz: 'Schweiz', usa: 'USA', japan: 'Japan', europaRest: 'Europa und übrige',
  welt: 'Welt', em: 'Schwellenländer', qualitaet: 'Qualität', obligationen: 'CHF-Obligationen',
  basis: 'Basisplan (Aktien)', gold: 'Gold', rohstoffe: 'Rohstoffe', liq: 'Liquidität', ideen: 'Eigene Ideen',
};

export function donut(lines, size = 240, opts = {}) {
  const cx = 120, cy = 120, r = 78, w = 36;
  const c = 2 * Math.PI * r;
  let off = 0;
  const segs = [];
  const sum = lines.reduce((s, l) => s + l.weight, 0) || 1;
  for (const l of lines) {
    const frac = l.weight / sum;
    const dash = frac * c;
    const col = l.color || BLOCK_COLOR[l.block] || '#1f6b5c';
    segs.push(`<circle class="donut-seg" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${col}" stroke-width="${w}"
      stroke-dasharray="${dash} ${c - dash}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cy})"></circle>`);
    off += dash;
  }
  const etfLines = lines.filter(l => l.etf);
  const ter = etfLines.length ? G.weightedTerPct(etfLines) : null;
  const center = opts.center || (etfLines.length ? `<b>${etfLines.length}</b><small>ETFs</small>${ter != null ? `<span>TER ${fmtNum(ter, 2)} %</span>` : ''}` : `<b>100</b><small>%</small>`);
  return `<div class="donut-wrap" style="--size:${size}px">
    <svg class="donut" viewBox="0 0 240 240" width="${size}" height="${size}" role="img" aria-label="${esc(opts.aria || 'Zusammensetzung')}">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${w}"/>
      ${segs.join('')}
    </svg>
    <div class="donut-label">${center}</div>
  </div>`;
}

export function geniusTeaser(hasMix) {
  return `<section class="card genius-teaser">
    <p class="hero-kicker">Fundament-Genius</p>
    <h2>Fundament-Genius: der ganze Plan, nicht nur der Aktienkern</h2>
    <p>Kurze Fragen zu deinen Präferenzen, dazu Markttendenz, langfristige Annahmen grosser Häuser, Geopolitik und Konjunkturzyklus – alles in einem nachvollziehbaren Mix aus liquiden, möglichst günstigen ETFs, handelbar über die SIX, typischerweise bei Saxo CH. Der Anker mischt Marktkapitalisierung und BIP. Tilts bleiben begrenzt.</p>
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
      <div class="q-reg-head"><span>${esc(def.label)}</span>${hasOv ? `<span class="tag gelb">selbst festgelegt: ${fmtNum(ov, 1)} %</span>` : ''}</div>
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
      const on = q.id === 'rohstoffe'
        ? (val === 'ja' ? !!cur : !cur)
        : String(cur) === String(val);
      return `<button type="button" class="q-opt${on ? ' on' : ''}" data-action="genius-answer" data-qid="${esc(q.id)}" data-value="${esc(val)}">
        <b>${esc(o.label)}</b>${o.teaser ? `<span>${esc(o.teaser)}</span>` : ''}
      </button>`;
    }).join('')}</div>`;
  }
  const prev = i === 0 ? '#lage' : `#genius/fragen/${i}`;
  const skip = q.kind === 'regions' ? '' : (i + 1 < n ? `<a class="muted small" href="#genius/fragen/${i + 2}">Überspringen</a>` : '');
  return `<h1>Fundament-Genius</h1>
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
  const sleeves = mix.sleeveLines || [];
  const reveal = opts.reveal ? ' genius-reveal' : '';
  const p = mix.prefs || {};
  const notes = opts.migrationNotes || mix.migrationNotes || [];
  const n = lines.length;
  const al = mix.sleeves || {};
  const lead = `Fundament-Genius: ${n} ${n === 1 ? 'ETF' : 'ETFs'} im Aktien-Basisplan (${fmtNum(al.basisEquity ?? 50, 0)} % des Vermögens)${al.gold ? `, Gold ${fmtNum(al.gold, 1)} %` : ''}${al.rohstoffe ? `, Rohstoffe ${fmtNum(al.rohstoffe, 0)} %` : ''}, Liquidität ${fmtNum(al.liq ?? 25, 1)} %, eigene Ideen ${fmtNum(al.ideen ?? 20, 0)} %. Gewichtete Aktien-TER ${fmtNum(mix.weightedTer, 2)} % p.a.`;
  let h = `<h1>Dein Fundament</h1>`;
  h += `<section class="lead card">${ampelDot('gruen')}<div><p class="lead-s">${esc(lead)}</p>
    <p class="muted">${mix.capital ? `Bezogen auf ${fmtCHF(mix.capital)} (Planbetrag für die Rechnung, kein Depotwert).` : 'Lege im Aufbauplan dein Kapital fest, dann erscheinen hier Frankenbeträge.'} Saxo-Verfügbarkeit: SIX-kotiert, wahrscheinlich – vor dem Kauf in der Saxo-Suche prüfen. Keine Anlageberatung.</p></div></section>`;

  if (notes.length) h += warningList(notes);

  if (sleeves.length) {
    h += `<section class="card mix-hero${reveal}">
      ${donut(sleeves, 220, { aria: 'Gesamtportfolio', center: `<b>${mix.capital ? fmtCHF(mix.capital).replace('CHF\u00a0','').replace('CHF ','') : '100 %'}</b><small>${mix.capital ? 'Gesamt' : 'Hülsen'}</small>` })}
      <ul class="mix-legend">${sleeves.map(l => `<li><i style="background:${BLOCK_COLOR[l.block] || '#1f6b5c'}"></i><div><b>${esc(l.label || BLOCK_LABEL[l.block] || l.block)} · ${fmtNum(l.weight, 1)} %</b>
        <span>${l.etf ? esc(shortEtf(l.etf)) : (l.block === 'liq' ? 'Cash-Reserve' : l.block === 'ideen' ? 'Noch nicht zugewiesen' : 'Aktien-ETFs unten')}${l.chf != null ? ' · ' + fmtCHF(l.chf) : ''}</span></div></li>`).join('')}</ul>
    </section>`;
  }

  h += `<section class="card mix-hero">
    <h2>Aktien-Basisplan</h2>
    ${donut(lines, 200, { aria: 'Zusammensetzung des Basisplans' })}
    <ul class="mix-legend">${lines.map(l => `<li><i style="background:${BLOCK_COLOR[l.block] || '#1f6b5c'}"></i><div><b>${esc(BLOCK_LABEL[l.block] || l.block)} · ${fmtNum(l.weight, 1)} %</b>
      <span>${esc(shortEtf(l.etf))}${l.chf != null ? ' · ' + fmtCHF(l.chf) : ''}</span></div></li>`).join('')}</ul>
  </section>`;

  h += warningList(mix.warnings);
  h += scenarioCard(mix);
  h += cmaCard(mix);
  h += cycleCard(mix);
  h += modelStatsCard(mix);
  h += waterfallCard(mix);
  h += costCard(mix);

  const hasOv = p.regionGewichte && Object.keys(p.regionGewichte).length;
  h += `<section class="card mix-editor"><h2>Gewichtung anpassen</h2>
    <p>Hier kannst du Regionen stark untergewichten, auf 0 % setzen oder ein Gewicht direkt wählen. Ein selbst festgelegtes Gewicht überschreibt die Sicht und ist gelb markiert. «Auf Modell zurücksetzen» löst nur diese Overrides, die Sichten bleiben.</p>
    ${modelSliders(mix.prefs)}
    ${hasOv ? `<div class="btns"><button type="button" class="btn" data-action="genius-reset-overrides">Auf Modell zurücksetzen</button></div>` : ''}
    ${regionEditor(mix.prefs, { sliders: true, weights: mix.weights })}
    ${!hasOv ? `<div class="btns"><button type="button" class="btn ghost" data-action="genius-reset-overrides">Auf Modell zurücksetzen</button></div>` : ''}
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
  const extra = [];
  if (mix.goldEtf && al.gold > 0.05) extra.push({ block: 'gold', weight: al.gold, etf: mix.goldEtf, chf: mix.goldChf, ofTotal: true });
  if (mix.rohstoffeEtf && al.rohstoffe > 0.05) extra.push({ block: 'rohstoffe', weight: al.rohstoffe, etf: mix.rohstoffeEtf, chf: sleeves.find(s => s.block === 'rohstoffe')?.chf, ofTotal: true });
  for (const l of lines.concat(extra)) {
    const e = l.etf;
    h += `<tr>
      <td><b>${esc(e.name)}</b><br><span class="muted small">${esc(BLOCK_LABEL[l.block] || l.block)}${l.ofTotal ? ' · am Gesamtvermögen' : ' · am Basisplan'}${e.waehrungsgesichert ? ' · CHF-gesichert' : ''}${e.groesseUnter1Mrd ? ' · <span class="tag gelb">unter 1 Mrd.</span>' : ''}</span></td>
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
  const al2 = mix.sleeves;
  if (al2) {
    if (al2.goldSoll === 0) bits.push('Gold bleibt bei 0 %, die Liquidität bei 30 %.');
    else bits.push(`Gold ist ein eigener Baustein mit ${fmtNum(al2.gold, 1)} % des Gesamtvermögens (Soll ${fmtNum(al2.goldSoll, 0)} %)${mix.goldEtf ? `, umgesetzt mit ${mix.goldEtf.ticker} in ${mix.goldEtf.sixCcy}` : ''}.`);
    if (al2.rohstoffe) bits.push(`Ein breiter Rohstoff-ETF ist eingeschaltet (${fmtNum(al2.rohstoffe, 0)} % des Vermögens, zulasten des Aktien-Kerns).`);
    else bits.push('Ein breiter Rohstoff-ETF bleibt aus (Voreinstellung), weil die geprüfte SIX-Linie unter 1 Mrd. CHF liegt und in USD handelt.');
  }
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
  const rend = s.expectedValuation != null ? `<p>Modellschätzung der erwarteten 10-Jahres-Rendite (CHF-adjustiert, aus den Bewertungszahlen, keine Prognose): Fundament-Mix ${fmtNum(s.expectedValuation, 2)} % p.a. bei einer Modell-Volatilität von ${fmtNum(s.vol, 1)} %. Der schlichte Welt-plus-Schweiz-Mix kommt auf ${sb.expected != null ? fmtNum(sb.expected, 2) + ' % p.a.' : '–'} bei ${sb.vol != null ? fmtNum(sb.vol, 1) + ' %' : '–'} Volatilität.</p>` : '';
  return `<section class="card"><h2>Vergleich mit Welt plus Schweiz</h2>
    ${rend}
    <p>Gewichtete TER: Welt plus Schweiz ${fmtNum(terB, 2)} %, Fundament-Mix ${fmtNum(terM, 2)} % p.a.</p>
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
  return `<details class="fach" id="fachansicht"><summary>Details: Rechenweg<span class="hint">Jeder Rechenschritt und das Wasserfall</span></summary><div class="fach-body">
    <p>Der Fundament-Genius rechnet deterministisch in vier Schichten (Black-Litterman-light): (1) Anker aus MSCI-ACWI-Marktkapitalisierung und IWF-BIP-Anteilen (Standard 50/50) plus Schweiz-Regel, (2) Bewertung: begrenzte Mischung mit einer Mean-Variance-Allokation auf datierte 10-Jahres-Modellerwartungen (Research Affiliates, 30.11.2026), (3) Meinungen, Lagebild (Bewertung, Momentum, Geopolitik) und Zyklusphase als begrenzte Views mit Konfidenz; «raus» ist eine harte 0-%-Grenze und wird durch Tilts nicht wieder angehoben, (4) Streuung: Long only, Höchstgewicht, Mindestlinie, leichte Risiko-Glättung, danach Mapping auf die jeweils günstigste liquide SIX-Linie, sofern keine begründete Ausnahme (etwa CHF-Handelslinie) greift. Langfrist-Annahmen von Vanguard, J.P. Morgan, BlackRock und Research Affiliates erscheinen als Spanne und als Szenarien Basis/Bull/Bär, ohne eine zweite, versteckte Allokation daraus zu bauen. Gold und optionale Rohstoffe sind Hülsen des Gesamtvermögens, nicht Teil der Aktiengewichte.</p>
    ${mix.waterfall ? '<p class="muted small">Das Wasserfall oben wiederholt Anker, Bewertung, Meinungen und Streuung je Region.</p>' : ''}
    <ol class="steps-fach">${rows}</ol>
    <p class="muted small">${esc(mix.disclaimer)}</p>
  </div></details>`;
}

export function lagePage(lage, hasMix, fundament) {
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
  if (fundament) {
    h += cycleCard({ zyklus: fundament.zyklus });
    h += cmaCard({ cmaSpanne: G.cmaRanges(fundament), fundament });
  }
  const g = lage.indexGewichte;
  if (g) h += `<details class="fach"><summary>Marktkapitalisierung MSCI World<span class="hint">Neutralgewichte</span></summary><div class="fach-body">
    <p>${esc(g.hinweis || '')}</p>
    <p class="mono">USA ${g.gewichte.usa} % · Japan ${g.gewichte.japan} % · UK ${g.gewichte.uk} % · Kanada ${g.gewichte.kanada} % · Schweiz ${g.gewichte.schweiz} % · übrige ${g.gewichte.other} %.</p>
    <p class="muted small">${esc(g.quelle)}.</p>
  </div></details>`;
  return h;
}


function scenarioCard(mix) {
  const sc = mix.scenarios;
  if (!sc || !sc.portfolioUsd) return '';
  const p = sc.portfolioUsd;
  const m = sc.portfolioModelChf || {};
  return `<section class="card"><h2>Szenarien: Basis, Bull, Bär</h2>
    <p>Erwartete 10-Jahres-Rendite des Aktienmixes, annualisiert, in US-Dollar anhand der vorliegenden Haus-Annahmen (Spanne) und als Modellpunkt in Franken.</p>
    <ul class="scenario-pills">
      <li><span>Bär</span><b>${fmtNum(p.bear, 1)} %</b><small>untere Haus-Grenze, USD</small></li>
      <li class="is-base"><span>Basis</span><b>${fmtNum(p.base, 1)} %</b><small>Modell / Mitte, USD</small></li>
      <li><span>Bull</span><b>${fmtNum(p.bull, 1)} %</b><small>obere Haus-Grenze, USD</small></li>
      ${m.expected != null ? `<li><span>Modell CHF</span><b>${fmtNum(m.expected, 1)} %</b><small>bewertungsbasiert, vol. ${fmtNum(m.vol, 1)} %</small></li>` : ''}
    </ul>
    <div class="tablewrap"><table class="etf-mix"><thead><tr><th>Region</th><th class="r">Gewicht</th><th class="r">Bär USD</th><th class="r">Basis USD</th><th class="r">Bull USD</th><th class="r">Modell CHF</th></tr></thead><tbody>
      ${sc.rows.map(r => `<tr class="${r.weight < 0.2 ? 'is-zero' : ''}"><td>${esc(BLOCK_LABEL[r.block] || r.block)}${r.rangeFrom === 'dmExUs' && !r.hasRange ? '' : (r.rangeFrom === 'dmExUs' ? ' <span class="muted small">(über DM ex USA)</span>' : '')}</td><td class="r">${fmtNum(r.weight, 1)} %</td><td class="r">${r.bear != null ? fmtNum(r.bear, 1) + ' %' : '–'}</td><td class="r">${r.baseUsd != null ? fmtNum(r.baseUsd, 1) + ' %' : '–'}</td><td class="r">${r.bull != null ? fmtNum(r.bull, 1) + ' %' : '–'}</td><td class="r">${r.baseChf != null ? fmtNum(r.baseChf, 1) + ' %' : '–'}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="muted small">${esc(sc.hinweis)}</p>
  </section>`;
}
function cmaCard(mix) {
  const sp = mix.cmaSpanne || (mix.fundament ? G.cmaRanges(mix.fundament) : null);
  if (!sp || !sp.haeuser) return '';
  const keyRows = ['usa', 'dmExUs', 'europaRest', 'japan', 'em', 'acwi'].filter(k => sp.keys[k]);
  const houses = sp.haeuser;
  let body = houses.map(h => `<li><b>${esc(h.name)}</b> · Stand ${esc(h.stand)}${h.publiziert ? `, veröffentlicht ${esc(h.publiziert)}` : ''}. ${esc(h.horizont || '')}, ${esc(h.waehrung || '')}. ${h.url ? `<a href="${esc(h.url)}" target="_blank" rel="noopener">Quelle</a>` : ''} ${h.hinweis ? `<span class="muted small">${esc(h.hinweis)}</span>` : ''}</li>`).join('');
  const tr = keyRows.map(k => {
    const r = sp.keys[k];
    const lab = { usa: 'USA', dmExUs: 'Industrieländer ex USA', europaRest: 'Europa und übrige', japan: 'Japan', em: 'Schwellenländer', acwi: 'ACWI / Global' }[k] || k;
    return `<tr><td>${esc(lab)}</td><td class="r">${fmtNum(r.min, 1)}–${fmtNum(r.max, 1)} %</td><td class="muted small">${r.houses.map(x => `${esc(x.name.split(' ')[0])}${x.punkt != null ? ' ' + fmtNum(x.punkt, 1) : (x.min != null ? ' ' + fmtNum(x.min, 1) + '–' + fmtNum(x.max, 1) : '')}`).join(' · ')}</td></tr>`;
  }).join('');
  return `<section class="card"><h2>Langfrist-Annahmen der Häuser</h2>
    <p>Spanne der vorliegenden, datierten Annahmen (USD, nominal). Horizonte, Indizes und Methoden unterscheiden sich – deshalb eine Spanne, kein Mittelwert als Scheingenauigkeit. Für Europa und Japan haben nicht alle Häuser eine eigene Zahl.</p>
    <div class="tablewrap"><table class="etf-mix"><thead><tr><th>Block</th><th class="r">Spanne USD</th><th>Häuser</th></tr></thead><tbody>${tr}</tbody></table></div>
    <ul class="cma-sources">${body}</ul>
    <p class="muted small">${esc(sp.hinweis || '')}</p>
  </section>`;
}
function cycleCard(mix) {
  const z = mix.zyklus;
  if (!z || !z.regionen) return '';
  const labs = { usa: 'USA', europaRest: 'Europa / übrige', japan: 'Japan', schweiz: 'Schweiz', em: 'Schwellenländer' };
  let h = `<section class="card"><h2>Konjunkturzyklus</h2>
    <p>${esc(z.hinweis || '')} ${esc(z.indikatorenFehlend || '')}</p><ul class="cycle-list">`;
  for (const [k, lab] of Object.entries(labs)) {
    const r = z.regionen[k]; if (!r) continue;
    const tag = r.artPhase === 'Fakt' ? 'gruen' : 'gelb';
    h += `<li><div class="cycle-head"><b>${esc(lab)}</b> <span class="tag ${tag}">${esc(r.phase)}</span> <span class="muted small">${esc(r.artPhase)}</span></div>
      <p>${esc(r.begruendung)}</p>`;
    if (r.indikatoren && r.indikatoren.length) {
      h += `<ul class="lage-facts">${r.indikatoren.map(it => `<li><span class="tag ${it.art === 'Fakt' ? 'gruen' : 'gelb'}">${esc(it.art)}</span><div><p><b>${esc(it.name)}</b>: ${esc(String(it.wert))}${it.einheit ? ' ' + esc(it.einheit) : ''} (${esc(it.periode)})</p>${it.quelle ? `<span class="src">${esc(it.quelle)}${it.url ? ` · <a href="${esc(it.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</span>` : ''}</div></li>`).join('')}</ul>`;
    }
    h += `</li>`;
  }
  h += `</ul></section>`;
  return h;
}
function costCard(mix) {
  const c = mix.cost;
  if (!c || !c.mix) return '';
  const a = c.assumptions;
  const d = c.mix.drag;
  const rows = (c.rows || []).map(r => `<tr>
    <td>${esc(r.ticker)}<br><span class="muted small">${esc(r.name)}</span></td>
    <td class="r">${fmtNum(r.ter, 2)} %</td>
    <td class="r">${fmtNum(r.spreadPct, 2)} %</td>
    <td class="r">${r.fxPct ? fmtNum(r.fxPct, 2) + ' %' : '–'}</td>
    <td class="r">${fmtNum(r.oneWayPct, 2)} %</td>
    <td class="r">${r.drag ? fmtCHF(r.drag.dragChf) : '–'}</td>
  </tr>`).join('');
  return `<section class="card cost-card"><h2>Was die Kosten über 20 Jahre fressen</h2>
    <p>TER der Fonds plus geschätzte Handelskosten bei Saxo CH (Kommission, gesetzliche Umsatzabgabe, Devisenmarge, angenommener Spread). Die Ordergrösse ist ein Kauf für das ganze Vermögen, anteilig auf die Linien (kein voller Betrag je ETF). Der 20-Jahres-Effekt gilt für den aktuellen Aktien-Betrag bei einer Modellrendite von ${fmtNum(c.mix.expected, 1)} % p.a. vor Kosten – eine Rechenhilfe, keine Prognose.</p>
    <p class="cost-sum">Gewichtete TER <b>${fmtNum(c.mix.weightedTer, 2)} % p.a.</b> · über ${a.horizonYears} Jahre etwa <b>${fmtCHF(d.dragChf)}</b> weniger Endwert als ohne diese Kosten (${fmtNum(d.dragPctOfGross, 1)} % des Endwerts ohne Kosten).</p>
    <div class="cost-inputs">
      <label>Ordergrösse CHF <input type="number" min="500" step="500" value="${a.orderChf}" data-action="genius-cost" data-field="orderChf"></label>
      <label>Käufe pro Jahr <input type="number" min="0" max="24" step="1" value="${a.purchasesPerYear}" data-action="genius-cost" data-field="purchasesPerYear"></label>
      <label>Spread je Seite % <input type="number" min="0" max="1" step="0.01" value="${a.spreadOneWayPct}" data-action="genius-cost" data-field="spreadOneWayPct"></label>
      <label class="check"><input type="checkbox" data-action="genius-cost" data-field="autoInvest" ${a.autoInvest ? 'checked' : ''}> AutoInvest (Kommission 0, Annahme)</label>
    </div>
    <div class="tablewrap"><table class="etf-mix"><thead><tr><th>Linie</th><th class="r">TER</th><th class="r">Spread*</th><th class="r">Devisen</th><th class="r">Einweg Kauf</th><th class="r">${a.horizonYears} J. Drag</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted small">*Spread ist eine Annahme (Standard ${fmtNum(G.defaultCostAssumptions().spreadOneWayPct, 2)} %), nicht an der SIX gemessen. Kommission Classic ${fmtNum(a.saxoCommissionPct, 2)} %, min. ${fmtCHF(a.saxoCommissionMinChf)}, Devisen ${fmtNum(a.saxoFxPct, 2)} % nur bei Nicht-CHF-Linie. Umsatzabgabe 0.075 % (CH-Domizil) bzw. 0.15 % (ausländisch), gesetzlich. ${esc(c.quellen.commission || '')} ${esc(c.quellen.fx || '')}</p>
  </section>`;
}

function shortEtf(e) { return String(e.name || '').replace(/\s+UCITS ETF.*$/, '').replace(/\s+ETF.*$/, ' ETF'); }
function fmtSize(e) {
  const n = e.groesseChfMio;
  if (!(n > 0)) return '–';
  return n >= 1000 ? `CHF ${fmtNum(n / 1000, 1)} Mrd.` : `CHF ${fmtNum(n, 0)} Mio.`;
}
function ampelDot(l) { return `<span class="ampel ${l} big" role="img" aria-label="Ampel"></span>`; }
