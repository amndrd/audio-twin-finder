import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractShareId, htmlToText, parseCardText, fetchCard, extractImage, normalizeProfileUrl } from '../src/lib/parse.mjs';
import { countryToCode, normCity, normArtist } from '../src/lib/normalize.mjs';

const ID = '374ecd8f7e4d4917b8d01c08562d8ad5';

// Variante 1 : un alt par champ (structure vue sur la vraie page)
export const FIXTURE_SPLIT = `<!doctype html><html><head><title>My Audio Twin</title></head><body>
<h1>From alex</h1>
<img src="x.png" alt="Located close to Baku, Azerbaijan">
<img alt="Age: 25"><img alt="Star sign: Libra">
<img alt="Usually listens: Late night"><img alt="Joined Spotify: December 2019">
<p>Wrapped is in the app</p><script>var x = "Age: 99";</script></body></html>`;

// Carte Audio Twin, structure relevée sur la vraie page (décembre 2026) : tout dans un seul alt
const FIXTURE_REAL_CARD = `<!doctype html><html><head><title>My Audio Twin</title>
<meta property="og:image" content="https://campaigns-image-generator-service-cdn.spotifycdn.com/image/ae3e7c57946f4b8d98d7c5da35f0026f">
</head><body><img alt="My audio twin in 2026: Located close to Baku, Azerbaijan. Age: 25. Star sign: Libra. Usually listens: Late night. Joined Spotify: December 2019.">
<p>From alex</p></body></html>`;

// Écran "How We're Connected", structure relevée sur la vraie page (décembre 2026)
export const FIXTURE_CONNECTED = `<!doctype html><html><head><title>How We’re Connected</title>
<meta property="og:title" content="How We’re Connected">
<meta property="og:image" content="https://campaigns-image-generator-service-cdn.spotifycdn.com/image/06bb6675434140b68f046c7a8a9d859b">
</head><body><div><img alt="How we’re connected: We both jump from Nono La Grinta to Taylor Swift without missing a beat."></div>
<p>From alex</p><img alt="QR-code: scan de code om de Spotify-app te downloaden."></body></html>`;

// Variante 2 : tout dans un seul alt
const FIXTURE_ONE_ALT = `<img alt="My Audio Twin. Located close to St. Louis, United States. Age: 31. Star sign: Scorpio. Usually listens: Early morning. Joined Spotify: Mar 2015.">`;

// Variante 3 : seulement le texte visible de la carte
const FIXTURE_VISIBLE = `<div><p>Your audio twin is close to</p><h2>Bakı, Azerbaijan</h2>
<span>Age</span><b>25</b><span>Star sign</span><b>Libra</b>
<span>Usually listens</span><b>Late night</b><span>Joined Spotify</span><b>December 2019</b></div>`;

test('extractShareId accepte le lien copié et refuse le reste', () => {
  assert.equal(extractShareId(`https://www.spotify.com/wrapped-share/${ID}?si=fZcSRIPbRoetz7R7a4u1VQ&utm_source=copy-link&feature=wrapped&lang=en&destination=datastories`), ID);
  assert.equal(extractShareId(`https://spotify.com/fr/wrapped-share/${ID.toUpperCase()}`), ID);
  assert.equal(extractShareId(`https://evil.com/wrapped-share/${ID}`), null);
  assert.equal(extractShareId(`https://www.spotify.com.evil.com/wrapped-share/${ID}`), null);
  assert.equal(extractShareId('pas un lien'), null);
});

test('carte avec un alt par champ', () => {
  const c = parseCardText(htmlToText(FIXTURE_SPLIT));
  assert.deepEqual(
    { city: c.city, country: c.country, countryCode: c.countryCode, age: c.age, sign: c.sign, listens: c.listens, joinedMonth: c.joinedMonth, joinedYear: c.joinedYear, complete: c.complete },
    { city: 'Baku', country: 'Azerbaijan', countryCode: 'AZ', age: 25, sign: 'Libra', listens: 'Late night', joinedMonth: 12, joinedYear: 2019, complete: true },
  );
});

test('carte avec tout dans un seul alt (ville avec un point)', () => {
  const c = parseCardText(htmlToText(FIXTURE_ONE_ALT));
  assert.equal(c.city, 'St. Louis');
  assert.equal(c.countryCode, 'US');
  assert.equal(c.age, 31);
  assert.equal(c.sign, 'Scorpio');
  assert.equal(c.listens, 'Early morning');
  assert.equal(c.joinedMonth, 3);
  assert.equal(c.joinedYear, 2015);
});

test('carte lue depuis le texte visible', () => {
  const c = parseCardText(htmlToText(FIXTURE_VISIBLE));
  assert.equal(c.city, 'Bakı');
  assert.equal(c.countryCode, 'AZ');
  assert.equal(c.age, 25);
  assert.equal(c.listens, 'Late night');
  assert.equal(c.joinedYear, 2019);
});

