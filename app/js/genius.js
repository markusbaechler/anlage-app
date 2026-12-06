// Portfolio Genius: Präferenzen, Lagebild-Tilts, ETF-Mapping. Rein deterministisch, ohne DOM.
import { fmtCHF, fmtPct, fmtNum } from './calc.js';

export const VIEW_PP = {
  'stark-unter': -15,
  'leicht-unter': -5,
  unter: -5, // Alias der vorigen Skala
  neutral: 0,
  'leicht-ueber': 5,
  ueber: 5,
  'stark-ueber': 15,
  raus: null,
  kein: null,
  acwi: null,
};
export const TAKTIK_FAKTOR = { keine: 0, leicht: 0.5, kraeftig: 1 };
export const MIN_LINE = 3; // Prozent: darunter keine eigene Linie
export const TILT_CAP = 5;
export const WEIGHT_CAP = 90; // sinnvoller Direkt-Deckel je Region (Slider)
export const CONCENTRATION_WARN = 70;

export const REGION_DEFS = [
  { key: 'usa', block: 'usa', label: 'USA', kurz: 'USA' },
  { key: 'europa', block: 'europaRest', label: 'Europa ex Schweiz', kurz: 'Europa',
    hint: 'Im Mix steht dieser Block für Europa und übrige Industrieländer (inkl. UK, Kanada, Pazifik), weil das MSCI-World-Factsheet Europa ex Schweiz nicht separat ausweist und im Universum kein eigener SIX-ETF dafür liegt.' },
  { key: 'schweiz', block: 'schweiz', label: 'Schweiz', kurz: 'Schweiz' },
  { key: 'japan', block: 'japan', label: 'Japan', kurz: 'Japan' },
  { key: 'em', block: 'em', label: 'Schwellenländer / Asien', kurz: 'EM / Asien',
    hint: 'Im Universum liegt ein breiter Schwellenländer-ETF, keine separate, geprüfte SIX-Linie nur für Asien oder Indien.' },
];

export const VIEW_OPTIONS = [
  { value: 'raus', label: 'Raus (0 %)', kurz: '0%' },
  { value: 'stark-unter', label: 'Stark unter', kurz: 'stark unter' },
  { value: 'leicht-unter', label: 'Leicht unter', kurz: 'leicht unter' },
  { value: 'neutral', label: 'Neutral', kurz: 'neutral' },
  { value: 'leicht-ueber', label: 'Leicht über', kurz: 'leicht über' },
  { value: 'stark-ueber', label: 'Stark über', kurz: 'stark über' },
];

export const DEFAULT_PREFS = {
  horizont: '10-20',
  risiko: 'hoch',
  chAnteil: 20,
  waehrung: 'offen',
  regionen: { usa: 'neutral', europa: 'leicht-unter', japan: 'leicht-ueber', em: 'raus', schweiz: 'neutral' },
  regionGewichte: {},
  esg: 'egal',
  ertrag: 'thesaurierend',
  einfachheit: '4-6',
  rhythmus: 'monatlich',
  taktik: 'leicht',
  obligationen: false,
};

export function migrateView(v, key) {
  if (v === 'unter') return 'leicht-unter';
  if (v === 'ueber') return 'leicht-ueber';
  if (v === 'kein') return 'raus';
  const ok = VIEW_OPTIONS.map(o => o.value).concat(['acwi']);
  if (ok.includes(v)) return v;
  return key === 'em' ? 'raus' : 'neutral';
}

export function normalizePrefs(p = {}) {
  const d = DEFAULT_PREFS;
  const rIn = { ...d.regionen, ...(p.regionen || {}) };
  const regionen = {};
  for (const def of REGION_DEFS) regionen[def.key] = migrateView(rIn[def.key], def.key);
  const rawG = p.regionGewichte && typeof p.regionGewichte === 'object' ? p.regionGewichte : {};
  const regionGewichte = {};
  for (const def of REGION_DEFS) {
    if (rawG[def.key] == null || rawG[def.key] === '') continue;
    const n = Number(rawG[def.key]);
    if (Number.isFinite(n)) regionGewichte[def.key] = Math.max(0, Math.min(WEIGHT_CAP, n));
  }
  const ch = Math.max(0, Math.min(40, Number(p.chAnteil ?? d.chAnteil)));
  return {
    horizont: p.horizont || d.horizont,
    risiko: p.risiko || d.risiko,
    chAnteil: ch,
    waehrung: p.waehrung || d.waehrung,
    regionen,
    regionGewichte,
    esg: p.esg || d.esg,
    ertrag: p.ertrag || d.ertrag,
    einfachheit: p.einfachheit || d.einfachheit,
    rhythmus: p.rhythmus || d.rhythmus,
    taktik: p.taktik || d.taktik,
    obligationen: !!p.obligationen,
  };
}

