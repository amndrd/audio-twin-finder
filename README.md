# Audio Twin Finder

Site qui met en contact deux « Audio Twins » de Spotify Wrapped 2026, **uniquement s'ils se sont inscrits tous les deux**.

1. La personne colle le lien de sa story Audio Twin (*Share this story → Copy link*).
2. Le site lit la carte (ville, âge, signe, moment d'écoute, date d'inscription) depuis la page `spotify.com/wrapped-share/<id>`.
3. Elle remplit son propre profil (ce que la carte de son jumeau dit d'elle), un contact et son mail.
4. Après confirmation par mail, on cherche son jumeau parmi les inscrits. S'il est là, les deux reçoivent un mail avec le contact de l'autre. Sinon, elle reçoit un mail le jour où il arrive.

Pas d'API Spotify, donc pas de limite à 5 utilisateurs. Aucune dépendance npm.

## Comment marche le matching

Pour chaque inscrit : `self` = ce qu'il dit de lui, `twin` = ce que sa carte dit de son jumeau.
« La carte de A décrit B » si `A.twin` correspond à `B.self`. On teste les deux sens (Spotify ne garantit pas que le jumelage soit réciproque).

- **Obligatoire** : même pays, même signe, âge à ±1 an.
- **Il faut en plus une ancre** : même ville (avec équivalences FR→EN, ex. Bruxelles = Brussels), même mois d'inscription Spotify, ou même nombre d'artistes en commun (écran « How you're connected », identique sur les deux cartes).
- Les deux sens qui matchent = « jumeaux réciproques ».

Code : `src/lib/match.mjs`, tests : `tests/match.test.mjs`.

## Mise en ligne

### 1. Supabase (base de données, gratuit)
1. Crée un projet sur supabase.com.
2. SQL Editor → colle `supabase/schema.sql` → Run.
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
npm test          # 21 tests : parser, matching, parcours complet avec faux Spotify/Supabase/Resend
npx netlify dev   # site + fonctions sur http://localhost:8888 (copie .env.example en .env)
```

## À vérifier juste après le déploiement

- **La lecture du lien en production** : colle ton vrai lien sur le site. Le parser a été écrit à partir du texte de la page (`Located close to Baku, Azerbaijan`, `Age: 25`…), mais pas testé contre le HTML brut. Si Spotify change sa page ou bloque les serveurs Netlify, le site bascule sur la saisie manuelle : rien ne casse, mais regarde les logs de la fonction `parse`.
- Les autres langues : le site force `lang=en` pour lire la page, donc les libellés restent en anglais même si le lien vient d'un téléphone en français.

## À prévoir avant d'en parler partout

- **Nom et domaine sans « Spotify »** ni logo Spotify (marque déposée). Le site dit déjà qu'il n'est pas affilié.
- **Page de confidentialité** (RGPD, tu es en Belgique) : quelles données, pourquoi, 60 jours, lien de suppression dans chaque mail.
- Limite de requêtes sur `/api/register` (Netlify Rate Limiting ou une table de compteur) si le site décolle.
- Version anglaise : la tendance est mondiale.
- Lire aussi le lien de l'écran « How you're connected » pour remplir automatiquement le nombre d'artistes en commun (le parser gère déjà ce texte, il manque juste le champ).

## Structure

```
public/                 index.html, app.js, style.css (style minimal à remplacer)
netlify/functions/      parse, register, confirm, delete, cleanup
src/lib/                parse (lecture du lien), match, normalize, db (Supabase REST), mail (Resend), service
supabase/schema.sql     tables twins + matches, RLS activé
tests/                  tests node:test + faux backend
```
