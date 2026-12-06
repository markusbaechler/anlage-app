// Black-Litterman-light: Anker, Bewertung, Meinungen, Streuung. Rein deterministisch, ohne DOM.
const BLOCKS = ['usa', 'europaRest', 'japan', 'schweiz', 'em'];
const PAIR = (a, b) => (a < b ? a + '_' + b : b + '_' + a);

function round1(x) { return Math.round((Number(x) || 0) * 10) / 10; }
function round2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function sum(o, keys = BLOCKS) { return keys.reduce((s, k) => s + (Number(o[k]) || 0), 0); }
function zeros() { const o = {}; for (const k of BLOCKS) o[k] = 0; return o; }
function copy(o) { const x = {}; for (const k of BLOCKS) x[k] = Number(o[k]) || 0; return x; }

export function defaultAnnahmen() { return null; }

export function gdpShare(ann) {
  return (ann && ann.bipGewichte && ann.bipGewichte.gewichte) || { usa: 28.5, japan: 3.79, schweiz: 0.99, europaRest: 27.03, em: 39.68 };
}
export function mktShare(ann) {
  return (ann && ann.marktGewichte && ann.marktGewichte.gewichte) || { usa: 64.66, japan: 5.03, schweiz: 2.1, europaRest: 16.96, em: 11.25 };
}

export function expectedReturns(ann) {
  const er = (ann && ann.erwarteteRenditen && ann.erwarteteRenditen.regionen) || {};
  const fx = (ann && ann.waehrung) || {};
  const lam = Number(fx.lambdaUip) || 0;
  const saetze = (fx.saetze) || {};
  const map = fx.mapping || {};
  const iChf = Number(saetze.chf && saetze.chf.satz) || 0;
  const out = {};
  for (const k of BLOCKS) {
    const row = er[k] || {};
    const usd = Number(row.nominalUsd);
    const key = map[k];
    const iF = key && saetze[key] ? Number(saetze[key].satz) : null;
    const adj = (iF == null) ? 0 : lam * (iChf - iF);
    out[k] = {
      cape: row.cape,
      nominalUsd: usd,
      fxAdj: adj,
      chf: usd + adj,
      art: row.art || 'Annahme',
    };
  }
  return out;
}

export function covariance(ann) {
  const vol = ((ann && ann.kovarianz) || {}).volatilitaet || {};
  const kor = ((((ann && ann.kovarianz) || {}).korrelation) || {}).werte || {};
  const sig = {};
  for (const k of BLOCKS) sig[k] = (Number(vol[k] && vol[k].sigma) || 16) / 100;
  const Sigma = {};
  for (const i of BLOCKS) {
    Sigma[i] = {};
    for (const j of BLOCKS) {
      if (i === j) Sigma[i][j] = sig[i] * sig[i];
      else {
        const p = kor[PAIR(i, j)];
        const rho = p ? Number(p.rho) : 0.6;
        Sigma[i][j] = rho * sig[i] * sig[j];
      }
    }
  }
  return { Sigma, sigma: sig };
}

export function blendAnchor(ann, gdpAnteil) {
  const g = clamp((Number(gdpAnteil) || 0) / 100, 0, 1);
  const m = mktShare(ann), d = gdpShare(ann);
  const w = {};
  for (const k of BLOCKS) w[k] = (1 - g) * (m[k] || 0) + g * (d[k] || 0);
  const s = sum(w) || 1;
  for (const k of BLOCKS) w[k] = 100 * w[k] / s;
  return w;
}

/** Schweiz-Regel: Ziel fest, Rest des Ankers anteilig auf die übrigen Regionen. */
export function applyChRule(weights, chTarget) {
  const w = copy(weights);
  const ch = clamp(Number(chTarget) || 0, 0, 100);
  const rest = 100 - ch;
  const others = BLOCKS.filter(k => k !== 'schweiz');
  const s = others.reduce((a, k) => a + w[k], 0) || 1;
  for (const k of others) w[k] = rest * w[k] / s;
  w.schweiz = ch;
  return w;
}

export function portfolioStats(weightsPct, mu, Sigma) {
  const w = {};
  for (const k of BLOCKS) w[k] = (Number(weightsPct[k]) || 0) / 100;
  let er = 0, v = 0;
  for (const i of BLOCKS) {
    er += w[i] * (mu[i] || 0);
    for (const j of BLOCKS) v += w[i] * w[j] * Sigma[i][j];
  }
  return { expected: er, vol: Math.sqrt(Math.max(0, v)) };
}