export function effectiveChTarget(prefs) {
  const p = normalizePrefs(prefs);
  if (p.regionGewichte.schweiz != null) return p.regionGewichte.schweiz;
  if (p.regionen.schweiz === 'raus') return 0;
  if (p.regionen.schweiz === 'neutral') return p.chAnteil;
  const pp = VIEW_PP[p.regionen.schweiz] || 0;
  return Math.max(0, Math.min(WEIGHT_CAP, p.chAnteil + pp));
}

export function isZeroLocked(prefs, key) {
  const p = normalizePrefs(prefs);
  if (p.regionGewichte[key] === 0) return true;
  const v = p.regionen[key];
  return v === 'raus' || v === 'kein';
}

export function isWeightLocked(prefs, key) {
  const p = normalizePrefs(prefs);
  if (p.regionGewichte[key] != null) return true;
  if (isZeroLocked(p, key)) return true;
  if (key === 'schweiz') return true;
  if (key === 'em' && p.regionen.em === 'acwi') return true;
  return false;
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

/** Neutral: Heimmarkt-Quote (oder Override), Rest proportional zur Marktkapitalisierung ex Schweiz (MSCI World). EM startet bei 0 (World enthält keine EM). */
export function neutralWeights(prefs, lage) {
  const p = normalizePrefs(prefs);
  const b = worldBlocks(lage);
  const ch = effectiveChTarget(p);
  const rest = Math.max(0, 100 - ch);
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
  const locked = { schweiz: true };
  const lockedZero = {};
  if ((w.schweiz || 0) === 0) lockedZero.schweiz = true;

  if (p.regionGewichte.schweiz != null) {
    steps.push({ typ: 'praeferenz', block: 'schweiz', text: `Schweiz: direkt auf ${fmtNum(w.schweiz, 1)} % gesetzt. Der Konzept-Richtwert aus der Heimmarkt-Frage bleibt ${fmtNum(p.chAnteil, 0)} %.` });
  } else if (p.regionen.schweiz === 'raus') {
    steps.push({ typ: 'praeferenz', block: 'schweiz', pp: -(p.chAnteil || 0), text: 'Schweiz «raus (0 %)»: der Heimmarkt-Anteil fällt weg. Das freigewordene Gewicht geht an die übrigen Regionen.' });
  } else if (p.regionen.schweiz !== 'neutral') {
    const pp = VIEW_PP[p.regionen.schweiz] || 0;
    steps.push({ typ: 'praeferenz', block: 'schweiz', pp, text: `Schweiz ${labelView(p.regionen.schweiz)}: Ziel ${fmtNum(w.schweiz, 1)} % (vom Richtwert ${fmtNum(p.chAnteil, 0)} % ${signed(pp)} Pp).` });
  } else {
    steps.push({ typ: 'praeferenz', block: 'schweiz', text: `Schweiz-Regel: ${fmtNum(w.schweiz, 1)} % bleiben fest (Konzept-Richtwert, von dir gesetzt). Freie Gewichte anderer Regionen fliessen nicht in die Schweiz.` });
  }

  const freeKeys = [];
  for (const def of REGION_DEFS) {
    if (def.key === 'schweiz') continue;
    const block = def.block;
    const view = p.regionen[def.key];
    const ov = p.regionGewichte[def.key];
    const base = weights[block] || 0;
    if (ov != null) {
      w[block] = ov;
      locked[block] = true;
      if (ov === 0) lockedZero[block] = true;
      steps.push({ typ: 'praeferenz', block, text: `${def.label}: direkt auf ${fmtNum(ov, 1)} % gesetzt.` });
    } else if (view === 'raus' || view === 'kein') {
      w[block] = 0;
      locked[block] = true;
      lockedZero[block] = true;
      const extra = def.key === 'europa' ? ' UK, Kanada und Pazifik gehören in diesem Universum zu diesem Block und gehen damit ebenfalls auf 0 %.' : '';
      steps.push({ typ: 'praeferenz', block, pp: -base, text: `${def.label} «raus (0 %)»: der Block fällt vollständig aus dem Mix. Das freigewordene Gewicht (${fmtNum(base, 1)} %) wird anteilig auf die übrigen, nicht gesperrten Regionen verteilt.${extra}` });
    } else if (def.key === 'em' && view === 'acwi') {
      const em = Math.min(12, Math.max(0, (100 - (w.schweiz || 0)) * 0.10));
      w.em = em;
      locked[block] = true;
      steps.push({ typ: 'praeferenz', block: 'em', pp: em, text: `Schwellenländer «wie ACWI»: rund 10 % des Nicht-Schweiz-Teils (${fmtNum(em, 1)} %). Die 10 % sind eine typische Grössenordnung, kein offizielles MSCI-ACWI-Gewicht dieses Stichtags.` });
    } else {
      const pp = VIEW_PP[view] || 0;
      const t = Math.max(0, base + pp);
      w[block] = t;
      freeKeys.push(block);
      if (pp) steps.push({ typ: 'praeferenz', block, pp, text: `Regionale Sicht ${def.label}: ${labelView(view)} (${signed(pp)} Prozentpunkte gegenüber der Neutralposition${t === 0 ? ', auf 0 % begrenzt' : ''}). Das Gewicht bleibt veränderlich und nimmt an der Umverteilung teil.` });
    }
  }

  const allBlocks = ['schweiz', 'usa', 'japan', 'europaRest', 'em'];
  let sumLocked = 0;
  for (const k of allBlocks) if (locked[k]) sumLocked += w[k] || 0;

  if (sumLocked > 100 + 1e-9) {
    const f = 100 / sumLocked;
    for (const k of allBlocks) if (locked[k]) w[k] *= f;
    for (const k of freeKeys) w[k] = 0;
    steps.push({ typ: 'praeferenz', text: `Die fest gesetzten Gewichte ergaben zusammen ${fmtNum(sumLocked, 1)} % und wurden anteilig auf 100 % skaliert.` });
  } else {
    const remaining = 100 - sumLocked;
    const freeSum = freeKeys.reduce((s, k) => s + (w[k] || 0), 0);
    if (freeKeys.length && freeSum > 0) {
      const f = remaining / freeSum;
      for (const k of freeKeys) w[k] *= f;
      steps.push({ typ: 'praeferenz', text: `Freies Gewicht ${fmtNum(remaining, 1)} % wird anteilig (pro rata der Zielgewichte) auf die nicht gesperrten Regionen verteilt. Die Schweiz bleibt bei ${fmtNum(w.schweiz, 1)} %.`, weights: { usa: w.usa, japan: w.japan, europaRest: w.europaRest, em: w.em, schweiz: w.schweiz } });
    } else if (remaining > 0.05) {
      const pos = allBlocks.filter(k => locked[k] && (w[k] || 0) > 0);
      const s = pos.reduce((a, k) => a + w[k], 0);
      if (s > 0) {
        for (const k of pos) w[k] += remaining * (w[k] / s);
        steps.push({ typ: 'praeferenz', text: `Kein freier Block mehr: die restlichen ${fmtNum(remaining, 1)} % gehen anteilig an die verbleibenden Regionen.` });
      }
    }
  }

  return { weights: roundMap(w), steps, locked, lockedZero };
}

export function applyTilts(weights, prefs, lage, lock = {}) {
  const p = normalizePrefs(prefs);
  const faktor = TAKTIK_FAKTOR[p.taktik] ?? 0;
  const locked = { ...(lock.locked || {}) };
  const lockedZero = { ...(lock.lockedZero || {}) };
  // Falls der Aufruf ohne Lock-Map kommt, aus den Präferenzen ableiten
  for (const def of REGION_DEFS) {
    if (isWeightLocked(p, def.key)) locked[def.block] = true;
    if (isZeroLocked(p, def.key)) lockedZero[def.block] = true;
  }
  const steps = [];
  const w = { ...weights };
  if (!faktor) {
    steps.push({ typ: 'tilt', text: 'Taktik-Lust «keine»: das Lagebild verschiebt die Gewichte nicht. Es bleibt als Kontext sichtbar.' });
    return { weights: roundMap(w), steps, faktor, locked, lockedZero };
  }
  const tilts = (lage && lage.tilts) || [];
  for (const t of tilts) {
    const raw = Number(t.pp) || 0;
    const pp = Math.max(-TILT_CAP, Math.min(TILT_CAP, raw)) * faktor;
    if (!pp || !t.block) continue;
    if (t.block !== 'qualitaet' && lockedZero[t.block]) {
      steps.push({ typ: 'tilt', block: t.block, pp: 0, raw, faktor, skipped: true, text: `Lagebild ${t.block}: ${signed(raw)} Pp würde wirken, wird aber nicht angewendet – du hast diese Region auf 0 % gesetzt. Ein Tilt darf sie nicht wieder über 0 heben.` });
      continue;
    }
    if (t.block !== 'qualitaet' && locked[t.block]) {
      steps.push({ typ: 'tilt', block: t.block, pp: 0, raw, faktor, skipped: true, text: `Lagebild ${t.block}: ${signed(raw)} Pp wird nicht angewendet, weil das Gewicht festgesetzt ist (Direktangabe oder Schweiz-Regel).` });
      continue;
    }
    if (t.block === 'qualitaet') w.qualitaet = (w.qualitaet || 0) + pp;
    else w[t.block] = (w[t.block] || 0) + pp;
    steps.push({ typ: 'tilt', block: t.block, pp, raw, faktor, text: `Lagebild ${t.block}: ${signed(raw)} Pp, skaliert mit Faktor ${faktor} → ${signed(pp)} Pp. ${t.grund || ''}` });
  }

  const ch = w.schweiz || 0;
  const bond = w.obligationen || 0;
  const qual = Math.max(0, w.qualitaet || 0);
  const eq = ['usa', 'japan', 'europaRest', 'em'];
  const frozen = eq.filter(k => locked[k] || lockedZero[k]);
  const flex = eq.filter(k => !locked[k] && !lockedZero[k]);
  for (const k of eq) if (lockedZero[k]) w[k] = 0;
  const frozenSum = frozen.reduce((s, k) => s + (w[k] || 0), 0);
  const targetFlex = 100 - ch - bond - qual - frozenSum;
  if (flex.length && targetFlex >= 0) {
    floorAndRenorm(w, flex, targetFlex);
  } else if (qual > 0 && targetFlex < -1e-9) {
    w.qualitaet = Math.max(0, qual + targetFlex);
    steps.push({ typ: 'tilt', text: 'Für den Qualitäts-Tilt bleibt kein freier Aktienblock; der Faktoranteil wurde gekürzt, fest gesetzte Regionen bleiben unangetastet.' });
  }
  w.schweiz = ch;
  w.obligationen = bond;
  if (w.qualitaet == null) w.qualitaet = Math.max(0, qual);
  return { weights: roundMap(w), steps, faktor, locked, lockedZero };
}

export function applyBondsAndRisk(weights, prefs, lock = {}) {
  const p = normalizePrefs(prefs);
  const lockedZero = { ...(lock.lockedZero || {}) };
  const w = { ...weights };
  const steps = [];
  if (p.obligationen) {
    const share = p.risiko === 'hoch' ? 10 : p.risiko === 'vorsichtig' ? 25 : 15;
    const keys = ['usa', 'japan', 'europaRest', 'em', 'qualitaet'].filter(k => !lockedZero[k]);
    const eq = keys.reduce((s, k) => s + (w[k] || 0), 0);
    if (eq > 0) {
      const scale = (eq - share) / eq;
      for (const k of keys) w[k] = (w[k] || 0) * scale;
    }
    w.obligationen = share;
    steps.push({ typ: 'bond', text: `Obligationen-Schalter an, Risikoprofil «${p.risiko}»: ${share} % in CHF-Bundesanleihen (3–7 Jahre), finanziert aus den Aktienblöcken (ohne die Schweiz-Quote und ohne auf 0 % gesetzte Regionen). Das Konzept selbst kennt keine Obligationen – der Schalter ist optional.` });
  } else {
    w.obligationen = 0;
  }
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
    if (wgt <= 0.005) {
      const name = block === 'europaRest' ? 'Europa-ETF' : `Block ${block}`;
      steps.push({ typ: 'map', text: `${name} entfällt, weil das Gewicht 0 % ist.` });
      return null;
    }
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

  // Ein Welt-ETF enthält USA, Europa und Japan: sobald eine dieser Regionen auf 0 % steht, regionale ETFs verwenden.
  if (p.einfachheit === '2-3' && !isZeroLocked(p, 'europa') && !isZeroLocked(p, 'usa') && !isZeroLocked(p, 'japan')
      && (weights.europaRest || 0) >= 0.25 && (weights.usa || 0) >= 0.25) {
    // World + CH, plus Japan if overweight enough, EM skipped unless large
    const ch = weights.schweiz || 0;
    const jp = weights.japan || 0;
    const em = weights.em || 0;
    let worldW = 100 - ch;
    if (jp >= MIN_LINE && (VIEW_PP[p.regionen.japan] || 0) > 0) {
      worldW -= jp;
      add('japan', jp, 'japan', 'Satelliten-Linie, weil Japan übergewichtet ist. Der Welt-ETF enthält selbst schon Japan – die Überlappung wird in der Fachansicht ausgewiesen und das Welt-Gewicht um den Japan-Anteil gekürzt.');
    }
    if (em >= 6 && lines.length + 2 < maxN) {
      worldW -= em;
      add('em', em, 'em');
    }
    const worldBaustein = (p.regionen.em === 'acwi' && em < 6) ? 'welt-acwi' : 'welt';
    add('welt', worldW, worldBaustein, worldBaustein === 'welt-acwi' ? 'FTSE All-World bzw. ACWI inkl. Schwellenländer.' : 'MSCI World (Industrieländer).');
    add('schweiz', ch, 'schweiz');
    if ((weights.obligationen || 0) >= MIN_LINE) add('obligationen', weights.obligationen, 'obligationen');
    steps.push({ typ: 'map', text: 'Einfacher Mix: möglichst Welt plus Schweiz, höchstens ein Satellit für die stärkste Abweichung (hier typischerweise Japan). Eine Untergewichtung Europas ist in einem Welt-ETF nur unvollständig abbildbar.' });
  } else {
    if (p.einfachheit === '2-3') {
      steps.push({ typ: 'map', text: 'Der schlanke Welt-plus-Schweiz-Weg entfällt, weil mindestens eine Kernregion auf 0 % steht. Ein Welt-ETF würde sie wieder einführen. Stattdessen werden getrennte Regionen-ETFs verwendet, und Blöcke mit 0 % erhalten keine Linie.' });
    }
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

export function mixWarnings(weights, prefs, lines) {
  const p = normalizePrefs(prefs);
  const out = [];
  const w = weights || {};
  const byBlock = Object.fromEntries((lines || []).map(l => [l.block, l]));
  if ((w.europaRest || 0) < 0.25 || !byBlock.europaRest) {
    if (isZeroLocked(p, 'europa') || (w.europaRest || 0) < 0.25) {
      out.push({ typ: 'zero', block: 'europaRest', text: 'Europa ex Schweiz steht bei 0 % – der Europa-ETF entfällt. UK, Kanada und Pazifik stecken in diesem Block und sind damit ebenfalls nicht als eigene Linie vertreten.' });
    }
  }
  for (const def of REGION_DEFS) {
    if (def.key === 'europa' || def.key === 'em') continue; // EM startet im World-Neutral bei 0 %, das ist der Normalfall
    if ((w[def.block] || 0) < 0.25 && isZeroLocked(p, def.key)) {
      out.push({ typ: 'zero', block: def.block, text: `${def.label} steht bei 0 % und erhält keine eigene Linie.` });
    }
  }
  if ((w.usa || 0) > CONCENTRATION_WARN || (byBlock.usa && byBlock.usa.weight > CONCENTRATION_WARN)) {
    const pct = byBlock.usa ? byBlock.usa.weight : w.usa;
    out.push({ typ: 'konzentration', block: 'usa', text: `Die USA liegen bei ${fmtNum(pct, 1)} %, also über ${CONCENTRATION_WARN} %. Das ist konzentriert, aber erlaubt.` });
  }
  const ch = w.schweiz || 0;
  if (ch < 0.25) out.push({ typ: 'zero', block: 'schweiz', text: 'Die Schweiz steht bei 0 %. Die Heimmarkt-Regel des Konzepts (Richtwert 20 %, Band 0–40) ist damit bewusst ausgesetzt.' });
  else if (ch > 40) out.push({ typ: 'band', block: 'schweiz', text: `Die Schweiz liegt bei ${fmtNum(ch, 1)} %, ausserhalb des Konzept-Bands von 0–40 %. Erlaubt, weil du es so gesetzt hast.` });
  return out;
}

export function composeMix(prefs, lage, universum, opts = {}) {
  const p = normalizePrefs(prefs);
  const steps = [];
  const n0 = neutralWeights(p, lage);
  const chEff = effectiveChTarget(p);
  const chNote = p.regionGewichte.schweiz != null || p.regionen.schweiz !== 'neutral'
    ? `Schweiz-Anteil ${fmtNum(chEff, 1)} % (von dir gesetzt; Konzept-Richtwert ${fmtNum(p.chAnteil, 0)} %, Band 0–40).`
    : `Schweiz-Anteil auf ${fmtNum(chEff, 1)} % gesetzt (Konzept-Richtwert 20 %, Band 0–40).`;
  steps.push({ typ: 'neutral', weights: { ...n0 }, text: `Neutral: Marktkapitalisierung MSCI World (Stand ${lage?.indexGewichte?.stand || '—'}). ${chNote} Der Rest folgt den offiziellen Welt-Gewichten ohne Schweiz.` });
  const a = applyPreferences(n0, p);
  steps.push(...a.steps);
  const b = applyTilts(a.weights, p, lage, { locked: a.locked, lockedZero: a.lockedZero });
  steps.push(...b.steps);
  const c = applyBondsAndRisk(b.weights, p, { locked: b.locked, lockedZero: b.lockedZero });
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
  const warnings = mixWarnings(c.weights, p, lines);
  return {
    prefs: p,
    weights: c.weights,
    lines,
    steps,
    warnings,
    locked: b.locked || a.locked,
    lockedZero: b.lockedZero || a.lockedZero,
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
  { id: 'chAnteil', titel: 'Wie stark soll die Schweiz gewichtet sein?', text: 'Im Konzept liegt der Richtwert bei 20 % der Aktien, taktisch bis 40 %. In der Regionenfrage und im Mix-Editor kannst du die Quote bis auf 0 % senken oder feiner setzen.', options: [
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
  { id: 'regionen', titel: 'Hast du eine Meinung zu den Regionen?', text: 'Neutral heisst: wie die Marktkapitalisierung (bei der Schweiz: der Richtwert aus der vorigen Frage). «Raus (0 %)» nimmt eine Region vollständig aus dem Mix; das frei werdende Gewicht geht anteilig an die übrigen. Leicht unter/über sind ±5 Prozentpunkte, stark unter/über ±15 – jeweils nicht unter 0 %. Optional kannst du ein Gewicht direkt setzen. Vorausgefüllt: Europa leicht unter, Japan leicht über.', kind: 'regions', options: REGION_DEFS.map(d => ({ key: d.key, label: d.label, hint: d.hint })) },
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
    { value: '2-3', label: '2 bis 3 ETFs', teaser: 'Welt plus Schweiz, höchstens ein Satellit. Steht eine Region auf 0 %, werden getrennte Linien verwendet.' },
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
  return {
    raus: 'raus (0 %)',
    'stark-unter': 'stark untergewichten',
    'leicht-unter': 'leicht untergewichten',
    unter: 'leicht untergewichten',
    neutral: 'neutral',
    'leicht-ueber': 'leicht übergewichten',
    ueber: 'leicht übergewichten',
    'stark-ueber': 'stark übergewichten',
    kein: 'raus (0 %)',
    acwi: 'wie ACWI',
  }[v] || v;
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
