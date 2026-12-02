# Audio Twin Finder — contexte pour Claude Code

Site statique + Netlify Functions (Node 20, ESM, aucune dépendance npm). Voir README.md pour le produit.

## Commandes
- `npm test` : lance tous les tests (`node --test "tests/*.test.mjs"`). À faire passer après chaque changement.
- `npx netlify dev` : site + fonctions en local (variables dans `.env`).

## Architecture
- `src/lib/parse.mjs` : lit `spotify.com/wrapped-share/<id>` (texte des `alt`), force `lang=en`.
- `src/lib/match.mjs` : `compareCardToProfile` (un sens) et `evaluatePair` (deux sens). Critères obligatoires : pays, signe, âge ±1. Ancre requise : ville, mois d'inscription ou nombre d'artistes en commun.
- `src/lib/service.mjs` : validation (`buildRow`), `register`, `confirmAndMatch`, `runMatching`.
- `src/lib/db.mjs` : Supabase via REST avec la clé service_role. RLS activé sans policy : jamais d'accès depuis le navigateur.
- `src/lib/mail.mjs` : Resend ; sans `RESEND_API_KEY`, mails seulement loggés.
- `netlify/functions/*.mjs` : fonctions v2 (`export default async (req) => Response`, `config.path`).
- `tests/fake-backend.mjs` : faux Spotify/PostgREST/Resend utilisés par `tests/flow.test.mjs`.

## Règles
- Ne jamais exposer email ni contact d'un inscrit, sauf au jumeau matché.
- Les liens de suppression passent par un formulaire POST (les antivirus de mails ouvrent les liens GET).
- Textes du site en français, valeurs stockées en anglais (signes, villes comme Spotify les écrit, pays en code ISO).
