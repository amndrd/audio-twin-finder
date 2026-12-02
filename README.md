# Audio Twin Finder

Site qui met en contact deux « Audio Twins » de Spotify Wrapped 2026, **uniquement s'ils se sont inscrits tous les deux**.

1. La personne colle deux liens de sa story Audio Twin (*Share this story → Copy link*) : sa **carte Audio Twin** et l'écran **How We're Connected**.
2. Le site lit les deux pages `spotify.com/wrapped-share/<id>` : le pays et l'âge du jumeau sur la carte, la paire d'artistes (« We both jump from X to Y ») sur l'autre écran.
3. Elle ajoute le lien de son profil Spotify, son pays, son âge et son mail.
4. Après confirmation par mail, on cherche son jumeau parmi les inscrits. S'il est là, les deux reçoivent un mail avec le profil Spotify de l'autre. Sinon, elle reçoit un mail le jour où il arrive.

Pas d'API Spotify, donc pas de limite à 5 utilisateurs. Aucune dépendance npm.

## Comment marche le matching

L'écran How We're Connected montre la même paire d'artistes aux deux jumeaux : c'est la clé (normalisée, sans ordre, hachée en `pair_key`).
La paire seule ne suffit pas, car une paire courante peut réunir des inconnus. Il faut en plus qu'**au moins une des deux cartes décrive l'autre personne** : même pays, âge à ±1 an.
Si les deux cartes se décrivent mutuellement, ce sont des « jumeaux réciproques ».

Contrôles à l'inscription : les deux liens doivent venir du même compte (le « From <pseudo> » des pages), ne pas être inversés, et ne pas être déjà inscrits.

Code : `src/lib/match.mjs`, tests : `tests/match.test.mjs`.

## Mise en ligne

### 1. Supabase (base de données, gratuit)
1. Crée un projet sur supabase.com.
2. SQL Editor → colle `supabase/schema.sql` → Run. (Si tu avais l'ancienne version, lis le commentaire en haut du fichier.)
3. Project Settings → API : note l'URL et la clé **service_role** (secrète, jamais dans le front).

### 2. Resend (mails, offre gratuite)
1. Compte sur resend.com → API key.
2. Pour envoyer à n'importe qui, ajoute et vérifie ton domaine (DNS chez Namecheap). En attendant, `onboarding@resend.dev` n'envoie qu'à ton propre mail.

### 3. Netlify
1. Pousse le dossier sur GitHub, puis Netlify → Add new site → Import from GitHub (aucune commande de build).
2. Site configuration → Environment variables : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `MAIL_FROM`, et éventuellement `RETENTION_DAYS` (60 par défaut).
3. Déploie. La fonction `cleanup` tourne tous les jours et efface les inscriptions de plus de 60 jours.

## En local

```bash
npm test          # tests : parser, matching, parcours complet avec faux Spotify/Supabase/Resend
npx netlify dev   # site + fonctions sur http://localhost:8888 (copie .env.example en .env)
```

## À vérifier juste après le déploiement

- **La lecture des liens en production** : le parser a été vérifié sur une vraie page How We're Connected (décembre 2026), pas encore sur une vraie carte Audio Twin. Si Spotify change sa page ou bloque les serveurs Netlify, le site bascule sur la saisie manuelle : rien ne casse, mais regarde les logs de la fonction `parse`.
- Les autres langues : le site force `lang=en` pour lire la page, donc les libellés restent en anglais même si le lien vient d'un téléphone en français.

## À prévoir avant d'en parler partout

- **Nom et domaine sans « Spotify »** ni logo Spotify (marque déposée). Le site dit déjà qu'il n'est pas affilié.
- **Page de confidentialité** (RGPD, tu es en Belgique) : quelles données, pourquoi, 60 jours, lien de suppression dans chaque mail.
- Limite de requêtes sur `/api/register` (Netlify Rate Limiting ou une table de compteur) si le site décolle.
- Version anglaise : la tendance est mondiale.

## Structure

```
public/                 index.html, app.js, style.css (style minimal à remplacer)
netlify/functions/      parse, register, confirm, delete, cleanup
src/lib/                parse (lecture du lien), match, normalize, db (Supabase REST), mail (Resend), service
supabase/schema.sql     tables twins + matches, RLS activé
tests/                  tests node:test + faux backend
```
