// Navigation v13: vier Bereiche (Heute, Mein Depot, Ideen, Verstehen), Zahnrad für Einstellungen
// und geführte Abläufe (Kauf erfassen, Monat abschliessen, Mix neu rechnen).
// Reine Funktionen, damit Routen und Weiterleitungen im Node-Test prüfbar sind.

export const AREAS = [
  { id: 'heute', label: 'Heute' },
  { id: 'depot', label: 'Mein Depot' },
  { id: 'ideen', label: 'Ideen' },
  { id: 'verstehen', label: 'Verstehen' },
];

// Verstehen-Unterseiten (neuer Slug -> Tab-ID im Analyse-Modul; null = eigene Seite)
export const VERSTEHEN = [
  { slug: 'lage', au: null, label: 'Lage' },
  { slug: 'risiko', au: 'risiko', label: 'Risiko' },
  { slug: 'ziel', au: 'ziel', label: 'Ziel' },
  { slug: 'durchblick', au: 'blick', label: 'Was steckt drin' },
  { slug: 'rueckblick', au: 'performance', label: 'Rückblick' },
  { slug: 'journal', au: 'journal', label: 'Journal' },
  { slug: 'steuern', au: 'kosten', label: 'Kosten & Steuern' },
  { slug: 'brief', au: 'bericht', label: 'Monatsbrief' },
];
export const DEPOT = [
  { slug: '', label: 'Überblick' },
  { slug: 'ausgleich', label: 'Ausgleich' },
  { slug: 'aufbau', label: 'Aufbau' },
  { slug: 'positionen', label: 'Positionen' },
  { slug: 'analyse', label: 'Analyse' },
];
export const IDEEN = [
  { slug: '', label: 'Themen' },
  { slug: 'entdecken', label: 'Entdecken' },
  { slug: 'merkliste', label: 'Merkliste' },
];

// Alte Analyse-Tabs und Aliase -> neuer Verstehen-Slug
const ANALYSE_TO = {
  '': '', uebersicht: '', ziel: 'ziel', mc: 'ziel', blick: 'durchblick', durchblick: 'durchblick',
  performance: 'rueckblick', scoreboard: 'rueckblick', risiko: 'risiko', kosten: 'steuern', steuer: 'steuern',
  journal: 'journal', thesen: 'journal', alarme: 'journal', bericht: 'brief', brief: 'brief',
};

function splitHash(hash) {
  let raw = String(hash || '').replace(/^#/, '');
  try { raw = decodeURIComponent(raw); } catch { /* roh lassen */ }
  return raw.split('/').filter(Boolean);
}
const enc = s => encodeURIComponent(s);
const join = parts => '#' + parts.filter(x => x !== undefined && x !== null && x !== '').map(enc).join('/');

// Gibt für eine alte Adresse (v12 und früher) die neue zurück, sonst null.
export function legacyRedirect(hash) {
  const p = splitHash(hash);
  const v = p[0] || '';
  switch (v) {
    case '': return '#heute';
    case 'start': return '#heute';
    case 'aufbau': return '#depot/aufbau';
    case 'portfolio': return '#depot/positionen';
    case 'rebalancing': return '#depot/ausgleich';
    case 'themen': return join(['ideen', p[1], p[2]]);
    case 'entdecken': return join(['ideen', 'entdecken', p[1], p[2]]);
    case 'lage': return '#verstehen/lage';
    case 'journal': return '#verstehen/journal';
    case 'analyse': {
      const to = ANALYSE_TO[(p[1] || '').toLowerCase()];
      return to ? '#verstehen/' + to : '#verstehen';
    }
    case 'genius': {
      if (p[1] === 'fragen') return join(['mix', 'fragen', p[2] || '1']);
      if (p[1] === 'mix') return '#mix/2';
      return '#mix';
    }
    case 'settings': return '#einstellungen';
    default: return null;
  }
}

// Zerlegt eine neue Adresse. «legacy» beschreibt, welcher bestehende Renderer gebraucht wird.
export function parseRoute(hash) {
  const p = splitHash(hash);
  const area = p[0] || 'heute';
  const r = { area, sub: p[1] || '', rest: p.slice(2), parts: p, nav: area, key: area, legacy: null };
  switch (area) {
    case 'heute':
      r.key = r.sub === 'these' ? 'heute/these' : 'heute';
      break;
    case 'depot': {
      const sub = DEPOT.some(d => d.slug === r.sub) ? r.sub : '';
      r.sub = sub; r.key = 'depot' + (sub ? '/' + sub : '');
      r.legacy = { view: { '': null, ausgleich: 'rebalancing', aufbau: 'aufbau', positionen: 'portfolio', analyse: null }[sub] };
      break;
    }
    case 'ideen':
      if (r.sub === 'entdecken') { r.key = 'ideen/entdecken'; r.legacy = { view: 'entdecken', themeId: p[2], ideaId: p[3] }; }
      else if (r.sub === 'merkliste') { r.key = 'ideen/merkliste'; }
      else { r.key = r.sub ? (p[2] ? 'ideen/idee' : 'ideen/thema') : 'ideen'; r.legacy = { view: 'themen', themeId: p[1], ideaId: p[2] }; }
      break;
    case 'verstehen': {
      const v = VERSTEHEN.find(x => x.slug === r.sub);
      if (!v) { r.sub = ''; r.key = 'verstehen'; break; }
      r.key = 'verstehen/' + v.slug;
      r.legacy = v.au ? { view: 'analyse', themeId: v.au } : { view: 'lage' };
      break;
    }
    case 'kauf': r.nav = 'ideen'; r.key = 'kauf'; r.step = r.sub; break;
    case 'monat': r.nav = 'depot'; r.key = 'monat'; r.step = r.sub || '1'; break;
    case 'mix':
      r.nav = 'verstehen'; r.key = 'mix';
      if (r.sub === 'fragen') { r.step = 'fragen'; r.legacy = { view: 'genius', themeId: 'fragen', ideaId: p[2] || '1' }; }
      else { r.step = r.sub || ''; if (r.sub === '2') r.legacy = { view: 'genius', themeId: 'mix' }; }
      break;
    case 'einstellungen': r.nav = null; r.key = 'einstellungen'; break;
    default:
      r.area = 'heute'; r.nav = 'heute'; r.key = 'heute'; r.unknown = true;
  }
  return r;
}

// Schreibt alte Links in HTML-Fragmenten (aus bestehenden Modulen) auf die neuen Adressen um.
export function rewriteLinks(html) {
  return String(html).replace(/href="(#[^"]*)"/g, (m, h) => {
    if (h === '#' || h === '') return m;
    const to = legacyRedirect(h);
    return to ? `href="${to}"` : m;
  });
}

// Pro Bildschirm eigener Fachansicht-Schalter
export const FACH_KEY = 'anlage-app-fach';
export function readFach(storage) {
  try { const o = JSON.parse(storage.getItem(FACH_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export function setFach(storage, key, on) {
  const o = readFach(storage);
  if (on) o[key] = true; else delete o[key];
  storage.setItem(FACH_KEY, JSON.stringify(o));
  return o;
}
