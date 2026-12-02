import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardDescribes, evaluatePair, pairKey } from '../src/lib/match.mjs';

const PAIR = pairKey(['Nono La Grinta', 'Taylor Swift']);

// A : 19 ans en Belgique ; sa carte décrit quelqu'un de 25 ans en Azerbaïdjan
const A = { pair: PAIR, self: { age: 19, countryCode: 'BE' }, twin: { age: 25, countryCode: 'AZ' } };
// B : la personne d'Azerbaïdjan ; sa carte décrit A
const B = { pair: PAIR, self: { age: 25, countryCode: 'AZ' }, twin: { age: 19, countryCode: 'BE' } };

test('la clé de paire ne dépend ni de l\'ordre ni de l\'écriture', () => {
  assert.equal(pairKey(['taylor swift', 'NONO LA GRINTA']), PAIR);
  assert.notEqual(pairKey(['Taylor Swift', 'Sabrina Carpenter']), PAIR);
  assert.equal(pairKey(['Taylor Swift']), null);
  assert.equal(pairKey(['Taylor Swift', ' taylor swift ']), null);
  assert.equal(pairKey(['', 'Taylor Swift']), null);
});

test('jumeaux réciproques', () => {
  const r = evaluatePair(A, B);
  assert.equal(r.match, true);
  assert.equal(r.mutual, true);
  assert.equal(evaluatePair(B, A).mutual, true);
});

test('un seul sens : la carte de B décrit quelqu\'un d\'autre', () => {
  const r = evaluatePair(A, { ...B, twin: { age: 40, countryCode: 'FR' } });
  assert.deepEqual(r, { match: true, mutual: false, forward: true, backward: false });
});

test('même paire mais aucune carte ne correspond : pas de match', () => {
  const C = { pair: PAIR, self: { age: 30, countryCode: 'FR' }, twin: { age: 22, countryCode: 'IT' } };
  assert.equal(evaluatePair(A, C).match, false);
});

test('les cartes correspondent mais pas la paire : pas de match', () => {
  assert.equal(evaluatePair(A, { ...B, pair: pairKey(['Taylor Swift', 'Sabrina Carpenter']) }).match, false);
  assert.equal(evaluatePair({ ...A, pair: null }, { ...B, pair: null }).match, false);
});

test('pays obligatoire, âge à ±1 an', () => {
  assert.equal(cardDescribes(A.twin, { age: 25, countryCode: 'TR' }), false);
  assert.equal(cardDescribes(A.twin, { age: 26, countryCode: 'AZ' }), true); // anniversaire depuis Wrapped
  assert.equal(cardDescribes(A.twin, { age: 27, countryCode: 'AZ' }), false);
  assert.equal(cardDescribes(A.twin, { age: undefined, countryCode: 'AZ' }), false);
});
