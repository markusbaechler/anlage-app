// Portfolio Genius: Präferenzen, Lagebild-Tilts, ETF-Mapping. Rein deterministisch, ohne DOM.
import { fmtCHF, fmtPct, fmtNum } from './calc.js';

export const VIEW_PP = { unter: -3, neutral: 0, ueber: 3, kein: 0, acwi: 0 };
export const TAKTIK_FAKTOR = { keine: 0, leicht: 0.5, kraeftig: 1 };
export const MIN_LINE = 3; // Prozent: darunter keine eigene Linie
export const TILT_CAP = 5;

export const DEFAULT_PREFS = {
  horizont: '10-20',
  risiko: 'hoch',
  chAnteil: 20,
  waehrung: 'offen',
  regionen: { usa: 'neutral', europa: 'unter', japan: 'ueber', em: 'kein' },
  esg: 'egal',
  ertrag: 'thesaurierend',
  einfachheit: '4-6',
  rhythmus: 'monatlich',
  taktik: 'leicht',
  obligationen: false,
};

export function normalizePrefs(p = {}) {
  const d = DEFAULT_PREFS;
  const r = { ...d.regionen, ...(p.regionen || {}) };
  const ch = Math.max(0, Math.min(40, Number(p.chAnteil ?? d.chAnteil)));
  return {
    horizont: p.horizont || d.horizont,
    risiko: p.risiko || d.risiko,
    chAnteil: ch,
    waehrung: p.waehrung || d.waehrung,
    regionen: {
      usa: r.usa || 'neutral',
      europa: r.europa || 'neutral',
      japan: r.japan || 'neutral',
      em: r.em || 'kein',
    },
    esg: p.esg || d.esg,
    ertrag: p.ertrag || d.ertrag,
    einfachheit: p.einfachheit || d.einfachheit,
    rhythmus: p.rhythmus || d.rhythmus,
    taktik: p.taktik || d.taktik,
    obligationen: !!p.obligationen,
  };
}

export function normalizeLagebild(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Keine gültige Lagebild-Datei.');
  if (!Array.isArray(obj.tilts)) throw new Error('Feld «tilts» muss eine Liste sein.');
  return obj;
}

export function worldBlocks(lage) {
  const g = (lage && lage.indexGewichte && lage.indexGewichte.gewichte) || {
    usa: 72.85, japan: 5.67, uk: 3.52, kanada: 3.42, schweiz: 2.37, other: 12.17,
  };
  const europaRest = round1((g.uk || 0) + (g.kanada || 0) + (g.other || 0));
  return {
    usa: g.usa, japan: g.japan, schweiz: g.schweiz, europaRest,
    quelle: lage?.indexGewichte?.quelle || '',
    stand: lage?.indexGewichte?.stand || '',
  };
}

/** Neutral: Heimmarkt-Quote fix, Rest proportional zur Marktkapitalisierung ex Schweiz (MSCI World). EM startet bei 0 (World enthält keine EM). */
export function neutralWeights(prefs, lage) {
  const p = normalizePrefs(prefs);
  const b = worldBlocks(lage);
  const ch = p.chAnteil;
  const rest = 100 - ch;
  const exCh = b.usa + b.japan + b.europaRest; // World ohne Schweiz
  const w = {
    schweiz: ch,
    usa: rest * b.usa / exCh,
    japan: rest * b.japan / exCh,
    europaRest: rest * b.europaRest / exCh,
    em: 0,
    qualitaet: 0,
    obligationen: 0,
  };
  return roundMap(w);
}

