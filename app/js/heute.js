// «Heute»: genau eine nächste Handlung, weitere klein unter «Danach».
// Hinweise nur, wenn etwas zu tun ist. Thesen-Warnungen nur für Titel, die im Depot liegen.
import * as C from './calc.js';
import * as A from './analyse.js';

const { fmtCHF, fmtPct, fmtDate } = C;
export const RANK = { rot: 0, gelb: 1, todo: 2 };
const days = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
const up = s => String(s || '').trim().toUpperCase();
const baseTicker = s => up(s).replace(/\.[A-Z]{1,3}$/, '');

// Gehaltene Titel mit Thesen-Eintrag (gelb/rot). Abgleich über ISIN, Ticker oder Yahoo-Ticker.
export function heldTheses(positions, thesenStatus) {
  const list = thesenStatus?.ideas || thesenStatus?.items || thesenStatus?.thesen || [];
  const out = [];
  for (const t of list) {
    if (t.level !== 'gelb' && t.level !== 'rot') continue;
    const keys = new Set([up(t.isin), up(t.ticker), up(t.yahooTicker), baseTicker(t.yahooTicker), baseTicker(t.ticker)].filter(Boolean));
    const pos = (positions || []).find(p => (p.stueck || 0) > 0 && [up(p.isin), up(p.ticker), baseTicker(p.ticker)].some(k => k && keys.has(k)));
    if (pos) out.push({ ...t, position: pos });
  }
  return out;
}

// Klartext für den Thesen-Hinweis
export function plainThesis(t) {
  const txt = String(t?.kurz || t?.grund || '');
  const dd = (t?.flags || []).find(f => /^dd/.test(f.id || ''));
  const m = txt.match(/(-?\d+(?:[.,]\d+)?)\s*%\s*unter dem 52-Wochen-Hoch/);
  if (dd || m) {
    const n = m ? Math.abs(parseFloat(m[1].replace(',', '.'))) : null;
    return n != null ? `Der Kurs steht ${Math.round(n)} % unter dem Hoch der letzten 12 Monate. Das ist noch kein Ausstieg, aber ein Anlass, dein Ausstiegskriterium zu lesen.` : 'Der Kurs ist deutlich gefallen. Lies dein Ausstiegskriterium.';
  }
  return txt || 'Ein Warnsignal ist ausgelöst.';
}

export function thesisKey(t) { return up(t.ticker || t.yahooTicker || t.isin || t.id); }

