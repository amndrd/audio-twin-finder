// POST /api/register  → crée l'inscription (non confirmée) et envoie le mail de confirmation
import { register, UserError } from '../../src/lib/service.mjs';
import { json, siteOrigin } from '../../src/lib/http.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Requête invalide.' }, 400); }
  try {
    return json(await register(body, siteOrigin(req)));
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: 'Erreur serveur, réessaie dans un instant.' }, 500);
  }
};

export const config = { path: '/api/register' };
