// Logique métier : inscription, confirmation, recherche du jumeau.

import { fetchCard as defaultFetchCard, extractShareId, UserError } from './parse.mjs';
import { SIGNS, regionCodes, normSign } from './normalize.mjs';
import { evaluatePair, rowToPerson } from './match.mjs';
import * as db from './db.mjs';
import { sendMail, confirmMail, matchMail } from './mail.mjs';

export { UserError };

const links = (origin, token) => ({
  confirmUrl: `${origin}/api/confirm?t=${token}`,
  deleteUrl: `${origin}/api/delete?t=${token}`,
});

// ---- Validation ---------------------------------------------------------------

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v) => (v === '' || v === null || v === undefined ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);

function person(input = {}, who, { minAge }) {
  const label = who === 'self' ? 'Toi' : 'Ton jumeau';
  const p = {
    age: int(input.age),
    sign: normSign(input.sign),
    city: clean(input.city, 80),
    countryCode: String(input.countryCode ?? '').toUpperCase(),
    joinedMonth: int(input.joinedMonth),
    joinedYear: int(input.joinedYear),
    listens: clean(input.listens, 40) || null,
  };
  if (!(p.age >= minAge && p.age <= 120)) throw new UserError(`${label} : âge invalide.`);
  if (!p.sign || !SIGNS.includes(p.sign)) throw new UserError(`${label} : signe astrologique manquant.`);
  if (p.city.length < 2) throw new UserError(`${label} : ville manquante.`);
  if (!regionCodes().includes(p.countryCode)) throw new UserError(`${label} : pays manquant.`);
  const year = new Date().getFullYear();
  if (p.joinedMonth === null || p.joinedYear === null) {
    p.joinedMonth = null; p.joinedYear = null; // il faut les deux, sinon on ignore
  } else if (!(p.joinedMonth >= 1 && p.joinedMonth <= 12 && p.joinedYear >= 2006 && p.joinedYear <= year)) {
    throw new UserError(`${label} : date d'inscription Spotify invalide.`);
  }
  return p;
}

/** Fusionne la carte lue sur Spotify (prioritaire) avec ce que l'utilisateur a saisi. */
function mergeTwin(parsed, typed = {}) {
  if (!parsed) return typed;
  const pick = (a, b) => (a === null || a === undefined || a === '' ? b : a);
  return {
    age: pick(parsed.age, typed.age),
    sign: pick(parsed.sign, typed.sign),
    city: pick(parsed.city, typed.city),
    countryCode: pick(parsed.countryCode, typed.countryCode),
    joinedMonth: pick(parsed.joinedMonth, typed.joinedMonth),
    joinedYear: pick(parsed.joinedYear, typed.joinedYear),
    listens: pick(parsed.listens, typed.listens),
  };
}

export async function buildRow(body, { fetchCard = defaultFetchCard } = {}) {
  if (!body || typeof body !== 'object') throw new UserError('Requête invalide.');
  const shareId = extractShareId(body.url);
  if (!shareId) throw new UserError("Colle le lien copié depuis ta story Audio Twin (Share this story → Copy link).");
  if (body.adult !== true) throw new UserError("Le service est réservé aux 18 ans et plus (comme Audio Twin).");
  if (body.consent !== true) throw new UserError('Coche la case de consentement pour continuer.');

  const email = clean(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new UserError('Adresse mail invalide.');
  const contact = clean(body.contact, 100);
  if (contact.length < 2) throw new UserError('Indique comment ton jumeau peut te contacter (Insta, Snap, mail…).');

  let parsed = null;
  try {
    parsed = await fetchCard(body.url);
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.warn('Lecture de la carte impossible, on garde la saisie :', e.message);
  }

  const twin = person(mergeTwin(parsed, body.twin), 'twin', { minAge: 13 });
  const self = person(body.self, 'self', { minAge: 18 });
  const overlap = int(body.overlap ?? parsed?.overlap);
  if (overlap !== null && !(overlap >= 1 && overlap <= 1000)) throw new UserError("Nombre d'artistes en commun invalide.");

  return {
    share_id: shareId,
    email,
    contact,
    self_age: self.age, self_sign: self.sign, self_city: self.city, self_country: self.countryCode,
    self_joined_month: self.joinedMonth, self_joined_year: self.joinedYear, self_listens: self.listens,
    twin_age: twin.age, twin_sign: twin.sign, twin_city: twin.city, twin_country: twin.countryCode,
    twin_joined_month: twin.joinedMonth, twin_joined_year: twin.joinedYear, twin_listens: twin.listens,
    overlap,
  };
}

// ---- Actions ------------------------------------------------------------------

export async function register(body, origin, opts) {
  const row = await buildRow(body, opts);
  if (await db.getTwinByShareId(row.share_id)) {
    throw new UserError('Cette carte est déjà inscrite. Regarde tes mails (et les spams) pour le lien de confirmation.');
  }
  let saved;
  try {
    saved = await db.insertTwin(row);
  } catch (e) {
    if (e.status === 409) throw new UserError('Cette carte est déjà inscrite.');
    throw e;
  }
  await sendMail({ to: saved.email, ...confirmMail(links(origin, saved.manage_token)) });
  return { ok: true };
}

/** Cherche les jumeaux de `row` parmi les inscrits confirmés et prévient les deux côtés. */
export async function runMatching(row, origin) {
  const me = rowToPerson(row);
  const results = [];
  for (const other of await db.getCandidates(row)) {
    const r = evaluatePair(me, rowToPerson(other));
    if (!r.match) continue;
    results.push({ other, ...r });
    const isNew = await db.insertMatch({ aId: row.id, bId: other.id, mutual: r.mutual });
    if (!isNew) continue;
    const notify = [
      { to: row, other },
      { to: other, other: row },
    ];
    for (const n of notify) {
      try {
        await sendMail({
          to: n.to.email,
          ...matchMail({ other: n.other, mutual: r.mutual, reasons: r.reasons, deleteUrl: links(origin, n.to.manage_token).deleteUrl }),
        });
      } catch (e) {
        console.error('Envoi du mail de match impossible :', e.message);
      }
    }
  }
  return results.sort((a, b) => b.score - a.score);
}

export async function confirmAndMatch(token, origin) {
  let row = await db.getTwinByToken(token);
  if (!row) return null;
  if (!row.confirmed) row = await db.confirmTwin(row.id);
  const matches = await runMatching(row, origin);
  return { row, matches };
}