test('écran "How you\'re connected"', () => {
  const c = parseCardText('You two hop from Nono La Grinta to Taylor Swift without missing a beat. You share French Rap as a top genre. And you overlap with 30 top artists. *Chills*');
  assert.deepEqual(c.artists, ['Nono La Grinta', 'Taylor Swift']);
  assert.equal(c.genre, 'French Rap');
  assert.equal(c.overlap, 30);
  assert.equal(c.complete, false);
});

test('pays et villes', () => {
  assert.equal(countryToCode('Türkiye'), 'TR');
  assert.equal(countryToCode('Turkey'), 'TR');
  assert.equal(countryToCode('Bosnia and Herzegovina'), 'BA');
  assert.equal(countryToCode('Hong Kong'), 'HK');
  assert.equal(countryToCode('Côte d’Ivoire'), 'CI');
  assert.equal(countryToCode('United States of America'), 'US');
  assert.equal(countryToCode('Atlantis'), null);
  assert.equal(normCity('Bruxelles'), normCity('Brussels'));
  assert.equal(normCity('  BAKOU '), 'baku');
});

test('fetchCard force lang=en et parse la page', async () => {
  let calledUrl;
  const fakeFetch = async (url) => { calledUrl = url; return new Response(FIXTURE_CONNECTED, { status: 200 }); };
  const c = await fetchCard(`https://www.spotify.com/wrapped-share/${ID}?si=abc&lang=fr`, { fetchImpl: fakeFetch });
  assert.match(calledUrl, /lang=en/);
  assert.doesNotMatch(calledUrl, /si=/);
  assert.equal(c.shareId, ID);
  assert.equal(c.kind, 'connection');
  assert.match(c.image, /06bb6675/); // l'image a son propre id, pas celui du lien
});

test('fetchCard refuse un lien invalide', async () => {
  await assert.rejects(() => fetchCard('https://example.com'), /lien de partage/);
});

test('écran "How We\'re Connected" réel : paire d\'artistes, pseudo, image', () => {
  const c = parseCardText(htmlToText(FIXTURE_CONNECTED));
  assert.equal(c.kind, 'connection');
  assert.deepEqual(c.artists, ['Nono La Grinta', 'Taylor Swift']);
  assert.equal(c.sharer, 'alex');
  assert.equal(c.complete, false);
  assert.equal(extractImage(FIXTURE_CONNECTED), 'https://campaigns-image-generator-service-cdn.spotifycdn.com/image/06bb6675434140b68f046c7a8a9d859b');
});

test('la carte Audio Twin est reconnue comme carte, avec son pseudo', () => {
  const c = parseCardText(htmlToText(FIXTURE_SPLIT));
  assert.equal(c.kind, 'card');
  assert.equal(c.sharer, 'alex');
});

test('lien de profil Spotify', () => {
  assert.equal(normalizeProfileUrl('https://open.spotify.com/user/31abcxyz?si=123'), 'https://open.spotify.com/user/31abcxyz');
  assert.equal(normalizeProfileUrl('https://open.spotify.com/intl-fr/user/jean.dupont'), 'https://open.spotify.com/user/jean.dupont');
  assert.equal(normalizeProfileUrl('spotify:user:alex_92'), 'https://open.spotify.com/user/alex_92');
  assert.equal(normalizeProfileUrl('https://open.spotify.com/artist/06HL4z0CvFAxyc27GXpf02'), null);
  assert.equal(normalizeProfileUrl('https://evil.com/user/x'), null);
  assert.equal(normalizeProfileUrl('https://open.spotify.com/user/a"><script>'), null);
});

test('noms d\'artistes comparables', () => {
  assert.equal(normArtist('Beyoncé'), normArtist('BEYONCE'));
  assert.equal(normArtist('  Tyler, The Creator '), 'tyler the creator');
  assert.equal(normArtist('米津玄師'), '米津玄師');
});

test('carte Audio Twin réelle', () => {
  const c = parseCardText(htmlToText(FIXTURE_REAL_CARD));
  assert.deepEqual(
    { kind: c.kind, city: c.city, countryCode: c.countryCode, age: c.age, sign: c.sign, listens: c.listens, joinedMonth: c.joinedMonth, joinedYear: c.joinedYear, sharer: c.sharer },
    { kind: 'card', city: 'Baku', countryCode: 'AZ', age: 25, sign: 'Libra', listens: 'Late night', joinedMonth: 12, joinedYear: 2019, sharer: 'alex' },
  );
  assert.match(extractImage(FIXTURE_REAL_CARD), /ae3e7c57/);
});
