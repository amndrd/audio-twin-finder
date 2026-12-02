import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareCardToProfile, evaluatePair } from '../src/lib/match.mjs';

// A : 19 ans, Bruxelles ; sa carte décrit quelqu'un de 25 ans près de Bakou
const A = {
  self: { age: 19, sign: 'Gemini', city: 'Bruxelles', countryCode: 'BE' },
  twin: { age: 25, sign: 'Libra', city: 'Baku', countryCode: 'AZ', listens: 'Late night', joinedMonth: 12, joinedYear: 2019 },
  overlap: 30,
};
// B : la personne de Bakou ; sa carte décrit A
const B = {
  self: { age: 25, sign: 'Libra', city: 'Bakou', countryCode: 'AZ', joinedMonth: 12, joinedYear: 2019, listens: 'Late night' },
  twin: { age: 19, sign: 'Gemini', city: 'Brussels', countryCode: 'BE' },
  overlap: 30,
};

test('jumeaux réciproques', () => {
  const r = evaluatePair(A, B);
  assert.equal(r.match, true);
  assert.equal(r.mutual, true);
  assert.equal(evaluatePair(B, A).mutual, true);
});

test('match dans un seul sens (la carte de B décrit quelqu\'un d\'autre)', () => {
  const B2 = { ...B, twin: { age: 40, sign: 'Leo', city: 'Paris', countryCode: 'FR' }, overlap: 12 };
  const r = evaluatePair(A, B2);
  assert.equal(r.match, true);
  assert.equal(r.forward, true);
  assert.equal(r.backward, false);
  assert.equal(r.mutual, false);
});

test('même pays/âge/signe mais autre ville et rien d\'autre : pas de match', () => {
  const C = { self: { age: 25, sign: 'Libra', city: 'Ganja', countryCode: 'AZ' }, twin: { age: 30, sign: 'Leo', city: 'Rome', countryCode: 'IT' } };
  assert.equal(evaluatePair(A, C).match, false);
});

test('même pays/âge/signe + même nombre d\'artistes en commun : match', () => {
  const C = { self: { age: 25, sign: 'Libra', city: 'Sumqayit', countryCode: 'AZ' }, twin: { age: 30, sign: 'Leo', city: 'Rome', countryCode: 'IT' }, overlap: 30 };
  assert.equal(evaluatePair(A, C).match, true);
});

test('critères obligatoires', () => {
  const base = { age: 25, sign: 'Libra', city: 'Baku', countryCode: 'AZ' };
  assert.equal(compareCardToProfile(A.twin, { ...base, countryCode: 'TR' }).ok, false);
  assert.equal(compareCardToProfile(A.twin, { ...base, sign: 'Virgo' }).ok, false);
  assert.equal(compareCardToProfile(A.twin, { ...base, age: 27 }).ok, false);
  assert.equal(compareCardToProfile(A.twin, { ...base, age: 26 }).ok, true); // anniversaire depuis Wrapped
  assert.equal(compareCardToProfile(A.twin, { ...base, age: undefined }).ok, false);
});

test('date d\'inscription différente pénalise', () => {
  const r = compareCardToProfile(A.twin, { age: 26, sign: 'Libra', city: 'Baku', countryCode: 'AZ', joinedMonth: 1, joinedYear: 2016 });
  assert.equal(r.ok, true);
  assert.equal(evaluatePair(A, { self: { age: 26, sign: 'Libra', city: 'Baku', countryCode: 'AZ', joinedMonth: 1, joinedYear: 2016 }, twin: {} }).match, false);
});