export function applyPreferences(weights, prefs) {
  const p = normalizePrefs(prefs);
  const steps = [];
  const w = { ...weights };
  const add = (key, pp, why) => {
    if (!pp) return;
    w[key] = (w[key] || 0) + pp;
    steps.push({ typ: 'praeferenz', block: key, pp, text: why });
  };
  add('usa', VIEW_PP[p.regionen.usa] || 0, `Regionale Sicht USA: ${labelView(p.regionen.usa)} (${signed(VIEW_PP[p.regionen.usa] || 0)} Prozentpunkte).`);
  add('europaRest', VIEW_PP[p.regionen.europa] || 0, `Regionale Sicht Europa: ${labelView(p.regionen.europa)} (${signed(VIEW_PP[p.regionen.europa] || 0)} Prozentpunkte, angewendet auf den Block «Europa und übrige Industrieländer»).`);
  add('japan', VIEW_PP[p.regionen.japan] || 0, `Regionale Sicht Japan: ${labelView(p.regionen.japan)} (${signed(VIEW_PP[p.regionen.japan] || 0)} Prozentpunkte).`);
  if (p.regionen.em === 'acwi') {
    // typischer EM-Anteil im ACWI ~10 % der Welt, hier als 8 % des Aktien-Mix nach CH-Abzug angenähert und ausdrücklich als Schätzung markiert
    const em = Math.min(12, (100 - p.chAnteil) * 0.10);
    const scale = (100 - p.chAnteil - em) / (100 - p.chAnteil);
    w.usa *= scale; w.japan *= scale; w.europaRest *= scale;
    w.em = em;
    steps.push({ typ: 'praeferenz', block: 'em', pp: em, text: `Schwellenländer «wie ACWI»: rund 10 % des Nicht-Schweiz-Teils (${fmtNum(em, 1)} %). Die 10 % sind eine typische Grössenordnung, kein offizielles MSCI-ACWI-Gewicht dieses Stichtags.` });
  } else if (p.regionen.em === 'ueber') {
    add('em', 5, 'Schwellenländer übergewichten: +5 Prozentpunkte, finanziert aus den übrigen Aktienblöcken nach dem Normieren.');
  } else if (p.regionen.em === 'unter') {
    add('em', -2, 'Schwellenländer untergewichten.');
  }
  // CH bleibt fix
  const ch = w.schweiz;
  const equityKeys = ['usa', 'japan', 'europaRest', 'em'];
  floorAndRenorm(w, equityKeys, 100 - ch - (w.obligationen || 0) - (w.qualitaet || 0));
  w.schweiz = ch;
  return { weights: roundMap(w), steps };
}

export function applyTilts(weights, prefs, lage) {
  const p = normalizePrefs(prefs);
  const faktor = TAKTIK_FAKTOR[p.taktik] ?? 0;
  const steps = [];
  const w = { ...weights };
  if (!faktor) {
    steps.push({ typ: 'tilt', text: 'Taktik-Lust «keine»: das Lagebild verschiebt die Gewichte nicht. Es bleibt als Kontext sichtbar.' });
    return { weights: roundMap(w), steps, faktor };
  }
  const tilts = (lage && lage.tilts) || [];
  for (const t of tilts) {
    const raw = Number(t.pp) || 0;
    const pp = Math.max(-TILT_CAP, Math.min(TILT_CAP, raw)) * faktor;
    if (!pp || !t.block) continue;
    if (t.block === 'qualitaet') {
      w.qualitaet = (w.qualitaet || 0) + pp;
    } else {
      w[t.block] = (w[t.block] || 0) + pp;
    }
    steps.push({ typ: 'tilt', block: t.block, pp, raw, faktor, text: `Lagebild ${t.block}: ${signed(raw)} Pp, skaliert mit Faktor ${faktor} → ${signed(pp)} Pp. ${t.grund || ''}` });
  }
  // Qualität kommt aus den Aktienblöcken, CH bleibt in der Bandbreite
  const ch = clamp(w.schweiz, 0, 40);
  const bond = w.obligationen || 0;
  const qual = Math.max(0, w.qualitaet || 0);
  const equityKeys = ['usa', 'japan', 'europaRest', 'em'];
  floorAndRenorm(w, equityKeys, 100 - ch - bond - qual);
  w.schweiz = ch;
  w.qualitaet = qual;
  w.obligationen = bond;
  return { weights: roundMap(w), steps, faktor };
}