// ctx: { state, status, plan (planInfo), thesenStatus, today, kurseIndex? }
export function nextActions(ctx) {
  const { state, status: st, today } = ctx;
  const pi = ctx.plan;
  const ui = state.ui || {};
  const out = [];
  const empty = !(state.positions || []).length && !(state.liquiditaet > 0);
  if (empty && !state.plan) {
    out.push({ id: 'start', level: 'todo', titel: 'Aufbauplan starten', warum: 'Noch ist nichts erfasst. Der Aufbauplan verteilt dein Kapital in Tranchen auf die vier Bausteine. Bestehende Positionen kannst du auch direkt erfassen.', cta: 'Aufbauplan starten', href: '#depot/aufbau' });
    return out;
  }
  // Rote Limiten
  for (const l of (st.limits || []).filter(x => x.level === 'rot')) {
    out.push({ id: 'limit-' + (l.typ || '') + '-' + (l.name || ''), level: 'rot', titel: `${l.name}: über der Limite`, warum: `${fmtPct(l.ist)} statt höchstens ${l.max} %.${l.excessCHF > 0 ? ` Etwa ${fmtCHF(l.excessCHF)} kürzen.` : ''}`, cta: 'Vorschlag ansehen', href: '#depot/ausgleich' });
  }
  // Thesen gehaltener Titel
  for (const t of heldTheses(st.positions || state.positions, ctx.thesenStatus)) {
    const key = thesisKey(t);
    const checked = ui.theseChecked?.[key];
    if (t.level === 'gelb' && checked && days(checked, today) < 30) continue;
    out.push({ id: 'these-' + key, level: t.level, titel: `${t.name || t.position?.titel}: These prüfen`, warum: plainThesis(t), cta: 'These prüfen', href: '#heute/these/' + encodeURIComponent(key) });
  }
  // Aufbauplan: fällige Tranche
  if (pi?.active && pi.next) {
    const t = pi.next;
    const offen = (t.items || []).filter(i => !i.done);
    const chf = offen.reduce((s, i) => s + (i.chf || 0), 0);
    if (pi.overdue) out.push({ id: 'tranche-' + t.nr, level: 'gelb', titel: `Tranche ${t.nr} kaufen`, warum: `${fmtCHF(chf)} bei Saxo kaufen, aufgeteilt auf ${offen.length} ETF. Fällig seit ${fmtDate(t.datum)}.`, cta: 'Zur Checkliste', href: '#depot/aufbau' });
  }
  // Bandbreiten (nicht während des Aufbaus)
  if (!pi?.active && st.total > 0) {
    const off = C.BAUSTEINE.filter(b => !st.inBand[b]);
    if (off.length) out.push({ id: 'band', level: 'gelb', titel: `${off.map(b => C.LABEL[b]).join(', ')} ausserhalb des Bands`, warum: 'Ein Ausgleich bringt das Depot zurück zum Ziel. Neues Geld zuerst in den kleinsten Baustein.', cta: 'Ausgleich ansehen', href: '#depot/ausgleich' });
  }
  // Fehlende Kurse
  if ((st.missing || []).length) out.push({ id: 'missing', level: 'gelb', titel: `${st.missing.length} Position${st.missing.length > 1 ? 'en' : ''} ohne Kurs`, warum: 'Sie fehlen in allen Rechnungen, bis ein Kurs oder Wechselkurs eingetragen ist.', cta: 'Kurse nachtragen', href: '#depot/positionen' });
  // Rebalancing-Termin
  const reb = A.nextRebalanceDate(state.lastRebalance, 6, today);
  if (reb.overdue && st.total > 0 && !pi?.active) out.push({ id: 'rebal', level: 'gelb', titel: 'Rebalancing fällig', warum: `Der Termin war am ${fmtDate(reb.due)}. Zwei Minuten: Vorschlag ansehen und bei Saxo umsetzen.`, cta: 'Ausgleich ansehen', href: '#depot/ausgleich' });
  // Reviews und abgelaufene Taktik
  for (const e of (state.journal?.entries || [])) {
    if (e.typ === 'taktik' && e.until && e.until <= today && !e.closed) out.push({ id: 'taktik-' + e.id, level: 'gelb', titel: 'Taktische Abweichung abgelaufen', warum: `${e.titel || 'Eintrag'}: zurück zum Plan oder bewusst verlängern.`, cta: 'Im Journal ansehen', href: '#verstehen/journal' });
    if ((e.typ === 'kauf' || e.typ === 'these') && e.date) {
      const w = !e.review6 && A.addMonths(e.date, 6) <= today ? '6' : (!e.review12 && A.addMonths(e.date, 12) <= today ? '12' : null);
      if (w) out.push({ id: `rev${w}-${e.id}`, level: 'gelb', titel: `${w}-Monats-Review: ${e.titel || 'Kauf'}`, warum: 'Was ist gegenüber dem Nichtstun passiert? Zwei Sätze genügen.', cta: 'Review schreiben', href: '#verstehen/journal' });
    }
  }
  // Monat abschliessen (wenn investiert und diesen Monat noch nicht erledigt)
  const ym = String(today).slice(0, 7);
  if (st.total > 0 && ui.monatDone !== ym) {
    out.push({ id: 'monat', level: 'todo', titel: 'Monat abschliessen', warum: pi?.active ? 'Einzahlung festhalten und die Tranche des Monats prüfen.' : 'Einzahlung festhalten, Kurse prüfen und neues Geld richtig verteilen.', cta: 'Monat abschliessen', href: '#monat/1' });
  }
  // Wechselkurse veraltet
  const fxNeeded = [...new Set((state.positions || []).map(p => up(p.waehrung || 'CHF')).filter(c => c !== 'CHF'))];
  if (fxNeeded.length && (!state.fx?.date || days(String(state.fx.date).slice(0, 10), today) > 7)) out.push({ id: 'fx', level: 'todo', titel: 'Wechselkurse aktualisieren', warum: `${fxNeeded.join(', ')}: älter als eine Woche.`, cta: 'Jetzt holen', action: 'fx-refresh' });
  // v16: Mit Plan, aber ohne echte Daten: Mein Depot zeigt nichts Erfundenes. Eine ruhige Aufforderung, keine zweite Hauptaktion.
  if (empty && state.plan) out.push({ id: 'daten', level: 'todo', titel: 'Echte Daten erfassen', warum: 'Mein Depot zeigt nur, was wirklich auf deinem Konto liegt. Lade deinen Saxo-Bericht oder erfasse eine Position. Das Kapital im Aufbauplan ist nur eine Planzahl.', cta: 'Saxo-Bericht laden', href: '#depot/analyse' });
  out.sort((a, b) => RANK[a.level] - RANK[b.level]);
  return out;
}

// Gesamtstand für die Ampel oben auf «Heute»
export function overall(ctx, actions) {
  const st = ctx.status;
  if (!(st.total > 0)) return ctx.plan?.active ? 'gelb' : 'grau';
  if (actions.some(a => a.level === 'rot')) return 'rot';
  if (actions.some(a => a.level === 'gelb')) return 'gelb';
  return 'gruen';
}
