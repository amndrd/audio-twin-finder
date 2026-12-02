// Faux Spotify + faux Supabase (PostgREST) + faux Resend, pour les tests et le dev hors ligne.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export function createFakeBackend(PAGES) {
  const tables = { twins: [], matches: [] };
  const resendCalls = [];

  function applyFilters(rows, params) {
    let out = rows;
    for (const [k, v] of params) {
      if (['select', 'on_conflict'].includes(k)) continue;
      if (k === 'or') {
        const conds = v.replace(/^\(|\)$/g, '').split(',').map((c) => c.split('.'));
        out = out.filter((r) => conds.some(([col, op, val]) => op === 'eq' && String(r[col]) === val));
        continue;
      }
      const [op, ...rest] = v.split('.');
      const val = rest.join('.');
      out = out.filter((r) => {
        const cell = String(r[k]);
        if (op === 'eq') return cell === val;
        if (op === 'neq') return cell !== val;
        if (op === 'lt') return cell < val;
        throw new Error(`op non géré: ${op}`);
      });
    }
    return out;
  }

  async function fakeFetch(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    const ok = (data, status = 200) => new Response(data === null ? '' : JSON.stringify(data), { status });

    if (url.hostname === 'www.spotify.com') {
      const id = url.pathname.split('/').pop();
      return PAGES[id] ? new Response(PAGES[id]) : new Response('not found', { status: 404 });
    }
    if (url.hostname === 'api.resend.com') {
      assert.equal(init.headers.Authorization, 'Bearer resend-key');
      resendCalls.push(body);
      return ok({ id: randomUUID() });
    }
    if (url.hostname === 'fake.supabase.co') {
      assert.equal(init.headers.apikey, 'service-key');
      const table = url.pathname.replace('/rest/v1/', '');
      const rows = tables[table];
      const params = [...url.searchParams.entries()];
      if (method === 'GET') return ok(applyFilters(rows, params));
      if (method === 'POST' && table === 'twins') {
        if (rows.some((r) => r.share_id === body.share_id || r.connect_id === body.connect_id)) return ok({ code: '23505' }, 409);
        const row = { id: randomUUID(), manage_token: randomUUID(), confirmed: false, created_at: new Date().toISOString(), ...body };
        rows.push(row);
        return ok([row], 201);
      }
      if (method === 'POST' && table === 'matches') {
        if (rows.some((r) => r.pair_key === body.pair_key)) return ok([], 201);
        const row = { id: rows.length + 1, ...body };
        rows.push(row);
        return ok([row], 201);
      }
      if (method === 'PATCH') {
        const hit = applyFilters(rows, params);
        hit.forEach((r) => Object.assign(r, body));
        return ok(hit);
      }
      if (method === 'DELETE') {
        const hit = applyFilters(rows, params);
        tables[table] = rows.filter((r) => !hit.includes(r));
        if (table === 'twins') {
          const ids = new Set(hit.map((r) => r.id));
          tables.matches = tables.matches.filter((m) => !ids.has(m.a_id) && !ids.has(m.b_id));
        }
        return ok(hit);
      }
    }
    throw new Error(`fetch inattendu: ${method} ${url}`);
  }

  return { fakeFetch, tables, resendCalls };
}
