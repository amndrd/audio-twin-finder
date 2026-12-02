// POST /api/parse  { url }  → { card }  (aperçu de la carte avant inscription)
import { fetchCard, UserError } from '../../src/lib/parse.mjs';
import { json } from '../../src/lib/http.mjs';

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'Requête invalide.' }, 400); }
  try {
    const card = await fetchCard(body?.url);
    return json({ card });
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    console.error(e);
    // Spotify injoignable : le front bascule en saisie manuelle
    return json({ error: "Impossible de lire la carte pour l'instant. Tu peux remplir les infos à la main.", manual: true }, 502);
  }
};

export const config = { path: '/api/parse' };
