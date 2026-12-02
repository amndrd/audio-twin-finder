# Audio Twin Finder — contexte pour Claude Code

Site statique + Netlify Functions (Node 20, ESM, aucune dépendance npm). Voir README.md pour le produit.

## Commandes
- `npm test` : lance tous les tests (`node --test "tests/*.test.mjs"`). À faire passer après chaque changement.
- `npx netlify dev` : site + fonctions en local (variables dans `.env`).

## Architecture
- `src/lib/parse.mjs` : lit `spotify.com/wrapped-share/<id>` (texte des `alt`), force `lang=en`. Deux types de page : carte Audio Twin (`kind: 'card'`) et How We're Connected (`kind: 'connection'`, paire d'artistes). Valide aussi les liens de profil `open.spotify.com/user/…`.
- `src/lib/match.mjs` : `pairKey` (hash de la paire d'artistes), `cardDescribes` (un sens : pays + âge ±1) et `evaluatePair` (même paire ET au moins un sens).
- `src/lib/service.mjs` : validation (`buildRow`), `register`, `confirmAndMatch`, `runMatching`.
- `src/lib/db.mjs` : Supabase via REST avec la clé service_role. RLS activé sans policy : jamais d'accès depuis le navigateur.
- `src/lib/mail.mjs` : Resend ; sans `RESEND_API_KEY`, mails seulement loggés.
- `netlify/functions/*.mjs` : fonctions v2 (`export default async (req) => Response`, `config.path`).
- `tests/fake-backend.mjs` : faux Spotify/PostgREST/Resend utilisés par `tests/flow.test.mjs`.

## Règles
- Ne jamais exposer l'email d'un inscrit. Son profil Spotify n'est envoyé qu'au jumeau matché.
- Les liens de suppression passent par un formulaire POST (les antivirus de mails ouvrent les liens GET).
- Textes du site en français, valeurs stockées telles que Spotify les écrit (artistes) et pays en code ISO.
