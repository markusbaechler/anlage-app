// Darstellung, Meilensteine und Ideen-Teaser. Keine Depotlogik.
import { fmtCHF, fmtPct, fmtNum } from './calc.js';

export const THEME_KEY = 'anlage-app-theme';
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function themePref() {
  try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; }
}
export function isDark(pref = themePref()) {
  return pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
export function applyTheme(pref) {
  pref = pref || themePref();
  try { localStorage.setItem(THEME_KEY, pref); } catch {}
  const dark = isDark(pref);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0d1211' : '#f3efe6';
  const btn = document.getElementById('themeBtn');
  if (btn) {
    btn.setAttribute('aria-label', dark ? 'Helle Darstellung' : 'Dunkle Darstellung');
    btn.title = btn.getAttribute('aria-label');
    btn.innerHTML = dark ? SUN : MOON;
  }
}
export function cycleTheme() {
  const cur = themePref();
  const next = cur === 'system' ? (isDark() ? 'light' : 'dark') : cur === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path stroke-linecap="round" d="M12 3v2M12 19v2M5 12H3M21 12h-2M6.2 6.2 7.6 7.6M16.4 16.4l1.4 1.4M17.8 6.2 16.4 7.6M7.6 16.4 6.2 17.8"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path stroke-linejoin="round" d="M16.5 13.5A7 7 0 0 1 10 5a7 7 0 1 0 8.5 10.5 5.5 5.5 0 0 1-2-2Z"/></svg>';

export function ringSvg(pct, size = 120, label = '') {
  const p = Math.max(0, Math.min(100, pct || 0));
  return `<div class="ringwrap" style="--size:${size}px">
    <svg class="ring" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${label || Math.round(p) + ' Prozent'}">
      <circle class="ring-bg" cx="60" cy="60" r="52"/>
      <circle class="ring-fg" cx="60" cy="60" r="52" pathLength="100" style="--p:${p}"/>
    </svg>
    <div class="ring-label"><b>${fmtNum(p, 0)} %</b>${label ? `<small>${label}</small>` : ''}</div>
  </div>`;
}

export function heroCard(total, ziel, extra = '') {
  const pct = ziel > 0 ? total / ziel * 100 : 0;
  return `<section class="hero card">
    <div class="hero-copy">
      <p class="hero-kicker">Gesamtvermögen</p>
      <p class="hero-amt tabular" data-count="${total}">${fmtCHF(total)}</p>
      <p class="hero-sub">auf dem Weg zu <b>${fmtCHF(ziel)}</b>${extra ? ' · ' + extra : ''}</p>
    </div>
    ${ringSvg(pct, 132, 'vom Ziel')}
  </section>`;
}

export function animateHero() {
  if (reduced()) {
    document.querySelectorAll('.ring-fg').forEach(el => el.classList.add('on'));
    return;
  }
  requestAnimationFrame(() => document.querySelectorAll('.ring-fg').forEach(el => el.classList.add('on')));
  document.querySelectorAll('.hero-amt[data-count]').forEach(el => {
    const end = Number(el.dataset.count) || 0;
    if (el.dataset.animated === String(end)) return;
    el.dataset.animated = String(end);
    if (end <= 0) return;
    const t0 = performance.now(), dur = 900;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      el.textContent = fmtCHF(Math.round(end * e));
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = fmtCHF(end);
    };
    requestAnimationFrame(step);
  });
}

export const DEFAULT_IDEAS = {
  version: 1, stand: '', quelle: '',
  ideeDesMonats: { titel: 'Ideen des Monats folgen', thema: '', teaser: 'Sobald eine Forschungsdatei geladen ist, erscheint hier die Idee des Monats.', status: 'teaser' },
  themen: [],
};

export function normalizeIdeas(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Keine gültige Ideen-Datei (JSON-Objekt erwartet).');
  const idee = obj.ideeDesMonats || obj.idee_des_monats || obj.featured || null;
  const themen = obj.themen || obj.themes || obj.themenliste || [];
  if (!Array.isArray(themen)) throw new Error('Feld «themen» muss eine Liste sein.');
  return {
    version: obj.version || 1,
    stand: obj.stand || obj.datum || '',
    quelle: obj.quelle || obj.source || '',
    ideeDesMonats: idee ? {
      titel: idee.titel || idee.title || idee.name || 'Idee des Monats',
      thema: idee.thema || idee.theme || '',
      teaser: idee.teaser || idee.zusammenfassung || idee.summary || idee.text || '',
      status: idee.status || 'teaser',
    } : DEFAULT_IDEAS.ideeDesMonats,
    themen: themen.map((t, i) => ({
      id: t.id || 't' + i,
      name: t.name || t.titel || t.thema || 'Thema',
      stand: t.stand || t.status || '',
      teaser: t.teaser || t.beschreibung || t.text || '',
      farbe: t.farbe || t.color || '',
    })),
  };
}

export async function fetchBundledIdeas() {
  const url = new URL('data/ideas.json', document.baseURI);
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return normalizeIdeas(await r.json());
}

function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

export function ideasTeaser(ideas, opts = {}) {
  const d = ideas || DEFAULT_IDEAS;
  const m = d.ideeDesMonats || {};
  const themen = d.themen || [];
  const kicker = opts.kicker || 'Vorschau auf Etappe 2';
  return `<section class="card teasers">
    <div class="sechead"><div><h2>Ideen des Monats</h2><p class="muted small">${esc(kicker)}${d.stand ? ' · Stand ' + esc(d.stand) : ''}</p></div><span class="tag">kommt bald</span></div>
    <a class="idee-card" href="#themen">
      ${m.thema ? `<span class="idee-thema">${esc(m.thema)}</span>` : ''}
      <h3>${esc(m.titel)}</h3>
      <p>${esc(m.teaser)}</p>
      <span class="linkish">Steckbrief, Gegenthese und Vergleichsindex folgen in Etappe 2</span>
    </a>
    ${themen.length ? `<h3 class="teaser-h">Deine Themen</h3>
    <div class="themen-tiles">${themen.map(t => `<a class="tile" href="#themen" ${t.farbe ? `style="--tile:${esc(t.farbe)}"` : ''}><b>${esc(t.name)}</b><span>${esc(t.stand || t.teaser || '')}</span></a>`).join('')}</div>` : '<p class="muted">Noch keine Themen geladen. In den Einstellungen kannst du ein Ideen-JSON importieren.</p>'}
    ${d.quelle ? `<p class="muted small src-line">${esc(d.quelle)}</p>` : ''}
  </section>`;
}

export function snapshot(state, st, pi) {
  return {
    total: st.total || 0,
    planPct: pi && pi.planned > 0 ? pi.done / pi.planned * 100 : 0,
    planDone: pi ? pi.done : 0,
    planPlanned: pi ? pi.planned : 0,
    tranchesDone: state.plan ? state.plan.tranches.filter(t => t.items.every(i => i.done)).length : 0,
    planComplete: !!(pi && !pi.active && pi.planned > 0),
  };
}

// Meilensteine: einmalig in state.milestones. Mit «before» nur neu überschrittene Schwellen.
export function collectMilestones(state, st, pi, before) {
  const shown = state.milestones || (state.milestones = {});
  const ziel = state.settings.vermoegenZiel || 500000;
  const after = snapshot(state, st, pi);
  const out = [];
  const add = (id, title, text) => { if (!shown[id]) out.push({ id, title, text }); };
  const crossed = (now, was, n) => now >= n - 1e-9 && (before ? was < n - 1e-9 : true);
  if (after.tranchesDone >= 1 && (!before || before.tranchesDone < 1))
    add('ersteTranche', 'Erste Tranche investiert', 'Der Anfang ist gemacht. Jede weitere Tranche bringt dich näher an die Zielaufteilung – ohne alles auf einmal zu setzen.');
  for (const n of [25, 50, 75])
    if (crossed(after.planPct, before ? before.planPct : 0, n))
      add('plan' + n, `Aufbauplan: ${n} % erreicht`, `${fmtCHF(after.planDone)} von ${fmtCHF(after.planPlanned)} aus dem Plan sind investiert.`);
  if (after.planComplete && (!before || !before.planComplete))
    add('plan100', 'Aufbauplan abgeschlossen', 'Alle Tranchen sind abgehakt. Ab jetzt führen Einzahlungen und das ordentliche Rebalancing.');
  if (ziel > 0) {
    const wp = after.total / ziel * 100, wp0 = before ? before.total / ziel * 100 : 0;
    for (const n of [25, 50, 75])
      if (crossed(wp, wp0, n) && after.total > 0)
        add('ziel' + n, `Ziel ${n} % erreicht`, `${fmtCHF(after.total)} von ${fmtCHF(ziel)} – der Horizont rückt näher.`);
    if (crossed(wp, wp0, 100) && after.total > 0)
      add('ziel100', 'Zielvermögen erreicht', `${fmtCHF(after.total)}: das anvisierte Vermögen von ${fmtCHF(ziel)} ist geschafft. Zeit, die Leitplanken ruhig zu prüfen.`);
  }
  return out;
}

export function showMilestone(m, onDone) {
  const root = document.getElementById('milestone');
  if (!root) { onDone && onDone(); return; }
  root.innerHTML = `<div class="ms-card" role="dialog" aria-labelledby="msTitle" aria-modal="true">
    <div class="ms-burst" aria-hidden="true"></div>
    <p class="ms-kicker">Meilenstein</p>
    <h2 id="msTitle">${esc(m.title)}</h2>
    <p>${esc(m.text)}</p>
    <button type="button" class="btn primary" data-action="ms-ok">Weiter</button>
  </div>`;
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('show'));
  const btn = root.querySelector('[data-action=ms-ok]');
  btn?.focus();
  const close = () => { root.classList.remove('show'); setTimeout(() => { root.hidden = true; root.innerHTML = ''; onDone && onDone(); }, reduced() ? 0 : 280); };
  btn?.addEventListener('click', close, { once: true });
  root.addEventListener('click', ev => { if (ev.target === root) close(); }, { once: true });
}

export function queueMilestones(list, mark) {
  const run = () => {
    const m = list.shift();
    if (!m) return;
    mark(m.id);
    showMilestone(m, run);
  };
  run();
}
