// Parcours complet avec un faux Spotify, un faux Supabase (PostgREST) et un faux Resend.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeBackend } from './fake-backend.mjs';

process.env.SUPABASE_URL = 'https://fake.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.RESEND_API_KEY = 'resend-key';
process.env.SITE_URL = 'https://twin.example';

const ID_A = 'a'.repeat(32);
const ID_B = 'b'.repeat(32);
const card = (loc, age, sign, listens, joined) =>
  `<img alt="Located close to ${loc}"><img alt="Age: ${age}"><img alt="Star sign: ${sign}"><img alt="Usually listens: ${listens}"><img alt="Joined Spotify: ${joined}">`;
const PAGES = {
  [ID_A]: card('Baku, Azerbaijan', 25, 'Libra', 'Late night', 'December 2019'), // carte de A → décrit B
  [ID_B]: card('Brussels, Belgium', 19, 'Gemini', 'Evening', 'June 2021'),       // carte de B → décrit A
};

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
  url: `https://www.spotify.com/wrapped-share/${ID_A}?si=xyz&utm_source=copy-link`,
  twin: {}, // vide : le serveur relit la carte
  self: { age: 19, sign: 'Gemini', city: 'Bruxelles', countryCode: 'BE', listens: 'Evening' },
  overlap: 30, contact: '@amandin', email: 'a@test.be', adult: true, consent: true,
};
const regB = {
  url: `https://www.spotify.com/wrapped-share/${ID_B}`,
  twin: {},
  self: { age: 25, sign: 'Libra', city: 'Baku', countryCode: 'AZ', joinedMonth: 12, joinedYear: 2019 },
  overlap: 30, contact: 'insta: @baku_twin <script>', email: 'b@test.az', adult: true, consent: true,
};

test('aperçu de la carte', async () => {
  const res = await parseFn(post('/api/parse', { url: regA.url }));
  assert.equal(res.status, 200);
  const { card } = await res.json();
  assert.equal(card.city, 'Baku');
  assert.equal(card.countryCode, 'AZ');
  assert.equal(card.complete, true);
  assert.match(card.image, /spotifycdn\.com\/image\/a{32}/);
});

test('lien invalide refusé', async () => {
  const res = await registerFn(post('/api/register', { ...regA, url: 'https://google.com' }));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /lien/);
});

test('A s\'inscrit, confirme, personne encore', async () => {
  const res = await registerFn(post('/api/register', regA));
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal(tables.twins.length, 1);
  assert.equal(tables.twins[0].twin_city, 'Baku');
  assert.equal(tables.twins[0].self_city, 'Bruxelles');
  assert.equal(resendCalls.at(-1).to[0], 'a@test.be');
  assert.match(resendCalls.at(-1).html, /https:\/\/twin\.example\/api\/confirm\?t=/);

  const page = await (await confirmFn(get(`/api/confirm?t=${lastToken('a@test.be')}`))).text();
  assert.match(page, /pas encore inscrit/);
  assert.equal(tables.twins[0].confirmed, true);
});

test('double inscription de la même carte refusée', async () => {
  const res = await registerFn(post('/api/register', regA));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /déjà inscrite/);
});

test('B s\'inscrit et confirme : match réciproque, mail aux deux', async () => {
  await registerFn(post('/api/register', regB));
  const before = resendCalls.length;
  const res = await confirmFn(get(`/api/confirm?t=${lastToken('b@test.az')}`));
  const html = await res.text();
  assert.match(html, /déjà là/);
  assert.match(html, /@amandin/);
  assert.match(html, /jumeaux réciproques/);

  const newMails = resendCalls.slice(before);
  assert.deepEqual(newMails.map((m) => m.to[0]).sort(), ['a@test.be', 'b@test.az']);
  const toA = newMails.find((m) => m.to[0] === 'a@test.be');
  assert.match(toA.html, /@baku_twin/);
  assert.doesNotMatch(toA.html, /<script>/); // contact nettoyé/échappé
  assert.equal(tables.matches.length, 1);
  assert.equal(tables.matches[0].mutual, true);

  // re-confirmer ne renvoie pas de mails
  const n = resendCalls.length;
  await confirmFn(get(`/api/confirm?t=${lastToken('b@test.az')}`));
  assert.equal(resendCalls.length, n);
});

test('suppression : GET affiche un bouton, POST efface', async () => {
  const token = tables.twins.find((r) => r.email === 'a@test.be').manage_token;
  const page = await (await deleteFn(get(`/api/delete?t=${token}`))).text();
  assert.match(page, /<form method="post"/);
  assert.equal(tables.twins.length, 2); // rien d'effacé sur un GET

  const res = await deleteFn(new Request(`https://twin.example/api/delete?t=${token}`, { method: 'POST' }));
  assert.match(await res.text(), /supprimées/);
  assert.equal(tables.twins.length, 1);
  assert.equal(tables.matches.length, 0);

  const gone = await confirmFn(get(`/api/confirm?t=${token}`));
  assert.equal(gone.status, 404);
});

test('carte illisible : la saisie manuelle prend le relais', async () => {
  const ID_C = 'c'.repeat(32);
  PAGES[ID_C] = '<html><body>Wrapped is in the app</body></html>';
  const res = await registerFn(post('/api/register', {
    ...regA, url: `https://www.spotify.com/wrapped-share/${ID_C}`, email: 'c@test.fr',
    twin: { age: 30, sign: 'Leo', city: 'Lyon', countryCode: 'FR' },
  }));
  assert.equal(res.status, 200, await res.clone().text());
  assert.equal(tables.twins.at(-1).twin_city, 'Lyon');
});
