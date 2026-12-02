// Envoi des mails via l'API Resend (https://resend.com). Sans RESEND_API_KEY,
// les mails sont seulement affichés dans les logs (pratique en local).

import { esc } from './http.mjs';

export const sentMails = []; // utilisé par les tests

export async function sendMail({ to, subject, html }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || 'Audio Twin Finder <onboarding@resend.dev>';
  if (!key) {
    console.log(`[mail non envoyé — RESEND_API_KEY absente] à ${to} : ${subject}`);
    sentMails.push({ to, subject, html, dryRun: true });
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  sentMails.push({ to, subject, html });
}

const layout = (inner) => `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:auto;line-height:1.5;color:#111">${inner}
<p style="color:#777;font-size:13px;margin-top:32px">Site indépendant, non affilié à Spotify.</p></div>`;

const btn = (href, label) =>
  `<p><a href="${esc(href)}" style="display:inline-block;background:#1ed760;color:#000;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;

export function confirmMail({ confirmUrl, deleteUrl }) {
  return {
    subject: 'Confirme ton inscription pour retrouver ton Audio Twin',
    html: layout(`<h2>Plus qu'une étape</h2>
<p>Confirme ton adresse pour activer ta recherche. Dès que ton jumeau s'inscrit, on t'envoie un mail.</p>
${btn(confirmUrl, 'Confirmer mon inscription')}
<p style="font-size:14px">Ce n'est pas toi ? Ignore ce mail, rien ne sera activé. Pour supprimer tes données : <a href="${esc(deleteUrl)}">supprimer</a>.</p>`),
  };
}

const frNames = new Intl.DisplayNames(['fr'], { type: 'region', fallback: 'code' });
export const countryFr = (code) => { try { return frNames.of(code); } catch { return code; } };

export function matchMail({ other, mutual, deleteUrl }) {
  const how = mutual
    ? "Vos deux cartes se décrivent l'une l'autre : vous êtes jumeaux réciproques."
    : "Une des deux cartes décrit l'autre personne.";
  return {
    subject: mutual ? 'On a trouvé ton Audio Twin 🎧' : 'On a probablement trouvé ton Audio Twin 🎧',
    html: layout(`<h2>Ton Audio Twin s'est inscrit</h2>
<p>Vous passez tous les deux de <strong>${esc(other.artist_1)}</strong> à <strong>${esc(other.artist_2)}</strong>.<br>${how}</p>
<p>Ton jumeau a ${esc(other.self_age)} ans et vit en ${esc(countryFr(other.self_country))}.</p>
${btn(other.spotify_url, 'Voir son profil Spotify')}
<p style="font-size:14px">Il a reçu le lien de ton profil de la même façon. Pour supprimer tes données : <a href="${esc(deleteUrl)}">supprimer</a>.</p>`),
  };
}