export function applyBondsAndRisk(weights, prefs) {
  const p = normalizePrefs(prefs);
  const w = { ...weights };
  const steps = [];
  if (p.obligationen) {
    const share = p.risiko === 'hoch' ? 10 : p.risiko === 'vorsichtig' ? 25 : 15;
    const keys = ['usa', 'japan', 'europaRest', 'em', 'qualitaet'];
    const eq = keys.reduce((s, k) => s + (w[k] || 0), 0);
    if (eq > 0) {
      const scale = (eq - share) / eq;
      for (const k of keys) w[k] = (w[k] || 0) * scale;
    }
    w.obligationen = share;
    steps.push({ typ: 'bond', text: `Obligationen-Schalter an, Risikoprofil «${p.risiko}»: ${share} % in CHF-Bundesanleihen (3–7 Jahre), finanziert aus den Aktienblöcken (ohne die Schweiz-Quote). Das Konzept selbst kennt keine Obligationen – der Schalter ist optional.` });
  } else {
    w.obligationen = 0;
  }
  if (p.risiko === 'vorsichtig' && (w.qualitaet || 0) < 5 && !p.obligationen) {
    // defensive nuance: small quality tilt already may exist; no forced min-vol for high risk
  }
  w.schweiz = clamp(w.schweiz, 0, 40);
  return { weights: roundMap(w), steps };
}

