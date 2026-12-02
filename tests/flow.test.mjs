// Parcours complet avec un faux Spotify, un faux Supabase (PostgREST) et un faux Resend.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeBackend } from './fake-backend.mjs';

process.env.SUPABASE_URL = 'https://fake.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.RESEND_API_KEY = 'resend-key';
process.env.SITE_URL = 'https://twin.example';

const id = (c) => c.repeat(32);
const IMG = 'https://campaigns-image-generator-service-cdn.spotifycdn.com/image/' + 'f'.repeat(32);
const card = (sharer, loc, age, sign) =>
  `<meta property="og:image" content="${IMG}"><h1>From ${sharer}</h1><img alt="Located close to ${loc}"><img alt="Age: ${age}"><img alt="Star sign: ${sign}">`;
const connected = (sharer, a, b) =>
  `<img alt="How we’re connected: We both jump from ${a} to ${b} without missing a beat."><p>From ${sharer}</p>`;

const PAGES = {
  [id('a')]: card('alex', 'Baku, Azerbaijan', 25, 'Libra'),            // carte de A → décrit B
  [id('1')]: connected('alex', 'Nono La Grinta', 'Taylor Swift'),
  [id('b')]: card('leyla', 'Brussels, Belgium', 19, 'Gemini'),          // carte de B → décrit A
  [id('2')]: connected('leyla', 'Taylor Swift', 'Nono La Grinta'),      // même paire, ordre inversé
};
const share = (x) => `https://www.spotify.com/wrapped-share/${id(x)}?si=xyz&utm_source=copy-link`;

const { fakeFetch, tables, resendCalls } = createFakeBackend(PAGES);

let parseFn, registerFn, confirmFn, deleteFn;
before(async () => {
  globalThis.fetch = fakeFetch;
  ({ default: parseFn } = await import('../netlify/functions/parse.mjs'));
  ({ default: registerFn } = await import('../netlify/functions/register.mjs'));
  ({ default: confirmFn } = await import('../netlify/functions/confirm.mjs'));
  ({ default: deleteFn } = await import('../netlify/functions/delete.mjs'));
});

const post = (path, data) => new Request(`https://twin.example${path}`, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });
const get = (path) => new Request(`https://twin.example${path}`);
const lastToken = (to) => {
  const mail = [...resendCalls].reverse().find((m) => m.to[0] === to);
  return mail.html.match(/t=([0-9a-f-]{36})/)[1];
};

const regA = {
  url: share('a'), connectUrl: share('1'),
  profileUrl: 'https://open.spotify.com/user/alex123?si=abc',
  self: { age: 19, countryCode: 'BE' },
  email: 'a@test.be', adult: true, consent: true,
};
const regB = {
  url: share('b'), connectUrl: share('2'),
  profileUrl: 'https://open.spotify.com/intl-fr/user/leyla.baku',
  self: { age: 25, countryCode: 'AZ' },
  email: 'b@test.az', adult: true, consent: true,
};
const register = (data) => registerFn(post('/api/register', data));
const errorOf = async (res) => { assert.equal(res.status, 400); return (await res.json()).error; };

test('aperçu de la carte et de l\'écran How We\'re Connected', async () => {
  const c = (await (await parseFn(post('/api/parse', { url: regA.url }))).json()).card;
  assert.equal(c.kind, 'card');
  assert.equal(c.countryCode, 'AZ');
  assert.equal(c.image, IMG);
  const k = (await (await parseFn(post('/api/parse', { url: regA.connectUrl }))).json()).card;
  assert.equal(k.kind, 'connection');
  assert.deepEqual(k.artists, ['Nono La Grinta', 'Taylor Swift']);
});

test('liens invalides ou inversés refusés', async () => {
  assert.match(await errorOf(await register({ ...regA, url: 'https://google.com' })), /carte Audio Twin/);
  assert.match(await errorOf(await register({ ...regA, connectUrl: regA.url })), /identiques/);
  assert.match(await errorOf(await register({ ...regA, url: regA.connectUrl, connectUrl: regA.url })), /premier lien/);
  assert.match(await errorOf(await register({ ...regA, profileUrl: 'https://open.spotify.com/artist/xyz' })), /profil Spotify/);
  assert.match(await errorOf(await register({ ...regA, connectUrl: share('2') })), /même compte/);
  assert.equal(tables.twins.length, 0);
});

