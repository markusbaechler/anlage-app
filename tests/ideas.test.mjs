import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeIdeas, findTheme, findIdea, hypeClass, ideaId, shortName } from '../app/js/ideas.js';

const mapped = normalizeIdeas(JSON.parse(readFileSync(new URL('../app/data/ideas.json', import.meta.url), 'utf8')));
assert.equal(mapped.themen.length, 11);
assert.equal(mapped.themen.reduce((s, t) => s + t.ideas.length, 0), 31);
assert.equal(mapped.ideeDesMonats.ideaId, '6370');
assert.match(mapped.ideeDesMonats.titel, /Kurita/);
assert.equal(mapped.ideeDesMonats.status, 'live');
const wasser = findTheme(mapped, 'wasser');
const kurita = findIdea(wasser, '6370');
assert.ok(kurita.thesis.includes('Reinstwasser'));
assert.equal(kurita.category, 'Kernposition');
assert.ok(kurita.metrics.length >= 5);
const helus = findIdea(findTheme(mapped, 'gesundheit'), 'HELP');
assert.equal(helus.category, 'Wette');
assert.ok(helus.metrics.some(m => m.ungeprueft));
assert.equal(findTheme(mapped, 'stromnetze').farbe, '#c4622a');
assert.equal(findTheme(mapped, 'amr').stand, 'Neu vorgeschlagen');
assert.equal(hypeClass('tief bis mittel (Hype ist entwichen)'), 'mittel');
assert.equal(hypeClass('tief (kaum Interesse)'), 'tief');

// raw research schema (as Markus would import)
const raw = JSON.parse(readFileSync(new URL('../../anlage-app-ideen/ideen-2026-12.json', import.meta.url), 'utf8'));
const fromRaw = normalizeIdeas(raw);
assert.equal(fromRaw.themen.length, 11);
assert.equal(fromRaw.ideeDesMonats.ideaId, '6370');
assert.equal(fromRaw.topPicks.length, 11);
assert.equal(ideaId({ ticker: '6370' }), '6370');
assert.equal(shortName('Energy Recovery, Inc.'), 'Energy Recovery');
assert.equal(shortName('International Business Machines Corp.'), 'IBM');
assert.equal(shortName('Kurita Water Industries Ltd.'), 'Kurita');
assert.equal(shortName('Shionogi & Co., Ltd.'), 'Shionogi');
assert.equal(fromRaw.ideeDesMonats.kurzname, 'Kurita');
console.log('ideas tests ok');