export function pickEtf(universum, baustein, prefs, opts = {}) {
  const p = normalizePrefs(prefs);
  const list = (universum || []).filter(e => e.baustein === baustein && e.kriterienOk !== false && e.aktiv !== false && (e.six || []).length);
  if (!list.length) return null;
  const wantAcc = p.ertrag === 'thesaurierend';
  const wantDis = p.ertrag === 'ausschüttend';
  const wantHedge = p.waehrung === 'hedge' || (p.waehrung === 'teil' && opts.hedgeSlice);
  const scored = list.map(e => {
    let s = 0;
    if (wantHedge && e.waehrungsgesichert) s += 50;
    if (!wantHedge && !e.waehrungsgesichert) s += 40;
    if (wantAcc && e.ertrag === 'thesaurierend') s += 15;
    if (wantDis && e.ertrag === 'ausschüttend') s += 15;
    if (!wantAcc && !wantDis) s += 5;
    if (e.sixCcy === 'CHF') s += 12;
    if ((e.domizil || '').toLowerCase() === 'irland' || (e.domizil || '').toLowerCase() === 'schweiz') s += 8;
    if (e.groesseUnter1Mrd) s -= 20;
    if (e.ter != null) s -= e.ter * 40; // 0.03 beats 0.07 beats 0.20
    if ((e.groesseChfMio || 0) >= 1000) s += Math.min(10, Math.log10(e.groesseChfMio) * 2);
    if (p.esg === 'nur' && !/ESG|SRI|Socially/i.test(e.name + (e.index || ''))) s -= 80;
    if (p.esg === 'bevorzugt' && /ESG|SRI|Socially/i.test(e.name + (e.index || ''))) s += 8;
    // overlap penalty handled by picker, not here
    return { e, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].e;
}

export function mapToEtfs(weights, universum, prefs) {
  const p = normalizePrefs(prefs);
  const maxN = p.einfachheit === '2-3' ? 3 : p.einfachheit === '6-8' ? 8 : 6;
  const steps = [];
  const lines = [];
  const add = (block, wgt, baustein, note) => {
    if (wgt < MIN_LINE - 1e-9) {
      steps.push({ typ: 'map', text: `Block ${block} mit ${fmtNum(wgt, 1)} % liegt unter der Schwelle von ${MIN_LINE} % und erhält keine eigene Linie.` });
      return null;
    }
    const etf = pickEtf(universum, baustein, prefs);
    if (!etf) {
      steps.push({ typ: 'map', text: `Kein passender ETF im Universum für ${block}.` });
      return null;
    }
    lines.push({ block, weight: wgt, etf, note });
    return etf;
  };

  if (p.einfachheit === '2-3') {
    // World + CH, plus Japan if overweight enough, EM skipped unless large
    const ch = weights.schweiz || 0;
    const jp = weights.japan || 0;
    const em = weights.em || 0;
    // World covers usa+europaRest+japan(+em if no line)
    let worldW = 100 - ch;
    if (jp >= MIN_LINE && (VIEW_PP[p.regionen.japan] || 0) > 0) {
      // Satellite Japan: world is reduced by japan weight (avoid overlap)
      worldW -= jp;
      add('japan', jp, 'japan', 'Satelliten-Linie, weil Japan übergewichtet ist. Der Welt-ETF enthält selbst schon Japan – die Überlappung wird in der Fachansicht ausgewiesen und das Welt-Gewicht um den Japan-Anteil gekürzt.');
    }
    if (em >= 6 && lines.length + 2 < maxN) { // +2 for world+ch
      worldW -= em;
      add('em', em, 'em');
    }
    const worldBaustein = (p.regionen.em === 'acwi' && em < 6) ? 'welt-acwi' : 'welt';
    add('welt', worldW, worldBaustein, worldBaustein === 'welt-acwi' ? 'FTSE All-World bzw. ACWI inkl. Schwellenländer.' : 'MSCI World (Industrieländer).');
    add('schweiz', ch, 'schweiz');
    if ((weights.obligationen || 0) >= MIN_LINE) add('obligationen', weights.obligationen, 'obligationen');
    steps.push({ typ: 'map', text: 'Einfacher Mix: möglichst Welt plus Schweiz, höchstens ein Satellit für die stärkste Abweichung (hier typischerweise Japan). Eine Untergewichtung Europas ist in einem Welt-ETF nur unvollständig abbildbar.' });
  } else {
    add('schweiz', weights.schweiz || 0, 'schweiz');
    add('usa', weights.usa || 0, 'usa');
    add('japan', weights.japan || 0, 'japan');
    add('europaRest', weights.europaRest || 0, 'europa', 'Annäherung: ein MSCI-Europe-ETF steht für den Block «Europa und übrige Industrieländer». Er enthält selbst etwas Schweiz (leichte Überlappung mit dem SPI) und enthält nicht Kanada/Pazifik.');
    add('em', weights.em || 0, 'em');
    if ((weights.qualitaet || 0) >= MIN_LINE && p.einfachheit === '6-8') {
      add('qualitaet', weights.qualitaet, 'qualitaet', 'Qualitätsfaktor als Satellit. Überschneidung mit US/Welt-Aktien ist bewusst, das Gewicht bleibt klein.');
    } else if ((weights.qualitaet || 0) >= MIN_LINE) {
      steps.push({ typ: 'map', text: `Qualität (${fmtNum(weights.qualitaet, 1)} %) wird bei 4–6 ETFs nicht als eigene Linie geführt und dem US- bzw. restlichen Aktienblock belassen.` });
    }
    if ((weights.obligationen || 0) >= MIN_LINE) add('obligationen', weights.obligationen, 'obligationen');
  }

  // If too many, drop smallest non-CH, non-world
  while (lines.length > maxN) {
    const cand = lines.filter(l => l.block !== 'schweiz' && l.block !== 'welt');
    if (!cand.length) break;
    cand.sort((a, b) => a.weight - b.weight);
    const drop = cand[0];
    steps.push({ typ: 'map', text: `${drop.etf.name} (${fmtNum(drop.weight, 1)} %) entfällt, weil die gewählte ETF-Zahl ${maxN} ist.` });
    const i = lines.indexOf(drop);
    lines.splice(i, 1);
  }
  // renormalize weights to 100
  const sum = lines.reduce((s, l) => s + l.weight, 0) || 1;
  for (const l of lines) l.weight = l.weight / sum * 100;
  // round to 0.5, fix remainder on largest
  for (const l of lines) l.weight = Math.round(l.weight * 2) / 2;
  let drift = 100 - lines.reduce((s, l) => s + l.weight, 0);
  if (lines.length && Math.abs(drift) >= 0.25) {
    const largest = lines.slice().sort((a, b) => b.weight - a.weight)[0];
    largest.weight = round1(largest.weight + drift);
  }
  return { lines, steps };
}

export function composeMix(prefs, lage, universum, opts = {}) {
  const p = normalizePrefs(prefs);
  const steps = [];
  const n0 = neutralWeights(p, lage);
  steps.push({ typ: 'neutral', weights: { ...n0 }, text: `Neutral: Marktkapitalisierung MSCI World (Stand ${lage?.indexGewichte?.stand || '—'}). Schweiz-Anteil auf ${p.chAnteil} % gesetzt (Konzept-Richtwert 20 %, Band 0–40). Der Rest folgt den offiziellen Welt-Gewichten ohne Schweiz.` });
  const a = applyPreferences(n0, p);
  steps.push(...a.steps);
  const b = applyTilts(a.weights, p, lage);
  steps.push(...b.steps);
  const c = applyBondsAndRisk(b.weights, p);
  steps.push(...c.steps);
  const mapped = mapToEtfs(c.weights, universum, p);
  steps.push(...mapped.steps);
  const lines = mapped.lines;
  const wTer = weightedTerPct(lines);
  const region = regionBreakdown(lines, p);
  const capital = Number(opts.capital) || 0;
  const basisShare = Number(opts.basisShare) || 50;
  const basisChf = capital * basisShare / 100;
  for (const l of lines) l.chf = basisChf ? Math.round(basisChf * l.weight / 100) : null;
  return {
    prefs: p,
    weights: c.weights,
    lines,
    steps,
    weightedTer: wTer,
    region,
    basisShare,
    capital,
    basisChf,
    stand: lage?.stand,
    disclaimer: 'Keine Anlageberatung. Der Mix ist ein transparenter Vorschlag, kein Kaufauftrag. Handel immer von Hand bei Saxo, Verfügbarkeit zuvor in der Saxo-Suche prüfen.',
  };
}

export function weightedTer(lines) {
  const s = lines.reduce((a, l) => a + l.weight * (l.etf.ter || 0), 0);
  return Math.round(s * 100) / 10000 * 100; // wait, ter is already in percent (0.06 = 0.06%)
}

// Fix weightedTer: ter stored as 0.06 meaning 0.06% p.a. Weighted TER = sum(weight/100 * ter)
export function weightedTerPct(lines) {
  return lines.reduce((a, l) => a + (l.weight / 100) * (Number(l.etf.ter) || 0), 0);
}

function regionBreakdown(lines, prefs) {
  // approximate from blocks
  const out = { usa: 0, europa: 0, japan: 0, schweiz: 0, em: 0, other: 0, chfAnteil: 0 };
  for (const l of lines) {
    const w = l.weight;
    if (l.block === 'usa') out.usa += w;
    else if (l.block === 'japan') out.japan += w;
    else if (l.block === 'schweiz') out.schweiz += w;
    else if (l.block === 'europaRest') out.europa += w;
    else if (l.block === 'em') out.em += w;
    else if (l.block === 'welt' || l.block === 'welt-acwi' || l.etf.baustein === 'welt' || l.etf.baustein === 'welt-acwi') {
      // decompose world using market cap of leftover
      out.usa += w * 0.7285;
      out.japan += w * 0.0567;
      out.europa += w * 0.1911;
      out.schweiz += w * 0.0237;
    } else if (l.block === 'qualitaet') {
      out.usa += w * 0.7; out.europa += w * 0.2; out.japan += w * 0.1;
    } else if (l.block === 'obligationen') {
      out.chfAnteil += w;
    } else out.other += w;
    if (l.etf.sixCcy === 'CHF' || l.etf.waehrungsgesichert) out.chfAnteil += w * (l.block === 'obligationen' ? 0 : 1);
  }
  out.handelsWaehrungHinweis = 'chfAnteil misst das Gewicht der in CHF gehandelten bzw. CHF-gesicherten Linien, nicht die Währung der Unternehmen.';
  return roundMap(out);
}

export function baselineWorld(universum, prefs, capital, basisShare) {
  const etf = pickEtf(universum, 'welt', { ...normalizePrefs(prefs), waehrung: 'offen' }) || pickEtf(universum, 'welt-acwi', prefs);
  const ch = pickEtf(universum, 'schweiz', prefs);
  const p = normalizePrefs(prefs);
  const lines = [];
  if (etf) lines.push({ block: 'welt', weight: 100 - p.chAnteil, etf, chf: null });
  if (ch) lines.push({ block: 'schweiz', weight: p.chAnteil, etf: ch, chf: null });
  const basisChf = (capital || 0) * (basisShare || 50) / 100;
  for (const l of lines) l.chf = basisChf ? Math.round(basisChf * l.weight / 100) : null;
  return { lines, weightedTer: weightedTerPct(lines), label: 'Einfacher Welt-plus-Schweiz-Mix ohne Lagebild und ohne regionale Sichten (nur Heimmarkt-Quote).' };
}

export function toBasisMix(result) {
  return (result.lines || []).filter(l => l.etf && l.block !== 'gold').map(l => ({
    key: l.etf.id,
    weight: l.weight / 100,
    isin: l.etf.isin,
    name: l.etf.name,
    ticker: l.etf.ticker,
    whg: l.etf.sixCcy,
    ter: l.etf.ter,
    schweiz: l.block === 'schweiz' || l.etf.baustein === 'schweiz',
  }));
}

export function asAppEtf(e) {
  return {
    key: e.id,
    rolle: e.baustein === 'gold' ? 'gold' : (e.baustein === 'obligationen' ? 'bond' : 'basis'),
    name: e.name, isin: e.isin, ticker: e.ticker, whg: e.sixCcy,
    ter: e.ter, groesse: e.groesseChfMio, quelle: e.quelle,
    verifiziert: !!e.verifiziert, kriterienOk: !!e.kriterienOk, aktiv: true,
    schweiz: (e.baustein || '').startsWith('schweiz'),
    hinweis: e.hinweis || '',
    saxo: e.saxo,
  };
}

export const QUESTIONS = [
  { id: 'horizont', titel: 'Wie lange darf das Geld arbeiten?', text: 'Je länger der Horizont, desto eher verkraftet der Mix Schwankungen – und desto weniger brauchst du Obligationen im Kern.', options: [
    { value: 'bis5', label: 'Bis 5 Jahre', teaser: 'Eher behutsam' },
    { value: '10-20', label: '10 bis 20 Jahre', teaser: 'Der lange Atem' },
    { value: '20plus', label: 'Mehr als 20 Jahre', teaser: 'Generationenblick' },
  ]},
  { id: 'risiko', titel: 'Wie viel Schwankung hältst du aus?', text: 'Stell dir vor, der Aktienanteil fällt in einem schlechten Jahr um einen Viertel. Was tätest du?', options: [
    { value: 'vorsichtig', label: 'Das wäre unangenehm', teaser: 'Ich würde eher reduzieren oder innehalten.' },
    { value: 'ausgewogen', label: 'Unruhig, aber ich bleibe', teaser: 'Ich halte durch, kaufe aber nicht extra nach.' },
    { value: 'hoch', label: 'Ich würde nachkaufen', teaser: 'Ein Rückgang von 25 % wäre eine Gelegenheit.' },
  ]},
  { id: 'chAnteil', titel: 'Wie stark soll die Schweiz gewichtet sein?', text: 'Im Konzept liegt der Richtwert bei 20 % der Aktien, taktisch bis 40 %. Der Heimmarkt ist vertraut, aber eng.', options: [
    { value: 10, label: '10 %', teaser: 'Nur eine Prise Heimat' },
    { value: 20, label: '20 %', teaser: 'Der Richtwert' },
    { value: 30, label: '30 %', teaser: 'Deutlich mehr Schweiz' },
    { value: 40, label: '40 %', teaser: 'Die obere Bandgrenze' },
  ]},
  { id: 'waehrung', titel: 'Wie gehst du mit dem Währungsrisiko um?', text: 'Viele Welt-ETFs lauten auf Dollar oder Euro. Es gibt CHF-gesicherte Linien – etwas teurer, ruhiger gegenüber dem Franken.', options: [
    { value: 'offen', label: 'Ungesichert', teaser: 'Günstiger, Währungsschwankung gehört dazu.' },
    { value: 'teil', label: 'Teils sichern', teaser: 'Wo eine günstige CHF-Linie existiert, darf sie mitspielen.' },
    { value: 'hedge', label: 'Weitgehend in CHF', teaser: 'Bevorzugt währungsgesicherte Anteilsklassen.' },
  ]},
  { id: 'regionen', titel: 'Hast du eine Meinung zu den Regionen?', text: 'Neutral heisst: wie die Marktkapitalisierung. Abweichungen bleiben bewusst klein. Deine bekannten Sichten sind vorausgefüllt: Europa eher unter, Japan eher über.', kind: 'regions', options: [
    { key: 'usa', label: 'USA' },
    { key: 'europa', label: 'Europa' },
    { key: 'japan', label: 'Japan' },
    { key: 'em', label: 'Schwellenländer', values: [
      { value: 'kein', label: 'Kein Extra (World)' },
      { value: 'acwi', label: 'Wie ACWI' },
      { value: 'unter', label: 'Unter' },
      { value: 'ueber', label: 'Über' },
    ]},
  ]},
  { id: 'esg', titel: 'Soll Nachhaltigkeit den Mix filtern?', text: 'ESG-Linien gibt es, oft etwas teurer oder kleiner. Der Genius bevorzugt sie nur, wenn sie die übrigen Kriterien erfüllen.', options: [
    { value: 'egal', label: 'Kein Filter', teaser: 'Nur Kosten, Liquidität, Streuung.' },
    { value: 'bevorzugt', label: 'Bevorzugen, wo gleichwertig', teaser: 'Wenn zwei ETFs gleich gut sind, gewinnt die nachhaltigere Linie.' },
    { value: 'nur', label: 'Nur ESG', teaser: 'Engt die Auswahl stark ein – und kann die Kosten erhöhen.' },
  ]},
  { id: 'ertrag', titel: 'Sollen die ETFs ausschütten oder thesaurieren?', text: 'Thesaurierend legt Dividenden still im Fonds an. Ausschüttend überweist sie aufs Konto. In der Schweiz sind beide Wege steuerlich relevant – die Wahl ist vor allem Komfort.', options: [
    { value: 'thesaurierend', label: 'Thesaurierend', teaser: 'Alles bleibt investiert.' },
    { value: 'ausschüttend', label: 'Ausschüttend', teaser: 'Dividenden fliessen aufs Konto.' },
    { value: 'egal', label: 'Egal, die bessere Linie zählt', teaser: 'Kosten und Liquidität zuerst.' },
  ]},
  { id: 'einfachheit', titel: 'Wie schlank soll der Mix sein?', text: 'Wenige ETFs sind leichter zu pflegen. Mehr Linien bilden regionale Sichten genauer ab, kosten aber Aufmerksamkeit.', options: [
    { value: '2-3', label: '2 bis 3 ETFs', teaser: 'Welt plus Schweiz, höchstens ein Satellit.' },
    { value: '4-6', label: '4 bis 6 ETFs', teaser: 'Regionen klar getrennt, noch übersichtlich.' },
    { value: '6-8', label: '6 bis 8 ETFs', teaser: 'Feiner, mit Platz für einen Faktor.' },
  ]},
  { id: 'rhythmus', titel: 'Wie regelmässig zahlst du ein?', text: 'Das ändert den Mix nicht, hilft aber dem Aufbauplan: derselbe Rhythmus wie bei den Tranchen.', options: [
    { value: 'monatlich', label: 'Monatlich', teaser: 'Der Standard im Aufbauplan.' },
    { value: 'quartalsweise', label: 'Quartalsweise', teaser: 'Vier Mal im Jahr.' },
    { value: 'unregelmaessig', label: 'Unregelmässig', teaser: 'Wenn Kapital da ist.' },
  ]},
  { id: 'taktik', titel: 'Wie stark darf das Lagebild den Mix verschieben?', text: 'Das Lagebild übersetzt Bewertungen, Zinsen und Geopolitik in kleine, begrenzte Abweichungen. Du entscheidest, wie viel davon in den Mix darf. Kauf und Verkauf bleiben immer bei dir – und bei Saxo.', options: [
    { value: 'keine', label: 'Nur meine Präferenzen', teaser: 'Das Lagebild bleibt zum Lesen, ohne Gewicht.' },
    { value: 'leicht', label: 'Leicht folgen', teaser: 'Halbe Kraft, typisch für Buy-and-hold mit einem wachen Auge.' },
    { value: 'kraeftig', label: 'Kräftig folgen', teaser: 'Volle, aber immer begrenzte Tilts (höchstens 5 Prozentpunkte).' },
  ]},
];

export function labelView(v) {
  return { unter: 'untergewichten', neutral: 'neutral', ueber: 'übergewichten', kein: 'kein Extra', acwi: 'wie ACWI' }[v] || v;
}
function signed(n) { return (n > 0 ? '+' : '') + fmtNum(n, 1); }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function round1(x) { return Math.round(x * 10) / 10; }
function roundMap(o) { const x = {}; for (const k of Object.keys(o)) x[k] = round1(o[k] || 0); return x; }
function floorAndRenorm(w, keys, target) {
  for (const k of keys) w[k] = Math.max(0, w[k] || 0);
  const s = keys.reduce((a, k) => a + w[k], 0);
  const t = Math.max(0, target);
  if (s <= 0) {
    // dump into usa if needed
    if (keys.includes('usa') && t) w.usa = t;
    return;
  }
  const f = t / s;
  for (const k of keys) w[k] *= f;
}

export { weightedTerPct as mixTer, fmtCHF, fmtPct, fmtNum };
