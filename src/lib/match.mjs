// Matching entre inscrits.
//
// Chaque inscrit X a :
//   X.self = ce que X dit de lui-même (âge, signe, ville, pays, + optionnels)
//   X.twin = ce que la carte Spotify de X dit de SON jumeau
//
// "La carte de A décrit B" quand A.twin correspond à B.self.
// Spotify ne garantit pas que le jumelage soit réciproque, donc on teste les deux sens.

import { norm, normCity } from './normalize.mjs';

/**
 * Compare une carte (ce que Spotify dit du jumeau) au profil déclaré d'une personne.
 * ok     = les critères obligatoires passent (pays, signe, âge à ±1 an)
 * anchor = au moins un critère discriminant confirme (ville ou date d'inscription)
 */
export function compareCardToProfile(card, profile) {
  const out = { ok: false, anchor: false, score: 0, reasons: [] };
  if (!card || !profile) return out;

  if (!card.countryCode || card.countryCode !== profile.countryCode) return out;
  if (!card.sign || card.sign !== profile.sign) return out;
  const ageDiff = Math.abs(Number(card.age) - Number(profile.age));
  if (!(ageDiff <= 1)) return out; // gère aussi NaN

  out.ok = true;
  out.reasons.push('pays', 'signe');
  if (ageDiff === 0) { out.score += 2; out.reasons.push('âge'); }

  if (card.city && profile.city && normCity(card.city) === normCity(profile.city)) {
    out.score += 3; out.anchor = true; out.reasons.push('ville');
  }

  if (card.joinedYear && profile.joinedYear) {
    if (card.joinedYear === profile.joinedYear && card.joinedMonth === profile.joinedMonth) {
      out.score += 3; out.anchor = true; out.reasons.push('inscription Spotify');
    } else {
      out.score -= 2; // la date est fixe : un écart rend le match moins probable
    }
  }

  if (card.listens && profile.listens && norm(card.listens) === norm(profile.listens)) {
    out.score += 1; out.reasons.push("moment d'écoute");
  }
  return out;
}

/**
 * Évalue une paire d'inscrits.
 * Le nombre d'artistes en commun ("you overlap with 30 top artists") est le même
 * sur les deux cartes quand A et B sont jumeaux l'un de l'autre : s'il est identique,
 * il sert d'ancre à la place de la ville.
 */
export function evaluatePair(a, b) {
  const forward = compareCardToProfile(a.twin, b.self); // la carte de A décrit B
  const backward = compareCardToProfile(b.twin, a.self); // la carte de B décrit A
  const sameOverlap = Boolean(a.overlap && b.overlap && a.overlap === b.overlap);

  const fwd = forward.ok && (forward.anchor || sameOverlap) && forward.score >= 2;
  const bwd = backward.ok && (backward.anchor || sameOverlap) && backward.score >= 2;

  return {
    match: fwd || bwd,
    mutual: fwd && bwd,
    forward: fwd,
    backward: bwd,
    sameOverlap,
    score: (fwd ? forward.score : 0) + (bwd ? backward.score : 0) + (sameOverlap ? 3 : 0),
    reasons: [...new Set([...(fwd ? forward.reasons : []), ...(bwd ? backward.reasons : []), ...(sameOverlap ? ['artistes en commun'] : [])])],
  };
}

/** Transforme une ligne de la table `twins` en objet {self, twin, overlap}. */
export function rowToPerson(row) {
  return {
    id: row.id,
    self: {
      age: row.self_age, sign: row.self_sign, city: row.self_city, countryCode: row.self_country,
      joinedMonth: row.self_joined_month, joinedYear: row.self_joined_year, listens: row.self_listens,
    },
    twin: {
      age: row.twin_age, sign: row.twin_sign, city: row.twin_city, countryCode: row.twin_country,
      joinedMonth: row.twin_joined_month, joinedYear: row.twin_joined_year, listens: row.twin_listens,
    },
    overlap: row.overlap,
  };
}
