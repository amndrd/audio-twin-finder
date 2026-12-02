// GET /api/confirm?t=<token>  → active l'inscription et cherche le jumeau tout de suite
import { confirmAndMatch } from '../../src/lib/service.mjs';
import { page, esc, siteOrigin } from '../../src/lib/http.mjs';

export default async (req) => {
  const token = new URL(req.url).searchParams.get('t');
  let result;
  try {
    result = await confirmAndMatch(token, siteOrigin(req));
  } catch (e) {
    console.error(e);
    return page('Oups', '<p>Erreur serveur, réessaie dans un instant.</p>', 500);
  }
  if (!result) return page('Lien invalide', "<p>Ce lien n'existe pas ou l'inscription a été supprimée.</p>", 404);

  const { matches } = result;
  if (!matches.length) {
    return page('Inscription confirmée ✅', `<p>Ton jumeau n'est pas encore inscrit. On t'envoie un mail dès qu'il arrive.</p>
<p>Pour augmenter tes chances, partage le site là où les gens postent leur carte Audio Twin (Reddit, TikTok, X…).</p>`);
  }
  const items = matches.map((m) => `<li class="match"><strong>${esc(m.other.contact)}</strong><br>
<span class="muted">${esc(m.other.self_age)} ans, près de ${esc(m.other.self_city)} · ${m.mutual ? 'jumeaux réciproques' : 'match probable'} · ${esc(m.reasons.join(', '))}</span></li>`).join('');
  return page('Ton jumeau est déjà là 🎧', `<p>On vous a envoyé un mail à tous les deux.</p><ul class="matches">${items}</ul>`);
};

export const config = { path: '/api/confirm' };
