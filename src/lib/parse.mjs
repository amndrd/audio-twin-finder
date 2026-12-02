// Lecture d'un lien de partage Spotify Wrapped "Audio Twin".
// La page https://www.spotify.com/wrapped-share/<id> contient le texte de la carte
// dans les attributs alt de l'image, par ex. :
//   "Located close to Baku, Azerbaijan" · "Age: 25" · "Star sign: Libra"
//   "Usually listens: Late night" · "Joined Spotify: December 2019"
// La page de l'écran "How We're Connected" (autre lien de partage) contient :
//   "How we’re connected: We both jump from Nono La Grinta to Taylor Swift without missing a beat."
// Les deux pages affichent aussi "From <pseudo>" : le compte qui partage.

import { SIGNS, monthIndex, normSign, countryToCode } from './normalize.mjs';

export class UserError extends Error {}

const SHARE_RE = /^https?:\/\/(?:www\.|open\.)?spotify\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?wrapped-share\/([a-f0-9]{32})(?:[/?#]|$)/i;

/** Renvoie l'identifiant (32 caractères hexa) du lien, ou null. */
export function extractShareId(url) {
  const m = String(url ?? '').trim().match(SHARE_RE);
  return m ? m[1].toLowerCase() : null;
}

export function shareFetchUrl(id) {
  // lang=en force l'anglais, ce qui garde des libellés stables pour le parser
  return `https://www.spotify.com/wrapped-share/${id}?lang=en&destination=datastories`;
}

// L'image a son propre identifiant, différent de celui du lien : on la lit dans og:image.
const IMAGE_RE = /https:\/\/campaigns-image-generator-service-cdn\.spotifycdn\.com\/image\/[a-f0-9]{32}/i;
export function extractImage(html) {
  return String(html ?? '').match(IMAGE_RE)?.[0] ?? null;
}

// Lien de profil : https://open.spotify.com/user/<id>?si=… (aussi /intl-fr/user/… et spotify:user:…)
const PROFILE_RE = /^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?user\/|spotify:user:)([A-Za-z0-9._-]{1,64})(?:[/?#]|$)/i;

/** Renvoie l'URL canonique du profil Spotify, ou null. */
export function normalizeProfileUrl(url) {
  const m = String(url ?? '').trim().match(PROFILE_RE);
  return m ? `https://open.spotify.com/user/${m[1]}` : null;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘' };
function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

/** Extrait le texte utile de la page : d'abord les alt, puis les meta, puis le texte visible. */
export function htmlToText(html) {
  const parts = [];
  for (const m of html.matchAll(/\balt\s*=\s*"([^"]*)"/gi)) parts.push(m[1]);
  for (const m of html.matchAll(/\balt\s*=\s*'([^']*)'/gi)) parts.push(m[1]);
  for (const m of html.matchAll(/<meta\b[^>]*\bcontent\s*=\s*"([^"]*)"[^>]*>/gi)) parts.push(m[1]);
  const visible = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n');
  parts.push(visible);
  return decodeEntities(parts.join('\n'))
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n[\n ]*/g, '\n');
}

const LABELS = '(?:Located|Age|Star sign|Usually listens|Joined Spotify)';
// fin d'une valeur : retour à la ligne, fin du texte, ou séparateur suivi d'un autre libellé
const END = `(?=\\s*(?:\\n|$|[.;|·•,]?\\s*${LABELS}\\b))`;

const RE = {
  location: new RegExp(`close to\\s*:?\\s*(.+?)${END}`, 'i'),
  age: /\bAge\s*:?\s*(\d{2,3})\b/i,
  sign: new RegExp(`Star sign\\s*:?\\s*(${SIGNS.join('|')})\\b`, 'i'),
  listens: new RegExp(`Usually listens\\s*:?\\s*([A-Za-z][A-Za-z -]*?)${END}`, 'i'),
  joined: /Joined Spotify\s*:?\s*([A-Za-z]+)\.?\s+(\d{4})/i,
  // écran "How you're connected" (si jamais il est partagé)
  hop: /\b(?:hop|jump)s?\s+from\s+(.+?)\s+to\s+(.+?)\s+without missing a beat/i,
  genre: /You share\s+(.+?)\s+as a top genre/i,
  overlap: /overlap with\s+(\d{1,4})\s+top artists?/i,
  sharer: /^From\s+(.{1,64}?)\s*$/m,
};

/** Parse le texte d'une carte. Les champs non trouvés valent null. */
export function parseCardText(text) {
  const card = {
    city: null, country: null, countryCode: null, age: null, sign: null,
    listens: null, joinedMonth: null, joinedYear: null,
    artists: null, genre: null, overlap: null, sharer: null,
  };

  const loc = text.match(RE.location);
  if (loc) {
    const raw = loc[1].trim().replace(/[.\s]+$/, '');
    const i = raw.lastIndexOf(',');
    card.city = (i === -1 ? raw : raw.slice(0, i)).trim() || null;
    card.country = i === -1 ? null : raw.slice(i + 1).trim() || null;
    card.countryCode = countryToCode(card.country);
  }

  const age = text.match(RE.age);
  if (age) card.age = Number(age[1]);

  const sign = text.match(RE.sign);
  if (sign) card.sign = normSign(sign[1]);

  const listens = text.match(RE.listens);
  if (listens) card.listens = listens[1].trim();

  const joined = text.match(RE.joined);
  if (joined && monthIndex(joined[1])) {
    card.joinedMonth = monthIndex(joined[1]);
    card.joinedYear = Number(joined[2]);
  }

  const hop = text.match(RE.hop);
  if (hop) card.artists = [hop[1].trim(), hop[2].trim()];
  const genre = text.match(RE.genre);
  if (genre) card.genre = genre[1].trim();
  const overlap = text.match(RE.overlap);
  if (overlap) card.overlap = Number(overlap[1]);

  const sharer = text.match(RE.sharer);
  if (sharer) card.sharer = sharer[1];

  card.complete = Boolean(card.city && card.countryCode && card.age && card.sign);
  // 'card' = carte Audio Twin, 'connection' = écran "How We're Connected"
  card.kind = card.city || card.age || card.sign ? 'card' : card.artists ? 'connection' : null;
  return card;
}

/** Télécharge la page de partage et renvoie la carte parsée. */
export async function fetchCard(url, { fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  const id = extractShareId(url);
  if (!id) {
    throw new UserError("Ce lien n'est pas un lien de partage Wrapped. Dans ta story Audio Twin : Share this story → Copy link.");
  }
  let res;
  try {
    res = await fetchImpl(shareFetchUrl(id), {
      headers: {
        'Accept-Language': 'en',
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; AudioTwinFinder/1.0)',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new Error(`Spotify injoignable: ${e.message}`);
  }
  if (res.status === 404) throw new UserError('Ce lien Wrapped est introuvable ou a expiré.');
  if (!res.ok) throw new Error(`Spotify a répondu ${res.status}`);

  const html = await res.text();
  const card = parseCardText(htmlToText(html));
  return { shareId: id, image: extractImage(html), ...card };
}
