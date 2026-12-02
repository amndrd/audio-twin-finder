// Accès Supabase via l'API REST (PostgREST), sans dépendance npm.

function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export class DbError extends Error {
  constructor(status, body) {
    super(`Supabase ${status}: ${body}`);
    this.status = status;
    this.body = body;
  }
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL').replace(/\/$/, '')}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new DbError(res.status, text);
  return text ? JSON.parse(text) : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CC_RE = /^[A-Z]{2}$/;
export const isUuid = (s) => UUID_RE.test(String(s ?? ''));

export async function insertTwin(row) {
  const rows = await rest('twins', { method: 'POST', body: row, prefer: 'return=representation' });
  return rows[0];
}

export async function getTwinByToken(token) {
  if (!isUuid(token)) return null;
  const rows = await rest(`twins?manage_token=eq.${token}&select=*`);
  return rows[0] ?? null;
}

export async function getTwinByShareId(shareId) {
  const rows = await rest(`twins?share_id=eq.${encodeURIComponent(shareId)}&select=id,confirmed`);
  return rows[0] ?? null;
}

export async function confirmTwin(id) {
  const rows = await rest(`twins?id=eq.${id}`, { method: 'PATCH', body: { confirmed: true }, prefer: 'return=representation' });
  return rows[0];
}

/** Inscrits confirmés qui pourraient matcher : soit ils vivent dans le pays du jumeau de `row`,
 *  soit leur propre jumeau est dans le pays de `row`. */
export async function getCandidates(row) {
  if (!isUuid(row.id) || !CC_RE.test(row.twin_country) || !CC_RE.test(row.self_country)) return [];
  return rest(
    `twins?confirmed=eq.true&id=neq.${row.id}` +
    `&or=(self_country.eq.${row.twin_country},twin_country.eq.${row.self_country})&select=*`,
  );
}

/** Renvoie true si le match est nouveau (sinon il existait déjà : on ne renvoie pas de mail). */
export async function insertMatch({ aId, bId, mutual }) {
  const [x, y] = [aId, bId].sort();
  const rows = await rest('matches?on_conflict=pair_key', {
    method: 'POST',
    body: { pair_key: `${x}:${y}`, a_id: aId, b_id: bId, mutual },
    prefer: 'resolution=ignore-duplicates,return=representation',
  });
  return Array.isArray(rows) && rows.length > 0;
}

export async function deleteTwinByToken(token) {
  if (!isUuid(token)) return 0;
  const rows = await rest(`twins?manage_token=eq.${token}`, { method: 'DELETE', prefer: 'return=representation' });
  return rows?.length ?? 0;
}

export async function deleteTwinsOlderThan(date) {
  const rows = await rest(`twins?created_at=lt.${encodeURIComponent(date.toISOString())}`, {
    method: 'DELETE', prefer: 'return=representation',
  });
  return rows?.length ?? 0;
}