test('A s\'inscrit, confirme, personne encore', async () => {
  const res = await register(regA);
  assert.equal(res.status, 200, await res.clone().text());
  const row = tables.twins[0];
  assert.equal(row.twin_country, 'AZ');
  assert.equal(row.twin_age, 25);
  assert.equal(row.spotify_url, 'https://open.spotify.com/user/alex123');
  assert.equal(row.artist_1, 'Nono La Grinta');
  assert.match(row.pair_key, /^[0-9a-f]{64}$/);
  assert.equal(resendCalls.at(-1).to[0], 'a@test.be');

  const page = await (await confirmFn(get(`/api/confirm?t=${lastToken('a@test.be')}`))).text();
  assert.match(page, /pas encore inscrit/);
  assert.equal(row.confirmed, true);
});

test('double inscription refusée, même avec un seul des deux liens', async () => {
  assert.match(await errorOf(await register(regA)), /déjà inscrits/);
  const PAGES_X = id('9');
  PAGES[PAGES_X] = card('alex', 'Baku, Azerbaijan', 25, 'Libra');
  assert.match(await errorOf(await register({ ...regA, url: share('9') })), /déjà inscrits/);
});

test('B s\'inscrit et confirme : match réciproque, mail aux deux', async () => {
  await register(regB);
  const before = resendCalls.length;
  const html = await (await confirmFn(get(`/api/confirm?t=${lastToken('b@test.az')}`))).text();
  assert.match(html, /déjà là/);
  assert.match(html, /open\.spotify\.com\/user\/alex123/);
  assert.match(html, /jumeaux réciproques/);

  const newMails = resendCalls.slice(before);
  assert.deepEqual(newMails.map((m) => m.to[0]).sort(), ['a@test.be', 'b@test.az']);
  const toA = newMails.find((m) => m.to[0] === 'a@test.be');
  assert.match(toA.html, /open\.spotify\.com\/user\/leyla\.baku/);
  assert.match(toA.html, /Azerbaïdjan/);
  assert.doesNotMatch(toA.html, /b@test\.az/); // jamais le mail de l'autre
  assert.equal(tables.matches.length, 1);
  assert.equal(tables.matches[0].mutual, true);

  const n = resendCalls.length; // re-confirmer ne renvoie pas de mails
  await confirmFn(get(`/api/confirm?t=${lastToken('b@test.az')}`));
  assert.equal(resendCalls.length, n);
});

test('même paire mais cartes sans rapport : pas de match', async () => {
  PAGES[id('c')] = card('sam', 'Lyon, France', 40, 'Leo');
  PAGES[id('3')] = connected('sam', 'Nono La Grinta', 'Taylor Swift');
  await register({ ...regA, url: share('c'), connectUrl: share('3'), self: { age: 33, countryCode: 'IT' }, email: 'c@test.it' });
  const html = await (await confirmFn(get(`/api/confirm?t=${lastToken('c@test.it')}`))).text();
  assert.match(html, /pas encore inscrit/);
  assert.equal(tables.matches.length, 1);
});

test('suppression : GET affiche un bouton, POST efface', async () => {
  const token = tables.twins.find((r) => r.email === 'a@test.be').manage_token;
  const page = await (await deleteFn(get(`/api/delete?t=${token}`))).text();
  assert.match(page, /<form method="post"/);
  const count = tables.twins.length;

  const res = await deleteFn(new Request(`https://twin.example/api/delete?t=${token}`, { method: 'POST' }));
  assert.match(await res.text(), /supprimées/);
  assert.equal(tables.twins.length, count - 1);
  assert.equal(tables.matches.length, 0);
  assert.equal((await confirmFn(get(`/api/confirm?t=${token}`))).status, 404);
});

test('pages illisibles : la saisie manuelle prend le relais', async () => {
  PAGES[id('d')] = '<html><body>Wrapped is in the app</body></html>';
  PAGES[id('4')] = '<html><body>Wrapped is in the app</body></html>';
  const res = await register({
    ...regA, url: share('d'), connectUrl: share('4'), email: 'd@test.fr',
    twin: { age: 30, countryCode: 'FR' }, artists: ['Angèle', 'Stromae'],
  });
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal(tables.twins.at(-1).twin_country, 'FR');
  assert.equal(tables.twins.at(-1).artist_2, 'Stromae');
});
