// Themen, Ideen-Steckbriefe und Beobachtungsliste (Etappe 2).
export const THEME_COLORS = {
  energie: '#d9772c', gesundheit: '#c45b6c', quantencomputing: '#6b5ea7',
  nahrung: '#6a8f3a', wasser: '#2a7aa8', robotik: '#1f6b5c', qualitaet: '#8a6a2a',
  stromnetze: '#c4622a', amr: '#4a6e5c', alterung: '#7a5a7d', kupfer: '#b87333',
};
const KIND = { gesetzt: 'Gesetzt', vorschlag: 'Neu vorgeschlagen', 'neu vorgeschlagen': 'Neu vorgeschlagen' };
const FEATURED_PREF = ['6370', 'NTR', '6954']; // Kurita, Nutrien, Fanuc — wenig gehypt, Kernposition

export const DEFAULT_IDEAS = {
  version: 2, stand: '', quelle: '', disclaimer: '',
  ideeDesMonats: { titel: 'Ideen des Monats folgen', thema: '', teaser: 'Sobald eine Forschungsdatei geladen ist, erscheint hier die Idee des Monats.', status: 'teaser' },
  themen: [], topPicks: [],
};

export function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export function ideaId(idea) {
  const t = String(idea.ticker || idea.isin || idea.id || idea.name || '').trim();
  return t.replace(/[^A-Za-z0-9]+/g, '').toUpperCase() || 'IDEA';
}
const SHORT_ALIAS = {
  'International Business Machines': 'IBM',
  'Kurita Water Industries': 'Kurita',
  'Chugai Pharmaceutical': 'Chugai',
  'Hamamatsu Photonics': 'Hamamatsu',
  'Teledyne Technologies': 'Teledyne',
  'Harmonic Drive Systems': 'Harmonic Drive',
  'Shin-Etsu Chemical': 'Shin-Etsu',
  'Sumitomo Electric Industries': 'Sumitomo Electric',
  'Landis+Gyr Group': 'Landis+Gyr',
  'Basilea Pharmaceutica': 'Basilea',
  'Burckhardt Compression': 'Burckhardt',
};
export function shortName(name) {
  let s = String(name || '').replace(/\s*\(.*$/, '');
  s = s.replace(/,?\s*(&\s*)?(Corporation|Corp\.?|Ltd\.?|Inc\.?|plc|AG|Holding AG|Co\.,?\s*Ltd\.?|Company|Limited|S\.A\.?|SA|K\.K\.|KK|Group)\s*$/i, '');
  s = s.replace(/,?\s*&\s*(Co\.?|Company)\.?\s*$/i, '');
  s = s.replace(/[,\s]+$/g, '').trim();
  for (const [k, v] of Object.entries(SHORT_ALIAS)) if (s === k || s.startsWith(k)) return v;
  return s || name;
}
export function isUngeprueft(m) {
  const blob = [m?.name, m?.value, m?.source].map(x => x || '').join(' ');
  return /ungeprüft|nicht geprüft|Einschätzung|Hintergrundwissen/i.test(blob) || !m?.source;
}
function mapEtf(e) {
  if (!e) return null;
  if (typeof e === 'string') return { name: e };
  const o = {};
  for (const k of ['name', 'isin', 'ter', 'fundSizeEur', 'ticker', 'source', 'date']) if (e[k]) o[k] = e[k];
  return o;
}
function mapIdea(idea, theme, topIds) {
  const id = idea.id && /^[A-Z0-9]+$/.test(String(idea.id)) ? String(idea.id).toUpperCase() : ideaId(idea);
  const mets = (idea.metrics || []).map(m => {
    const mm = { name: m.name, value: m.value, source: m.source, date: m.date };
    if (m.ungeprueft || isUngeprueft(m)) mm.ungeprueft = true;
    return mm;
  });
  const ticker = idea.ticker || '';
  return {
    id,
    name: idea.name || idea.titel || '',
    kurzname: shortName(idea.name || idea.titel || idea.kurzname || ''),
    ticker, isin: idea.isin || '',
    isinCheck: idea.isinCheck || '',
    yahooTicker: idea.yahooTicker || '',
    exchange: idea.exchange || idea.boerse || '',
    currency: idea.currency || idea.waehrung || '',
    category: idea.category || idea.kategorie || '',
    thesis: idea.thesis || idea.these || '',
    counterThesis: idea.counterThesis || idea.gegenthese || '',
    exitCriterion: idea.exitCriterion || idea.ausstieg || idea.ausstiegskriterium || '',
    tradability: idea.tradability || idea.handelbarkeit || '',
    benchmarkEtf: typeof idea.benchmarkEtf === 'string' ? idea.benchmarkEtf : (idea.benchmarkEtf?.name || idea.vergleichsindex || theme?.benchmarkEtf?.name || ''),
    metrics: mets,
    topPick: idea.topPick || topIds.has(id) || topIds.has(String(ticker).toUpperCase()),
  };
}
function mapTheme(t, topIds, i) {
  const id = t.id || 't' + i;
  const etf = mapEtf(t.benchmarkEtf);
  const ideas = (t.ideas || t.ideen || []).map(x => mapIdea(x, { ...t, benchmarkEtf: etf }, topIds));
  const notes = t.watchNotes || t.watchlist || [];
  const watchNotes = (notes || []).map(n => typeof n === 'string' ? { text: n } : n);
  return {
    id, name: t.name || t.titel || t.thema || id,
    stand: t.stand || KIND[t.kind] || t.kind || t.status || '',
    kind: t.kind || '',
    farbe: t.farbe || t.color || THEME_COLORS[id] || '#1f6b5c',
    hypeLevel: t.hypeLevel || t.hype || '',
    hypeCheck: t.hypeCheck || '',
    hypeSources: t.hypeSources || [],
    valueChainAngle: t.valueChainAngle || '',
    justification: t.justification || '',
    benchmarkEtf: etf,
    teaser: t.teaser || (t.valueChainAngle || t.hypeCheck || '').slice(0, 280),
    ideas, watchNotes,
  };
}
function pickFeatured(themen, raw) {
  if (raw.ideeDesMonats || raw.idee_des_monats || raw.featured) {
    const idee = raw.ideeDesMonats || raw.idee_des_monats || raw.featured;
    const thema = themen.find(t => t.id === idee.themaId || t.name === idee.thema);
    const idea = thema && (thema.ideas || []).find(x => x.id === idee.ideaId || x.ticker === idee.ticker);
    return {
      titel: idee.titel || idee.title || idee.name || idea?.name || 'Idee des Monats',
      kurzname: shortName(idee.kurzname || idea?.kurzname || idee.titel || idee.name || ''),
      thema: idee.thema || idee.theme || thema?.name || '',
      themaId: idee.themaId || thema?.id || '',
      ideaId: idee.ideaId || idea?.id || '',
      ticker: idee.ticker || idea?.ticker || '',
      isin: idee.isin || idea?.isin || '',
      kategorie: idee.kategorie || idee.category || idea?.category || '',
      teaser: idee.teaser || idee.zusammenfassung || idee.summary || idee.text || idee.thesis || idea?.thesis || '',
      status: idee.status || (idee.teaser || idea ? 'live' : 'teaser'),
    };
  }
  for (const pref of FEATURED_PREF) {
    for (const th of themen) {
      const idea = (th.ideas || []).find(x => x.id === pref || x.ticker === pref);
      if (idea) return {
        titel: idea.name, kurzname: idea.kurzname, thema: th.name, themaId: th.id,
        ideaId: idea.id, ticker: idea.ticker, isin: idea.isin, kategorie: idea.category,
        teaser: idea.thesis, status: 'live',
      };
    }
  }
  const first = themen.find(t => (t.ideas || []).some(i => i.category === 'Kernposition')) || themen[0];
  const idea = first && (first.ideas || []).find(i => i.category === 'Kernposition') || first?.ideas?.[0];
  if (!idea) return DEFAULT_IDEAS.ideeDesMonats;
  return { titel: idea.name, kurzname: idea.kurzname, thema: first.name, themaId: first.id, ideaId: idea.id, ticker: idea.ticker, isin: idea.isin, kategorie: idea.category, teaser: idea.thesis, status: 'live' };
}

export function normalizeIdeas(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Keine gültige Ideen-Datei (JSON-Objekt erwartet).');
  const list = obj.themen || obj.themes || obj.themenliste;
  if (!Array.isArray(list)) throw new Error('Feld «themen» oder «themes» muss eine Liste sein.');
  const tops = obj.topPicks || obj.top_picks || [];
  const topIds = new Set();
  for (const p of tops) {
    if (p.ticker) topIds.add(String(p.ticker).replace(/[^A-Za-z0-9]+/g, '').toUpperCase());
    if (p.isin) topIds.add(p.isin);
  }
  const themen = list.map((t, i) => mapTheme(t, topIds, i));
  return {
    version: obj.schemaVersion || obj.version || 2,
    stand: obj.stand || obj.asOf || obj.as_of || obj.datum || obj.generatedAt || '',
    quelle: obj.quelle || obj.source || obj.disclaimer || '',
    disclaimer: obj.disclaimer || obj.quelle || 'Keine Anlageberatung.',
    generatedAt: obj.generatedAt || '',
    constraints: obj.constraints || null,
    ideeDesMonats: pickFeatured(themen, obj),
    themen,
    topPicks: tops,
    helusPharma: obj.helusPharma || null,
  };
}

export async function fetchBundledIdeas() {
  const url = new URL('data/ideas.json', document.baseURI);
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return normalizeIdeas(await r.json());
}

export function findTheme(data, id) { return (data?.themen || []).find(t => t.id === id); }
export function findIdea(theme, id) { return (theme?.ideas || []).find(i => i.id === id || i.ticker === id); }
export function ideaHref(themeId, ideaId) { return ideaId ? `#themen/${themeId}/${ideaId}` : `#themen/${themeId}`; }
export function ideaKey(themeId, ideaId) { return `${themeId}/${ideaId}`; }

export function hypeClass(level) {
  const s = String(level || '').toLowerCase();
  if (/^hoch|\bhoch bei/.test(s) && !/tief/.test(s)) return 'hoch';
  if (/tief bis mittel|mittel bis hoch|^mittel\b/.test(s)) return 'mittel';
  if (/^tief|hype ist entwichen/.test(s)) return 'tief';
  if (/hoch/.test(s)) return 'hoch';
  if (/mittel/.test(s)) return 'mittel';
  if (/tief/.test(s)) return 'tief';
  return 'mittel';
}
export function hypeLabel(level) {
  const s = String(level || '');
  const m = s.match(/^(tief bis mittel|mittel bis hoch|tief|mittel|hoch)/i);
  return m ? m[1] : (s || 'offen');
}

export function starBtn(key, watched, label) {
  const on = watched.has(key);
  return `<button type="button" class="star ${on ? 'on' : ''}" data-action="star" data-key="${esc(key)}" aria-pressed="${on}" aria-label="${on ? 'Von der Beobachtungsliste nehmen' : 'Auf die Beobachtungsliste'} — ${esc(label || '')}">${on ? '★' : '☆'}</button>`;
}

export function ideasTeaser(ideas, opts = {}) {
  const d = ideas || DEFAULT_IDEAS;
  const m = d.ideeDesMonats || {};
  const themen = d.themen || [];
  const live = m.status === 'live';
  const href = m.themaId && m.ideaId ? ideaHref(m.themaId, m.ideaId) : '#themen';
  const kicker = opts.kicker || (live ? 'Aus der monatlichen Recherche' : 'Vorschau');
  return `<section class="card teasers">
    <div class="sechead"><div><h2>Ideen des Monats</h2><p class="muted small">${esc(kicker)}${d.stand ? ' · ' + esc(d.stand) : ''}</p></div>${live ? '<span class="tag gruen">live</span>' : '<span class="tag">kommt bald</span>'}</div>
    <a class="idee-card" href="${esc(href)}">
      ${m.thema ? `<span class="idee-thema">${esc(m.thema)}${m.kategorie ? ' · ' + esc(m.kategorie) : ''}</span>` : ''}
      <h3>${esc(m.kurzname || m.titel)}</h3>
      <p>${esc(m.teaser)}</p>
      <span class="linkish">${live ? 'Zum Steckbrief' : 'Steckbrief folgt'}</span>
    </a>
    ${themen.length ? `<h3 class="teaser-h">Deine Themen</h3>
    <div class="themen-tiles">${themen.map(t => {
      const names = (t.ideas || []).slice(0, 4).map(i => i.kurzname || i.name).filter(Boolean);
      const hype = t.hypeLevel ? `<span class="hype ${hypeClass(t.hypeLevel)}">${esc(hypeLabel(t.hypeLevel))}</span>` : '';
      return `<a class="tile" href="${ideaHref(t.id)}" ${t.farbe ? `style="--tile:${esc(t.farbe)}"` : ''}><b>${esc(t.name.split(' (')[0])}</b>${hype}<span>${names.length ? esc(names.join(' · ')) : esc(t.stand || t.teaser || '')}</span></a>`;
    }).join('')}</div>` : '<p class="muted">Noch keine Themen geladen. In den Einstellungen kannst du ein Ideen-JSON importieren.</p>'}
    ${d.quelle ? `<p class="muted small src-line">${esc((d.quelle + '').split('.')[0])}.</p>` : ''}
  </section>`;
}

function etfLine(e) {
  if (!e) return '';
  if (typeof e === 'string') return esc(e);
  const bits = [e.name, e.isin, e.ter ? 'TER ' + e.ter : '', e.fundSizeEur ? 'Fonds ' + e.fundSizeEur + ' EUR' : ''].filter(Boolean);
  const src = [e.source, e.date].filter(Boolean).join(', ');
  return `${esc(bits.join(' · '))}${src ? ` <span class="src">(${esc(src)})</span>` : ''}`;
}

export function themesOverview(data, watched) {
  const themen = data?.themen || [];
  const picks = (data?.topPicks || []).slice(0, 11);
  const starred = [];
  for (const t of themen) for (const i of t.ideas || []) if (watched.has(ideaKey(t.id, i.id))) starred.push({ t, i });
  const nIdeen = themen.reduce((s, t) => s + (t.ideas || []).length, 0);
  const nWetten = themen.reduce((s, t) => s + (t.ideas || []).filter(i => i.category === 'Wette').length, 0);
  const lead = themen.length
    ? `${themen.length}\u00a0Themen, ${nIdeen}\u00a0Ideen (davon ${nWetten}\u00a0Wetten). Die Idee des Monats ist ${data.ideeDesMonats?.kurzname || data.ideeDesMonats?.titel || 'noch offen'}. Alle Wetten zusammen bleiben bei höchstens 5 % des Vermögens — also eine Auswahl, nicht die ganze Liste.`
    : 'Noch keine Themen geladen.';
  let h = `<h1>Themen & Ideen</h1>`;
  h += `<section class="lead card">${ampelDot(themen.length ? 'gruen' : 'grau')}<div><p class="lead-s">${esc(lead)}</p><p class="muted">${esc(data?.stand || '')}${data?.stand ? '. ' : ''}Messen statt glauben: jede Idee hat einen Vergleichsindex. Keine Anlageberatung.</p></div></section>`;
  if (starred.length) {
    h += `<section class="card"><div class="sechead"><h2>Deine Beobachtungsliste</h2><span class="tag">${starred.length}</span></div>
      <ul class="idea-list">${starred.map(({ t, i }) => ideaRow(t, i, watched, true)).join('')}</ul></section>`;
  }
  h += `<section class="theme-list">`;
  for (const t of themen) {
    const names = (t.ideas || []).map(i => i.kurzname).join(' · ');
    const etf = t.benchmarkEtf?.name ? t.benchmarkEtf.name : '';
    h += `<a class="card theme-row" href="${ideaHref(t.id)}" style="--tile:${esc(t.farbe)}">
      <div class="theme-head"><h2>${esc(t.name)}</h2><span class="tag">${esc(t.stand || '')}</span><span class="hype ${hypeClass(t.hypeLevel)}">${esc(hypeLabel(t.hypeLevel))}</span></div>
      <p class="theme-hype">${esc(t.hypeCheck || t.teaser || '')}</p>
      ${t.valueChainAngle ? `<p class="muted small theme-chain"><b>Wertschöpfungskette:</b> ${esc(t.valueChainAngle)}</p>` : ''}
      ${etf ? `<p class="muted small"><b>Vergleichs-ETF:</b> ${etfLine(t.benchmarkEtf)}</p>` : ''}
      <p class="names">${esc(names)}</p>
    </a>`;
  }
  h += `</section>`;
  if (picks.length) {
    h += `<section class="card"><h2>Top-Ideen dieser Recherche</h2><p class="muted small">Auswahl für die ersten Satelliten-Positionen — nicht überhitzt, Streuung über Themen. ${esc((data.constraints && data.constraints.satellitTitel) ? 'Der Satellit soll ' + data.constraints.satellitTitel + ' Titel haben.' : '')}</p>
      <ul class="pick-list">${picks.map(p => {
        const th = themen.find(t => t.id === p.themeId);
        const id = ideaId(p);
        const href = p.themeId ? ideaHref(p.themeId, id) : '#themen';
        return `<li><a href="${href}"><span class="tag ${p.category === 'Wette' ? 'gelb' : 'gruen'}">${esc(p.category || '')}</span> <b>${esc(shortName(p.name))}</b> <span class="muted">${esc(th?.name.split(' (')[0] || p.themeId || '')}</span><br><span class="muted small">${esc(p.why || '')}</span></a></li>`;
      }).join('')}</ul></section>`;
  }
  h += fachBox(`<p>${esc(data?.disclaimer || 'Keine Anlageberatung.')}</p>
    <p class="muted small">Kennzahlen sind Momentaufnahmen (Yahoo Finance, inoffizielle Schnittstelle) und müssen monatlich erneuert werden. Was ohne prüfbare Quelle blieb, ist als «ungeprüft» markiert. Saxo-Verfügbarkeit: «wahrscheinlich» heisst Hauptbörse in einem von Saxo bedienten Markt; vor dem Kauf prüfen.</p>
    ${data?.constraints ? `<p class="mono">Limiten: Kernposition max. ${esc(data.constraints.kernMaxProzent)} % · Wette max. ${esc(data.constraints.wetteMaxProzent)} % je Titel, alle Wetten max. ${esc(data.constraints.alleWettenMaxProzent)} % · Thema max. ${esc(data.constraints.themaMaxProzent)} % · ${esc(data.constraints.direkteRuestung || 'Keine direkte Rüstung')}.</p>` : ''}`, 'Quellen, Grenzen, Limiten');
  return h;
}

export function themePage(data, theme, watched) {
  if (!theme) return `<h1>Thema nicht gefunden</h1><p><a href="#themen">Zurück zur Übersicht</a></p>`;
  const hype = theme.hypeLevel || '';
  const lead = `${theme.name.split(' (')[0]}: Hype «${hypeLabel(hype)}». ${(theme.hypeCheck || '').split('.')[0] || theme.teaser || ''}.`;
  let h = crumb([{ href: '#themen', label: 'Themen & Ideen' }, { label: theme.name.split(' (')[0] }]);
  h += `<h1>${esc(theme.name)}</h1>`;
  h += `<section class="lead card">${ampelDot(hypeClass(hype) === 'hoch' ? 'gelb' : 'gruen')}<div><p class="lead-s">${esc(lead)}</p><p class="muted">${esc(theme.stand || '')}${theme.benchmarkEtf?.name ? ' · Vergleichsindex: ' + esc(theme.benchmarkEtf.name) : ''}</p></div></section>`;
  h += `<section class="card"><h2>Hype-Check</h2><p>${esc(theme.hypeCheck || '–')}</p>
    ${theme.valueChainAngle ? `<h2>Wo in der Kette liegt die Chance?</h2><p>${esc(theme.valueChainAngle)}</p>` : ''}
    ${theme.justification ? `<h2>Warum dieses Thema?</h2><p>${esc(theme.justification)}</p>` : ''}
    ${theme.benchmarkEtf ? `<p class="muted small"><b>Vergleichs-ETF:</b> ${etfLine(theme.benchmarkEtf)}</p>` : ''}</section>`;
  h += `<h2 class="sec">Ideen</h2><div class="idea-grid">${(theme.ideas || []).map(i => ideaCard(theme, i, watched)).join('')}</div>`;
  if (theme.watchNotes?.length) {
    h += `<section class="card"><h2>Weitere Namen (ohne Steckbrief)</h2><ul class="notes">${theme.watchNotes.map(n => `<li>${esc(n.text || n.name || '')}</li>`).join('')}</ul><p class="muted small">Nur Beobachtung, keine Kaufempfehlung.</p></section>`;
  }
  const srcs = theme.hypeSources || [];
  h += fachBox((srcs.length ? `<h4>Quellen zum Hype-Check</h4><ul>${srcs.map(s => `<li>${esc(s.source || s.title || '')}${s.date ? ' · ' + esc(s.date) : ''}${s.url ? ` — <a href="${esc(s.url)}" target="_blank" rel="noopener">Link</a>` : ''}</li>`).join('')}</ul>` : '<p class="muted">Keine zusätzlichen Quellen hinterlegt.</p>') + `<p class="muted small">Stand der Recherche: ${esc(data?.stand || '')}.</p>`, 'Quellen und Berechnungsweg');
  return h;
}

function ideaCard(theme, i, watched) {
  const key = ideaKey(theme.id, i.id);
  const draw = (i.metrics || []).find(m => /52-Wochen-Hoch|Hoch \(Hype/i.test(m.name || ''));
  return `<article class="card idea-card-full">
    <div class="idea-top">${starBtn(key, watched, i.kurzname)}
      <a class="idea-main" href="${ideaHref(theme.id, i.id)}">
        <div class="itags">${i.topPick ? '<span class="tag accent">Top-Idee</span>' : ''}<span class="tag ${i.category === 'Wette' ? 'gelb' : 'gruen'}">${esc(i.category || '')}</span></div>
        <h3>${esc(i.kurzname || i.name)}</h3>
        <p class="muted small">${esc([i.ticker, i.isin, i.exchange, i.currency].filter(Boolean).join(' · '))}</p>
        <p>${esc((i.thesis || '').split('.')[0] || '')}.</p>
        ${draw ? `<p class="muted small">Kurs vs. 52-Wochen-Hoch: <b>${esc(draw.value)}</b></p>` : ''}
        <span class="linkish">Steckbrief öffnen</span>
      </a>
    </div>
  </article>`;
}

function ideaRow(theme, i, watched) {
  return `<li class="idea-row">${starBtn(ideaKey(theme.id, i.id), watched, i.kurzname)}
    <a href="${ideaHref(theme.id, i.id)}"><b>${esc(i.kurzname || i.name)}</b> <span class="tag ${i.category === 'Wette' ? 'gelb' : 'gruen'}">${esc(i.category || '')}</span> <span class="muted">${esc(theme.name.split(' (')[0])}</span></a></li>`;
}

export function ideaPage(data, theme, idea, watched, helus) {
  if (!theme || !idea) return `<h1>Idee nicht gefunden</h1><p><a href="#themen">Zurück zur Übersicht</a></p>`;
  const key = ideaKey(theme.id, idea.id);
  const draw = (idea.metrics || []).find(m => /52-Wochen-Hoch|Hoch \(Hype/i.test(m.name || ''));
  const lead = `${idea.kurzname || idea.name} ist eine ${idea.category || 'Idee'} im Thema ${theme.name.split(' (')[0]}${draw ? ' — Kurs ' + draw.value + ' unter dem 52-Wochen-Hoch' : ''}.`;
  let h = crumb([
    { href: '#themen', label: 'Themen & Ideen' },
    { href: ideaHref(theme.id), label: theme.name.split(' (')[0] },
    { label: idea.kurzname || idea.name },
  ]);
  h += `<div class="steck-head"><h1>${esc(idea.name)}</h1>${starBtn(key, watched, idea.kurzname)}</div>`;
  h += `<section class="lead card">${ampelDot(idea.category === 'Wette' ? 'gelb' : 'gruen')}<div><p class="lead-s">${esc(lead)}</p><p class="muted">${esc([idea.ticker, idea.isin, idea.exchange, idea.currency].filter(Boolean).join(' · '))}${idea.topPick ? ' · Top-Idee dieser Recherche' : ''}</p></div></section>`;
  h += `<section class="card steck">
    <div class="itags">${idea.topPick ? '<span class="tag accent">Top-Idee</span>' : ''}<span class="tag ${idea.category === 'Wette' ? 'gelb' : 'gruen'}">${esc(idea.category || '–')}</span></div>
    <h2>These</h2><p>${esc(idea.thesis || '–')}</p>
    <h2>Gegenthese</h2><p>${esc(idea.counterThesis || '–')}</p>
    <h2>Ausstiegskriterium</h2><p>${esc(idea.exitCriterion || '–')}</p>
    <h2>Handelbarkeit</h2><p>${esc(idea.tradability || '–')}</p>
    <h2>Vergleichsindex</h2><p>${esc(idea.benchmarkEtf || theme.benchmarkEtf?.name || '–')}</p>
    ${metricsTable(idea.metrics || [])}
  </section>`;
  if (helus && /HELP|Helus/i.test(idea.ticker + idea.name)) {
    h += `<section class="card"><h2>Was ist Helus Pharma?</h2><p>${esc(helus.summary || '')}</p>${helus.leadProgram ? `<p><b>Leitprogramm.</b> ${esc(helus.leadProgram)}</p>` : ''}
      ${helus.sources?.length ? `<ul class="notes">${helus.sources.map(s => `<li>${esc(s.source || '')}${s.date ? ' · ' + esc(s.date) : ''}${s.url ? ` — <a href="${esc(s.url)}" target="_blank" rel="noopener">Quelle</a>` : ''}</li>`).join('')}</ul>` : ''}</section>`;
  }
  h += fachBox(`<p class="muted small">${idea.isinCheck ? 'ISIN: ' + esc(idea.isinCheck) + '. ' : ''}${idea.yahooTicker ? 'Yahoo-Ticker: ' + esc(idea.yahooTicker) + '. ' : ''}Kennzahlen aus Yahoo Finance (inoffizielle Schnittstelle, Schlusskurse 04.12.2026, abgerufen 06.12.2026), sofern nicht anders angegeben. Nicht gegen Geschäftsberichte geprüft. ${esc(data?.disclaimer || '')}</p>`, 'Quelle und Prüfung der Kennzahlen');
  return h;
}

function metricsTable(metrics) {
  if (!metrics.length) return '<p class="muted">Keine Kennzahlen hinterlegt.</p>';
  return `<h2>Kennzahlen</h2><div class="tablewrap"><table class="kennz"><thead><tr><th>Kennzahl</th><th>Wert</th><th>Quelle</th><th>Datum</th></tr></thead><tbody>${metrics.map(m => `<tr class="${m.ungeprueft ? 'ungeprueft' : ''}"><td>${esc(m.name || '')}${m.ungeprueft ? ' <span class="tag gelb">ungeprüft</span>' : ''}</td><td>${esc(m.value || '–')}</td><td class="small">${esc(m.source || '–')}</td><td class="nowrap">${esc(fmtCHDate(m.date) || '–')}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted small">Zeilen mit der Markierung «ungeprüft» haben keine prüfbare Quelle oder sind ausdrücklich als Einschätzung ausgewiesen.</p>`;
}
function fmtCHDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}
function crumb(items) {
  return `<nav class="crumb" aria-label="Pfad">${items.map((it, i) => i < items.length - 1 ? `<a href="${it.href}">${esc(it.label)}</a><span aria-hidden="true"> / </span>` : `<span>${esc(it.label)}</span>`).join('')}</nav>`;
}
function fachBox(inner, title = 'Fachansicht') {
  return `<details class="fach"><summary>${esc(title)}<span class="hint">Kennzahlen und Berechnungsweg</span></summary><div class="fach-body">${inner}</div></details>`;
}
function ampelDot(l) { return `<span class="ampel ${l} big" role="img" aria-label="Ampel"></span>`; }