// ----- lineare Algebra (kleine n) -----
function mat(keys) {
  return keys.map(() => keys.map(() => 0));
}
function invert(A) {
  const n = A.length;
  const M = A.map((row, i) => row.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))));
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-14) throw new Error('Singuläre Matrix.');
    if (piv !== col) { const t = M[col]; M[col] = M[piv]; M[piv] = t; }
    const d = M[col][col];
    for (let j = 0; j < 2 * n; j++) M[col][j] /= d;
    for (let r = 0; r < n; r++) if (r !== col) {
      const f = M[r][col];
      for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map(row => row.slice(n));
}
function mv(A, v) { return A.map(row => row.reduce((s, a, j) => s + a * v[j], 0)); }
function mm(A, B) {
  const n = A.length, m = B[0].length, k = B.length;
  const C = Array.from({ length: n }, () => Array(m).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (let t = 0; t < k; t++) C[i][j] += A[i][t] * B[t][j];
  return C;
}
function addM(A, B, s = 1) { return A.map((row, i) => row.map((v, j) => v + s * B[i][j])); }
function scaleM(A, s) { return A.map(row => row.map(v => v * s)); }
function transpose(A) { return A[0].map((_, j) => A.map(row => row[j])); }

function sigmaMatrix(keys, Sigma) {
  return keys.map(i => keys.map(j => Sigma[i][j]));
}

/**
 * Klassisches Black-Litterman:
 * μ = π + τΣ P' (P τΣ P' + Ω)^{-1} (Q − Pπ)
 * views: [{ p: {block: weight}, q, conf }]  — p als Absolute- oder Relativsicht, q in % p.a.
 */
export function blackLitterman(piPct, Sigma, views, tau, keys = BLOCKS) {
  const pi = keys.map(k => (piPct[k] || 0) / 100); // decimal
  if (!views.length) {
    const out = {};
    keys.forEach((k, i) => { out[k] = pi[i] * 100; });
    return out;
  }
  const S = sigmaMatrix(keys, Sigma);
  const idx = Object.fromEntries(keys.map((k, i) => [k, i]));
  const P = views.map(v => keys.map(k => Number((v.p || {})[k]) || 0));
  const Q = views.map(v => (Number(v.q) || 0) / 100);
  const tauS = scaleM(S, tau);
  const PtauS = mm(P, tauS);
  const PtauSP = mm(PtauS, transpose(P));
  const Omega = mat(views.map((_, i) => i));
  for (let i = 0; i < views.length; i++) {
    const c = clamp(Number(views[i].conf) || 0.01, 0.01, 0.99);
    const pSp = PtauSP[i][i];
    Omega[i][i] = ((1 - c) / c) * (pSp > 1e-16 ? pSp : 1e-6);
  }
  const mid = addM(PtauSP, Omega);
  const midInv = invert(mid);
  const err = Q.map((q, i) => q - P[i].reduce((s, p, j) => s + p * pi[j], 0));
  const t1 = mm(transpose(P), midInv);
  const t2 = mv(t1, err); // k
  const t3 = mv(tauS, t2);
  const mu = pi.map((p, i) => p + t3[i]);
  const out = {};
  keys.forEach((k, i) => { out[k] = mu[i] * 100; });
  return out;
}

// I used a messy placeholder - let me look at t1/t2/t3 - actually I computed correctly after the placeholder
// adj is unused. Good.

/** Projektion auf { w | sum w = 1, lo <= w <= hi }. Duchi/Michelot-ähnlich, deterministisch. */
export function projectBoundedSimplex(w, lo, hi, keys) {
  const n = keys.length;
  const lower = keys.map((k, i) => lo[i]);
  const upper = keys.map((k, i) => hi[i]);
  const x0 = keys.map((k, i) => clamp(w[i], lower[i], upper[i]));
  const loSum = lower.reduce((a, b) => a + b, 0);
  const hiSum = upper.reduce((a, b) => a + b, 0);
  if (loSum - 1 > 1e-10 || 1 - hiSum > 1e-10) {
    // unmöglich: skaliere so nah wie möglich
    const s = x0.reduce((a, b) => a + b, 0) || 1;
    return x0.map(v => v / s);
  }
  // Binäre Suche nach Lagrange-Multiplikator λ, w_i = clamp(v_i - λ, lo, hi), sum=1
  // Hier v ist der unprojizierte Vektor.
  let loL = -10, hiL = 10;
  for (const v of w) { loL = Math.min(loL, v - 2); hiL = Math.max(hiL, v + 2); }
  let lambda = 0;
  for (let it = 0; it < 80; it++) {
    lambda = (loL + hiL) / 2;
    let s = 0;
    for (let i = 0; i < n; i++) s += clamp(w[i] - lambda, lower[i], upper[i]);
    if (s > 1) loL = lambda; else hiL = lambda;
  }
  lambda = (loL + hiL) / 2;
  const out = w.map((v, i) => clamp(v - lambda, lower[i], upper[i]));
  // numerischen Rest auf die lockerste freie Koordinate
  let drift = 1 - out.reduce((a, b) => a + b, 0);
  if (Math.abs(drift) > 1e-12) {
    for (let i = 0; i < n; i++) {
      const room = drift > 0 ? upper[i] - out[i] : out[i] - lower[i];
      if (room > 1e-12) {
        const add = drift > 0 ? Math.min(room, drift) : -Math.min(room, -drift);
        out[i] += add;
        drift -= add;
        if (Math.abs(drift) < 1e-12) break;
      }
    }
  }
  return out;
}

/** Mean-Variance: max w'μ − (λ/2) w'Σw, long only, Box-Constraints, Summe 1. */
export function meanVariance(muPct, Sigma, w0Pct, opts = {}) {
  const keys = opts.keys || BLOCKS;
  const loW = opts.lo || {}; // percent
  const hiW = opts.hi || {};
  const lambda = opts.lambda || 3;
  const lo = keys.map(k => (loW[k] != null ? loW[k] : 0) / 100);
  const hi = keys.map(k => (hiW[k] != null ? hiW[k] : 100) / 100);
  const mu = keys.map(k => (muPct[k] || 0) / 100);
  const S = sigmaMatrix(keys, Sigma);
  let w = projectBoundedSimplex(keys.map(k => (w0Pct[k] || 0) / 100), lo, hi, keys);
  // Gradientenschritte mit fallender Schrittweite, deterministisch
  for (let it = 0; it < 250; it++) {
    const Sw = mv(S, w);
    const grad = mu.map((m, i) => m - lambda * Sw[i]);
    const eta = 0.35 / (1 + it * 0.015);
    const trial = w.map((v, i) => v + eta * grad[i]);
    w = projectBoundedSimplex(trial, lo, hi, keys);
  }
  const out = zeros();
  keys.forEach((k, i) => { out[k] = w[i] * 100; });
  return out;
}

export function impliedEq(wPct, Sigma, lambda) {
  const pi = {};
  for (const i of BLOCKS) {
    let s = 0;
    for (const j of BLOCKS) s += Sigma[i][j] * ((wPct[j] || 0) / 100);
    pi[i] = lambda * s * 100; // percent
  }
  return pi;
}

export function calibrateLambda(wPct, muPct, Sigma) {
  const st = portfolioStats(wPct, Object.fromEntries(BLOCKS.map(k => [k, (muPct[k] || 0) / 100])), Sigma);
  const varP = st.vol * st.vol;
  if (varP < 1e-12) return 3;
  // λ so, dass die Ankerrendite zur impliziten Gleichgewichtsrendite passt: μ_p = λ σ_p²
  return st.expected / varP;
}

function viewDelta(prefs, key, modell) {
  const v = (prefs.regionen && prefs.regionen[key]) || 'neutral';
  const table = (modell && modell.viewDelta) || {};
  if (v === 'raus' || v === 'kein') return 0;
  return Number(table[v] || table[v === 'unter' ? 'leicht-unter' : v === 'ueber' ? 'leicht-ueber' : v]) || 0;
}
function viewConf(prefs, key, modell) {
  const v = (prefs.regionen && prefs.regionen[key]) || 'neutral';
  const table = (modell && modell.viewKonfidenz) || {};
  return Number(table[v] || 0);
}

export function composeBl(prefs, lage, annahmen, opts = {}) {
  const p = prefs;
  const ann = annahmen || {};
  const modell = ann.modell || {};
  const steps = [];
  const gdpPct = p.ankerGdp != null ? Number(p.ankerGdp) : (ann.ankerDefault && ann.ankerDefault.bipAnteil) || 50;
  const maxR = p.maxRegion != null ? Number(p.maxRegion) : (modell.maxRegionDefault || 45);
  const minW = modell.minGewicht != null ? Number(modell.minGewicht) : 3;
  const tau = Number(modell.tau) || 0.05;
  const cVal = Number(modell.bewertungKonfidenz) || 0.25;

  const { Sigma, sigma } = covariance(ann);
  const rets = expectedReturns(ann);
  const muVal = {};
  for (const k of BLOCKS) muVal[k] = rets[k].chf;

  const rawBlend = blendAnchor(ann, gdpPct);
  const chTarget = (typeof opts.chTarget === 'number') ? opts.chTarget : 20;
  const wAnker = applyChRule(rawBlend, chTarget);
  steps.push({ typ: 'anker', weights: roundMap(wAnker), text: ankerText(gdpPct, chTarget, wAnker, ann) });

  const lambda = calibrateLambda(wAnker, muVal, Sigma);
  const pi = impliedEq(wAnker, Sigma, lambda);
  steps.push({ typ: 'anker', text: `Risikoaversion λ = ${fmt2(lambda)}, kalibriert so, dass die CHF-Modellerwartung des Ankers der impliziten Gleichgewichtsrendite entspricht. τ = ${tau} (Annahme).` });

  // Bewertung: Mean-Variance auf die Modellerwartungen, dann Mischung mit dem Anker (Black-Litterman-light: der Prior behält das Gros des Gewichts).
  const boundsVal = boundsFor(p, { applyRaus: false, maxR: 90, chTarget });
  const wStar = meanVariance(muVal, Sigma, wAnker, { lo: boundsVal.lo, hi: boundsVal.hi, lambda });
  const wBew = zeros();
  for (const k of BLOCKS) wBew[k] = (1 - cVal) * wAnker[k] + cVal * wStar[k];
  // Schweiz-Regel im Bewertungsschritt halten, falls fest
  if (!isChFlexible(p)) {
    const tmp = applyChRule(wBew, chTarget);
    for (const k of BLOCKS) wBew[k] = tmp[k];
  }
  const valViews = BLOCKS.map(k => ({ p: { [k]: 1 }, q: muVal[k], conf: cVal, typ: 'bewertung', block: k }));
  const muBew = blackLitterman(pi, Sigma, valViews, tau);
  steps.push({ typ: 'bewertung', weights: roundMap(wBew), text: bewertungText(muVal, rets, wAnker, wBew, cVal) });

  // Meinungen: zuerst die regionalen Sichten auf den Bewertungsschritt anwenden,
  // danach «raus» hart auf 0 setzen und neu normalisieren. So fliesst freies Gewicht
  // anteilig nach den bereits geneigten Gewichten – ein Untergewicht (z. B. USA)
  // wird nicht erst durch die Umverteilung aufgeblasen und danach nur noch
  // um ein paar Prozentpunkte gekürzt (das führte zusammen mit alten Overrides
  // zum Eindruck «USA bleibt bei 58 %»).
  let wMein = copy(wBew);
  const keyOf = { usa: 'usa', europaRest: 'europa', japan: 'japan', schweiz: 'schweiz', em: 'em' };
  const rausBlocks = BLOCKS.filter(k => isRaus(p, keyOf[k]));
  const tiltNotes = [];
  for (const k of BLOCKS) {
    if (rausBlocks.includes(k)) {
      wMein[k] = 0;
      continue;
    }
    const prefKey = keyOf[k];
    const v = (p.regionen && p.regionen[prefKey]) || 'neutral';
    const scale = viewScale(v);
    if (scale !== 1) {
      const before = wMein[k];
      wMein[k] = Math.max(0, wMein[k] * scale);
      tiltNotes.push(`${labelBlock(k)}: Sicht «${labelView(v)}» skaliert das Gewicht auf ${Math.round(scale * 100)} % des Bewertungsschritts (${fmt1(before)} % → ${fmt1(wMein[k])} %), bevor freies Gewicht verteilt wird.`);
    }
  }
  const taktik = { keine: 0, leicht: 0.5, kraeftig: 1 }[p.taktik] ?? 0.5;
  const tilts = (lage && lage.tilts) || [];
  for (const t of tilts) {
    const block = t.block;
    if (block === 'qualitaet') {
      steps.push({ typ: 'meinung', text: 'Der Qualitäts-Tilt des Lagebilds bleibt ein kontextueller Hinweis und wird nicht als eigene Region geführt.' });
      continue;
    }
    if (!BLOCKS.includes(block)) continue;
    if (rausBlocks.includes(block) || isRaus(p, keyOf[block])) {
      if (t.pp) steps.push({ typ: 'meinung', block, skipped: true, text: `Lagebild ${labelBlock(block)}: ${signed(t.pp)} Pp würde wirken, wird aber nicht angewendet – die Region steht auf 0 % («raus»). Ein Tilt darf sie nicht wieder über 0 heben.` });
      continue;
    }
    if (!taktik || !t.pp) continue;
    const d = (Number(t.pp) || 0) * taktik; // Pp-Gewichtstilt, skaliert mit Taktik, bereits im Band typisch ±2 bei leicht
    wMein[block] = Math.max(0, (wMein[block] || 0) + d);
    tiltNotes.push(`Lagebild ${labelBlock(block)}: ${signed(t.pp)} Pp, mit Taktik-Faktor ${taktik} → ${signed(d)} Pp. ${t.grund || ''}`);
  }
  const bMein = boundsFor(p, { applyRaus: true, maxR: 100, chTarget });
  wMein = renormalizeWithBounds(wMein, bMein);
  if (rausBlocks.length) {
    steps.push({ typ: 'meinung', text: `${rausBlocks.map(labelBlock).join(', ')} auf 0 % («raus»). Das freigewordene Gewicht geht anteilig an die übrigen, nicht gesperrten Regionen – im Verhältnis ihrer bereits um die Sichten angepassten Gewichte. Eine untergewichtete Region (etwa die USA) erhält also einen kleineren Anteil als im Neutralfall. Die Schweiz-Regel bleibt, sofern sie nicht selbst übersteuert ist.${rausBlocks.includes('europaRest') ? ' UK, Kanada und Pazifik gehören zu diesem Block und gehen damit ebenfalls auf 0 %.' : ''}` });
  }
  if (tiltNotes.length) steps.push({ typ: 'meinung', text: tiltNotes.join(' ') });
  steps.push({ typ: 'meinung', weights: roundMap(wMein), text: 'Nach Meinungen und Lagebild, noch ohne die Diversifikationskappe.' });

  // Streuung
  const boundsEnd = boundsFor(p, { applyRaus: true, maxR, chTarget });
  // Leichte Mean-Variance-Glättung um die Meinungsgewichte, dann harte Grenzen
  const muMein = blackLitterman(pi, Sigma, valViews.concat(meinungViews(p, modell, muVal, lage, taktik, rausBlocks, keyOf)), tau);
  let wMv = meanVariance(muMein, Sigma, wMein, { lo: boundsEnd.lo, hi: boundsEnd.hi, lambda: lambda * 4 });
  let wEnd = zeros();
  const cStreu = 0.2; // nur leicht in Richtung der diversifizierten MV-Lösung
  for (const k of BLOCKS) wEnd[k] = (1 - cStreu) * wMein[k] + cStreu * wMv[k];
  wEnd = renormalizeWithBounds(wEnd, boundsEnd);
  const dropped = [];
  for (const k of BLOCKS) {
    if (boundsEnd.hi[k] === 0) { wEnd[k] = 0; continue; }
    if (k === 'schweiz' && boundsEnd.lo.schweiz === boundsEnd.hi.schweiz) continue;
    if (wEnd[k] > 0.005 && wEnd[k] < minW) {
      dropped.push(`${labelBlock(k)} ${fmt1(wEnd[k])} %`);
      wEnd[k] = 0;
    }
  }
  wEnd = renormalizeWithBounds(wEnd, boundsEnd);
  wEnd = roundMapTo100(wEnd);
  // harte 0 für raus nach dem Runden
  for (const k of rausBlocks) wEnd[k] = 0;
  wEnd = roundMapTo100(renormalizeWithBounds(wEnd, boundsEnd));
  for (const k of rausBlocks) wEnd[k] = 0;

  const streuBits = [];
  streuBits.push(`Höchstgewicht einer Region ${fmt1(maxR)} % (änderbar).`);
  streuBits.push(`Long only, Summe 100 %, Mindestlinie ${fmt1(minW)} % (darunter keine eigene Position).`);
  streuBits.push('Zusätzlich eine leichte Mean-Variance-Glättung (20 %) mit höherer Risikoaversion, damit die Streuung nicht den Anker überrennt.');
  if (dropped.length) streuBits.push(`Unter der Schwelle entfallen: ${dropped.join(', ')}.`);
  if ((wMein.usa || 0) > maxR && (wEnd.usa || 0) <= maxR + 0.05) streuBits.push(`Die USA wurden von ${fmt1(wMein.usa)} % auf die Kappe von ${fmt1(maxR)} % zurückgenommen.`);
  steps.push({ typ: 'streuung', weights: { ...wEnd }, text: 'Streuung: Diversifikationsgrenzen und risikobewusste Glättung. ' + streuBits.join(' ') });

  const muDec = Object.fromEntries(BLOCKS.map(k => [k, (muVal[k] || 0) / 100]));
  const muPostDec = Object.fromEntries(BLOCKS.map(k => [k, ((muMein[k] != null ? muMein[k] : muVal[k]) || 0) / 100]));
  const stats = portfolioStats(wEnd, muPostDec, Sigma);
  const statsVal = portfolioStats(wEnd, muDec, Sigma);
  const statsAnker = portfolioStats(wAnker, muDec, Sigma);

  const waterfall = BLOCKS.map(k => ({
    block: k,
    anker: round1(wAnker[k]),
    bewertung: round1(wBew[k] - wAnker[k]),
    meinungen: round1(wMein[k] - wBew[k]),
    streuung: round1(wEnd[k] - wMein[k]),
    ende: round1(wEnd[k]),
  }));

  const warnings = [];
  if ((wEnd.europaRest || 0) < 0.25) warnings.push({ typ: 'zero', block: 'europaRest', text: 'Europa ex Schweiz steht bei 0 % – der Europa-ETF entfällt. UK, Kanada und Pazifik stecken in diesem Block und sind damit ebenfalls nicht als eigene Linie vertreten.' });
  for (const k of ['usa', 'japan', 'schweiz']) {
    if ((wEnd[k] || 0) < 0.25 && isRaus(p, keyOf[k])) warnings.push({ typ: 'zero', block: k, text: `${labelBlock(k)} steht bei 0 % und erhält keine eigene Linie.` });
  }
  if ((wEnd.usa || 0) > 70) warnings.push({ typ: 'konzentration', block: 'usa', text: `Die USA liegen bei ${fmt1(wEnd.usa)} %, also über 70 %. Das ist konzentriert, aber erlaubt.` });
  else if ((wMein.usa || 0) > maxR + 0.05) warnings.push({ typ: 'kappe', block: 'usa', text: `Ohne die Streuungsgrenze lägen die USA höher; sie sind auf ${fmt1(maxR)} % gedeckelt.` });
  if ((wEnd.schweiz || 0) < 0.25) warnings.push({ typ: 'zero', block: 'schweiz', text: 'Die Schweiz steht bei 0 %. Die Heimmarkt-Regel des Konzepts ist bewusst ausgesetzt.' });
  else if ((wEnd.schweiz || 0) > 40) warnings.push({ typ: 'band', block: 'schweiz', text: `Die Schweiz liegt bei ${fmt1(wEnd.schweiz)} %, ausserhalb des Konzept-Bands von 0–40 %.` });

  return {
    weights: wEnd,
    wAnker, wBew, wMein,
    waterfall,
    steps,
    warnings,
    muVal, muBew, muMein, pi,
    lambda, tau, gdpPct, maxRegion: maxR, bewertungKonfidenz: cVal,
    rets, sigma,
    stats: { expected: stats.expected * 100, vol: stats.vol * 100, expectedValuation: statsVal.expected * 100 },
    statsAnker: { expected: statsAnker.expected * 100, vol: statsAnker.vol * 100 },
    expectedReturns: rets,
  };
}

function viewScale(v) {
  return {
    'stark-unter': 0.50,
    'leicht-unter': 0.75,
    unter: 0.75,
    'leicht-ueber': 1.25,
    ueber: 1.25,
    'stark-ueber': 1.50,
  }[v] || 1;
}
function viewWeightTilt(prefs, key, modell) {
  // bleibt als dokumentierte Pp-Näherung für Texte; die Gewichte selbst werden mit viewScale gesetzt
  const v = (prefs.regionen && prefs.regionen[key]) || 'neutral';
  if (v === 'raus' || v === 'kein' || v === 'neutral' || v === 'acwi') return 0;
  const pp = { 'stark-unter': -12, 'leicht-unter': -5, unter: -5, 'leicht-ueber': 5, ueber: 5, 'stark-ueber': 12 }[v];
  if (!pp) return 0;
  const c = Number((modell.viewKonfidenz || {})[v] || 0.5);
  return pp * (c / 0.7);
}

function meinungViews(prefs, modell, muVal, lage, taktik, rausBlocks, keyOf) {
  const views = [];
  for (const k of BLOCKS) {
    if (rausBlocks.includes(k)) continue;
    const prefKey = keyOf[k];
    const v = (prefs.regionen && prefs.regionen[prefKey]) || 'neutral';
    const d = (modell.viewDelta || {})[v] || 0;
    const c = (modell.viewKonfidenz || {})[v] || 0;
    if (d && c) views.push({ p: { [k]: 1 }, q: muVal[k] + d, conf: c, typ: 'meinung', block: k });
  }
  const dPp = Number(modell.lagebildViewDeltaProPp) || 0.2;
  const cLage0 = Number(modell.lagebildKonfidenzBasis) || 0.25;
  for (const t of (lage && lage.tilts) || []) {
    if (!BLOCKS.includes(t.block) || rausBlocks.includes(t.block) || !taktik) continue;
    const d = (Number(t.pp) || 0) * dPp;
    const c = cLage0 * taktik;
    if (d && c) views.push({ p: { [t.block]: 1 }, q: muVal[t.block] + d, conf: c, typ: 'lage', block: t.block });
  }
  return views;
}

function boundsFor(prefs, { applyRaus, maxR, chTarget }) {
  const lo = {}, hi = {};
  const keyOf = { usa: 'usa', europaRest: 'europa', japan: 'japan', schweiz: 'schweiz', em: 'em' };
  for (const k of BLOCKS) {
    lo[k] = 0;
    hi[k] = maxR;
  }
  // Schweiz fest, ausser Override/View
  const chLocked = !isChFlexible(prefs);
  if (chLocked) {
    lo.schweiz = chTarget;
    hi.schweiz = chTarget;
  } else if (isRaus(prefs, 'schweiz')) {
    lo.schweiz = 0; hi.schweiz = 0;
  } else {
    hi.schweiz = Math.max(maxR, chTarget);
  }
  if (applyRaus) {
    for (const k of BLOCKS) {
      if (isRaus(prefs, keyOf[k])) { lo[k] = 0; hi[k] = 0; }
    }
  }
  // Direkte Gewichts-Overrides
  const ov = prefs.regionGewichte || {};
  const map = { usa: 'usa', europa: 'europaRest', japan: 'japan', schweiz: 'schweiz', em: 'em' };
  for (const [key, block] of Object.entries(map)) {
    if (ov[key] == null || ov[key] === '') continue;
    const v = clamp(Number(ov[key]), 0, 90);
    lo[block] = v;
    hi[block] = v;
  }
  return { lo, hi };
}

function isRaus(prefs, key) {
  if (!key) return false;
  if (prefs.regionGewichte && prefs.regionGewichte[key] === 0) return true;
  const v = prefs.regionen && prefs.regionen[key];
  return v === 'raus' || v === 'kein';
}
function isLockedZero(prefs, key) { return isRaus(prefs, key); }
function isChFlexible(prefs) {
  if (prefs.regionGewichte && prefs.regionGewichte.schweiz != null) return true;
  const v = prefs.regionen && prefs.regionen.schweiz;
  return v && v !== 'neutral';
}

function renormalizeWithBounds(w, bounds) {
  const x = copy(w);
  for (const k of BLOCKS) {
    if (bounds.lo[k] === 0 && bounds.hi[k] === 0) x[k] = 0;
    x[k] = clamp(x[k], bounds.lo[k] ?? 0, bounds.hi[k] ?? 100);
  }
  const locked = BLOCKS.filter(k => bounds.lo[k] === bounds.hi[k]);
  const free = BLOCKS.filter(k => bounds.lo[k] !== bounds.hi[k]);
  const lockSum = locked.reduce((s, k) => s + x[k], 0);
  const rem = 100 - lockSum;
  const freeSum = free.reduce((s, k) => s + x[k], 0);
  if (free.length && freeSum > 0 && rem >= 0) {
    const f = rem / freeSum;
    for (const k of free) x[k] *= f;
    // caps
    let overflow = 0;
    const room = [];
    for (const k of free) {
      if (x[k] > (bounds.hi[k] ?? 100)) { overflow += x[k] - bounds.hi[k]; x[k] = bounds.hi[k]; }
      else room.push(k);
    }
    if (overflow > 1e-9 && room.length) {
      const rs = room.reduce((s, k) => s + Math.max(0, (bounds.hi[k] ?? 100) - x[k]), 0) || 1;
      for (const k of room) {
        const cap = (bounds.hi[k] ?? 100) - x[k];
        const add = overflow * (Math.max(0, cap) / rs);
        x[k] += add;
      }
    }
  }
  return x;
}
function roundMap(o) { const x = {}; for (const k of BLOCKS) x[k] = round1(o[k]); return x; }
function roundMapTo100(o) {
  const x = roundMap(o);
  let drift = 100 - sum(x);
  if (Math.abs(drift) >= 0.05) {
    const k = BLOCKS.slice().sort((a, b) => (x[b] || 0) - (x[a] || 0))[0];
    x[k] = round1(x[k] + drift);
  }
  return x;
}
function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
function fmt2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
function signed(n) { const v = round1(n); return (v > 0 ? '+' : '') + fmt1(v); }
function labelBlock(k) {
  return { usa: 'USA', europaRest: 'Europa und übrige', japan: 'Japan', schweiz: 'Schweiz', em: 'Schwellenländer' }[k] || k;
}
function labelView(v) {
  return { raus: 'raus (0 %)', 'stark-unter': 'stark unter', 'leicht-unter': 'leicht unter', unter: 'leicht unter', neutral: 'neutral', 'leicht-ueber': 'leicht über', ueber: 'leicht über', 'stark-ueber': 'stark über', kein: 'raus (0 %)', acwi: 'wie ACWI' }[v] || v;
}
function ankerText(gdpPct, ch, w, ann) {
  const qM = ann.marktGewichte ? `${ann.marktGewichte.quelle}, Stand ${ann.marktGewichte.stand}` : 'MSCI ACWI';
  const qB = ann.bipGewichte ? `${ann.bipGewichte.quelle}` : 'IWF WEO';
  return `Anker: ${fmt1(100 - gdpPct)} % Marktkapitalisierung (MSCI ACWI) und ${fmt1(gdpPct)} % BIP-Anteile des ACWI-Universums (IWF WEO, nominal). ${qM}. Anschliessend Schweiz-Regel: ${fmt1(ch)} % fest, der Rest anteilig. Nach der Regel: USA ${fmt1(w.usa)} %, Europa und übrige ${fmt1(w.europaRest)} %, Japan ${fmt1(w.japan)} %, Schwellenländer ${fmt1(w.em)} %, Schweiz ${fmt1(w.schweiz)} %.`;
}
function bewertungText(muVal, rets, w0, w1, cVal) {
  const bits = BLOCKS.map(k => `${labelBlock(k)} ${fmt1(muVal[k])} % p.a. (CHF-adjustiert; USD ${fmt1(rets[k].nominalUsd)} %, ${rets[k].art})`);
  const pct = fmt1((cVal || 0) * 100);
  return `Bewertung: eine rein bewertungsgetriebene Mean-Variance-Allokation (10-Jahres-Modellerwartungen von Research Affiliates / Portfolio Lab, 30.11.2026, plus vereinfachte CHF-Zinsdifferenz) wird zu ${pct} % mit dem Anker gemischt – der Anker behält ${fmt1(100 - (cVal || 0) * 100)} %. ${bits.join('; ')}. Die USA sind teuer (CAPE ${rets.usa.cape}), Europa, Japan und die Schwellenländer günstiger; der Schritt bleibt bewusst begrenzt («Black-Litterman-light»).`;
}

export function statsOf(weightsPct, ann) {
  const { Sigma } = covariance(ann);
  const rets = expectedReturns(ann);
  const mu = Object.fromEntries(BLOCKS.map(k => [k, (rets[k].chf || 0) / 100]));
  const s = portfolioStats(weightsPct, mu, Sigma);
  return { expected: s.expected * 100, vol: s.vol * 100, rets };
}

export function worldPlusChWeights(ch = 20, world = { usa: 72.85, japan: 5.67, schweiz: 2.37, europaRest: 19.11 }) {
  const rest = Math.max(0, 100 - ch);
  return {
    usa: rest * (world.usa || 0) / 100,
    japan: rest * (world.japan || 0) / 100,
    europaRest: rest * (world.europaRest || 0) / 100,
    schweiz: ch + rest * (world.schweiz || 0) / 100,
    em: 0,
  };
}

export const BL_BLOCKS = BLOCKS;
export { portfolioStats as blPortfolioStats, signed as blSigned, labelBlock as blLabelBlock };
