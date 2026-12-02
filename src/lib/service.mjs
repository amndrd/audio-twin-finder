// Logique métier : inscription, confirmation, recherche du jumeau.

import { fetchCard as defaultFetchCard, extractShareId, normalizeProfileUrl, UserError } from './parse.mjs';
import { regionCodes } from './normalize.mjs';
import { evaluatePair, rowToPerson, pairKey } from './match.mjs';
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
const pick = (a, b) => (a === null || a === undefined || a === '' ? b : a);

function person(input = {}, label, { minAge }) {
  const p = { age: int(input.age), countryCode: String(input.countryCode ?? '').toUpperCase() };
  if (!(p.age >= minAge && p.age <= 120)) throw new UserError(`${label} : âge invalide.`);
  if (!regionCodes().includes(p.countryCode)) throw new UserError(`${label} : pays manquant.`);
  return p;
}

/** Lit un lien Wrapped. Si Spotify est injoignable, renvoie null : on garde la saisie. */
async function tryFetch(fetchCard, url) {
  try {
    return await fetchCard(url);
  } catch (e) {
    if (e instanceof UserError) throw e;
    console.warn('Lecture du lien impossible, on garde la saisie :', e.message);
    return null;
  }
}

export async function buildRow(body, { fetchCard = defaultFetchCard } = {}) {
  if (!body || typeof body !== 'object') throw new UserError('Requête invalide.');
  const shareId = extractShareId(body.url);
  if (!shareId) throw new UserError('Colle le lien de ta carte Audio Twin (Share this story → Copy link).');
  const connectId = extractShareId(body.connectUrl);
  if (!connectId) throw new UserError("Colle le lien de l'écran How We're Connected (Share this story → Copy link).");
  if (connectId === shareId) throw new UserError("Les deux liens sont identiques : il faut celui de ta carte et celui de l'écran How We're Connected.");
  const spotifyUrl = normalizeProfileUrl(body.profileUrl);
  if (!spotifyUrl) throw new UserError('Colle le lien de ton profil Spotify (Profil → ⋯ → Partager → Copier le lien).');
  if (body.adult !== true) throw new UserError('Le service est réservé aux 18 ans et plus (comme Audio Twin).');
  if (body.consent !== true) throw new UserError('Coche la case de consentement pour continuer.');

  const email = clean(body.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new UserError('Adresse mail invalide.');

  const [card, connect] = await Promise.all([tryFetch(fetchCard, body.url), tryFetch(fetchCard, body.connectUrl)]);
  if (card?.kind === 'connection') throw new UserError("Le premier lien est celui de l'écran How We're Connected : mets-y le lien de ta carte Audio Twin.");
  if (connect?.kind === 'card') throw new UserError("Le deuxième lien est celui de ta carte Audio Twin : mets-y celui de l'écran How We're Connected.");
  if (card?.sharer && connect?.sharer && card.sharer !== connect.sharer) {
    throw new UserError('Ces deux liens ne viennent pas du même compte Spotify.');
  }

  const typedTwin = body.twin ?? {};
  const twin = person(
    { age: pick(card?.age, typedTwin.age), countryCode: pick(card?.countryCode, typedTwin.countryCode) },
    'Ton jumeau', { minAge: 13 },
  );
  const self = person(body.self, 'Toi', { minAge: 18 });

  const typedArtists = Array.isArray(body.artists) ? body.artists : [];
  const artists = (connect?.artists ?? typedArtists).slice(0, 2).map((a) => clean(a, 100));
  const key = pairKey(artists);
  if (!key) throw new UserError("Il faut les deux artistes de l'écran How We're Connected.");

  return {
    share_id: shareId,
    connect_id: connectId,
    email,
    spotify_url: spotifyUrl,
    artist_1: artists[0],
    artist_2: artists[1],
    pair_key: key,
    self_age: self.age,
    self_country: self.countryCode,
    twin_age: twin.age,
    twin_country: twin.countryCode,
  };
}

// ---- Actions ------------------------------------------------------------------

export async function register(body, origin, opts) {
  const row = await buildRow(body, opts);
  if ((await db.getTwinByShareId(row.share_id)) || (await db.getTwinByShareId(row.connect_id))) {
    throw new UserError('Ces liens sont déjà inscrits. Regarde tes mails (et les spams) pour le lien de confirmation.');
  }
  let saved;
  try {
    saved = await db.insertTwin(row);
  } catch (e) {
    if (e.status === 409) throw new UserError('Ces liens sont déjà inscrits.');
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
          ...matchMail({ other: n.other, mutual: r.mutual, deleteUrl: links(origin, n.to.manage_token).deleteUrl }),
        });
      } catch (e) {
        console.error('Envoi du mail de match impossible :', e.message);
      }
    }
  }
  return results.sort((a, b) => b.mutual - a.mutual);
}

export async function confirmAndMatch(token, origin) {
  let row = await db.getTwinByToken(token);
  if (!row) return null;
  if (!row.confirmed) row = await db.confirmTwin(row.id);
  const matches = await runMatching(row, origin);
  return { row, matches };
}
