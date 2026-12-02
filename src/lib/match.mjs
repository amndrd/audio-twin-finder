// Matching entre inscrits.
//
// Chaque inscrit X a :
//   X.pair = la paire d'artistes de son écran "How We're Connected" (identique chez son jumeau)
//   X.self = son pays et son âge (seules infos qu'on lui demande)
//   X.twin = pays et âge de son jumeau, d'après sa carte Audio Twin
//
// Deux inscrits sont reliés s'ils ont la même paire d'artistes ET qu'au moins une
// des deux cartes décrit l'autre personne (même pays, âge à ±1 an). La paire seule
// ne suffit pas : une paire courante (Taylor Swift → Sabrina Carpenter) peut
// réunir des inconnus.

import { createHash } from 'node:crypto';
import { normArtist } from './normalize.mjs';

/** Clé de la paire, indépendante de l'ordre et de l'écriture des noms. */
export function pairKey(artists) {
  if (!Array.isArray(artists) || artists.length !== 2) return null;
  const names = artists.map(normArtist);
  if (names.some((n) => !n) || names[0] === names[1]) return null;
  return createHash('sha256').update(names.sort().join('\n')).digest('hex');
}

/** La carte (ce que Spotify dit du jumeau) décrit-elle cette personne ? */
export function cardDescribes(card, profile) {
  if (!card || !profile) return false;
  if (!card.countryCode || card.countryCode !== profile.countryCode) return false;
  return Math.abs(Number(card.age) - Number(profile.age)) <= 1; // faux aussi si NaN
}

export function evaluatePair(a, b) {
  const samePair = Boolean(a.pair && a.pair === b.pair);
  const forward = samePair && cardDescribes(a.twin, b.self); // la carte de A décrit B
  const backward = samePair && cardDescribes(b.twin, a.self); // la carte de B décrit A
  return {
    match: forward || backward,
    mutual: forward && backward,
    forward,
    backward,
  };
}

/** Transforme une ligne de la table `twins` en objet {pair, self, twin}. */
export function rowToPerson(row) {
  return {
    id: row.id,
    pair: row.pair_key,
    self: { age: row.self_age, countryCode: row.self_country },
    twin: { age: row.twin_age, countryCode: row.twin_country },
  };
}
