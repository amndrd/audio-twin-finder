// GET  /api/delete?t=<token> → page avec un bouton (les antivirus de mails ouvrent les liens tout seuls)
// POST /api/delete?t=<token> → supprime l'inscription et ses matchs
import { deleteTwinByToken, isUuid } from '../../src/lib/db.mjs';
import { page, esc } from '../../src/lib/http.mjs';

export default async (req) => {
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!isUuid(token)) return page('Lien invalide', "<p>Ce lien de suppression n'est pas valide.</p>", 400);

  if (req.method === 'POST') {
    try {
      const n = await deleteTwinByToken(token);
      return page(n ? 'Données supprimées' : 'Déjà supprimé', '<p>Ton inscription et tes matchs ont été effacés.</p>');
    } catch (e) {
      console.error(e);
      return page('Oups', '<p>Erreur serveur, réessaie dans un instant.</p>', 500);
    }
  }
  return page('Supprimer mes données', `<p>Ton inscription, ta carte et tes matchs seront effacés définitivement.</p>
<form method="post" action="/api/delete?t=${esc(token)}"><button class="btn danger" type="submit">Supprimer</button></form>`);
};

export const config = { path: '/api/delete' };
